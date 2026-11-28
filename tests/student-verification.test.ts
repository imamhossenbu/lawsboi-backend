import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { adminToken, app, reader, sweep } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

// Nothing goes to the real bucket: uploads are recorded, links are fake.
const uploads: { key: string; type: string; size: number }[] = [];
const storage = vi.hoisted(() => ({ on: true }));
vi.mock("../src/lib/storage.js", async (original) => {
  const real = await original<typeof import("../src/lib/storage.js")>();
  return {
    ...real,
    storageConfigured: () => storage.on,
    putFile: async (key: string, body: Buffer, type: string) => void uploads.push({ key, type, size: body.length }),
    signedFileUrl: async (key: string) => `https://files.test/${key}?sig=1`,
  };
});

let server: Express;
let admin: string;
const readers: Awaited<ReturnType<typeof reader>>[] = [];
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
let n = 0;
const trx = () => `V${Date.now().toString(36).toUpperCase().slice(-6)}${String(n++).padStart(3, "0")}`.slice(0, 10).padEnd(10, "X");
const png = Buffer.from("89504e470d0a1a0a", "hex");
const base = { plan: "students", cycle: "monthly", method: "bkash" };

async function student(tag: string) {
  const r = await reader(server, tag);
  readers.push(r);
  return r;
}
const withId = (token: string, fields: Record<string, string> = { university: "University of Dhaka", session: "2023-24" }, plan = base.plan) => {
  let req = request(server).post("/billing/checkout").set(auth(token)).field("plan", plan).field("cycle", "monthly").field("method", "bkash").field("trxId", trx());
  for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
  return req.attach("idCard", png, { filename: "id.png", contentType: "image/png" });
};
const rows = async (userId: string) => {
  const { db } = await import("../src/lib/supabase.js");
  return (await db.from("student_verifications").select("*").eq("user_id", userId)).data ?? [];
};
const planOf = async (userId: string) => {
  const { db } = await import("../src/lib/supabase.js");
  return (await db.from("profiles").select("plan_id").eq("id", userId).single()).data?.plan_id;
};

beforeAll(async () => {
  server = await app();
  await sweep();
  admin = await adminToken(server);
}, 60_000);

afterAll(async () => {
  const { db } = await import("../src/lib/supabase.js");
  for (const r of readers) {
    await db.from("student_verifications").delete().eq("user_id", r.id);
    await r.cleanup();
  }
});

describe("student ID at checkout", () => {
  it("refuses a first-time students checkout without the ID, naming what is missing", async () => {
    const me = await student("sv-missing");
    const res = await request(server).post("/billing/checkout").set(auth(me.token)).send({ ...base, trxId: trx() });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.details).sort()).toEqual(["idCard", "session", "university"]);
    const partial = await request(server).post("/billing/checkout").set(auth(me.token)).field("plan", "students").field("cycle", "monthly").field("method", "bkash").field("trxId", trx()).field("university", "DU");
    expect(partial.status).toBe(400);
    expect(Object.keys(partial.body.error.details).sort()).toEqual(["idCard", "session"]);
    expect(await rows(me.id)).toHaveLength(0);
  });

  it("takes the ID: an awaiting payment and an awaiting verification at the recorded path", async () => {
    const me = await student("sv-ok");
    const res = await withId(me.token);
    expect(res.status).toBe(201);
    expect(res.body.payment.status).toBe("awaiting");
    const { db } = await import("../src/lib/supabase.js");
    const payment = (await db.from("payments").select("id").eq("public_id", res.body.payment.id).single()).data!;
    const [v] = await rows(me.id);
    expect(v).toMatchObject({ status: "awaiting", university: "University of Dhaka", session: "2023-24", payment_id: payment.id, id_card_path: `student-ids/${me.id}/${payment.id}` });
    expect(uploads.at(-1)).toMatchObject({ key: v!.id_card_path, type: "image/png" });
  });

  it("answers 503 and makes no payment when uploads are unavailable", async () => {
    const me = await student("sv-nostorage");
    storage.on = false;
    try {
      expect((await withId(me.token)).status).toBe(503);
    } finally {
      storage.on = true;
    }
    const { db } = await import("../src/lib/supabase.js");
    expect((await db.from("payments").select("id").eq("user_id", me.id)).data).toHaveLength(0);
  });

  it("rejects a file that is not an image or PDF", async () => {
    const me = await student("sv-type");
    const res = await request(server).post("/billing/checkout").set(auth(me.token)).field("plan", "students").field("cycle", "monthly").field("method", "bkash").field("trxId", trx()).field("university", "DU").field("session", "2023").attach("idCard", Buffer.from("hi"), { filename: "x.txt", contentType: "text/plain" });
    expect(res.status).toBe(400);
  });

  it("answers 409 to a second checkout while one is awaiting, without a second verification", async () => {
    const me = await student("sv-dup");
    expect((await withId(me.token)).status).toBe(201);
    const again = await withId(me.token);
    expect(again.status).toBe(409);
    expect(await rows(me.id)).toHaveLength(1);
  });

  it("asks a reader currently on researcher for no ID: plain JSON succeeds and no verification is made", async () => {
    const me = await student("sv-researcher");
    const { db } = await import("../src/lib/supabase.js");
    await db.from("profiles").update({ plan_id: "researcher", cycle: "monthly" }).eq("id", me.id);
    const res = await request(server).post("/billing/checkout").set(auth(me.token)).send({ ...base, trxId: trx() });
    expect(res.status).toBe(201);
    expect(await rows(me.id)).toHaveLength(0);
  });

  it("leaves other plans alone: a pro checkout ignores ID fields and takes no verification", async () => {
    const me = await student("sv-pro");
    const res = await request(server).post("/billing/checkout").set(auth(me.token)).send({ plan: "pro", cycle: "monthly", method: "bkash", trxId: trx(), university: "DU", session: "2023" });
    expect(res.status).toBe(201);
    expect(await rows(me.id)).toHaveLength(0);
    const viaForm = await withId((await student("sv-pro2")).token, undefined, "pro");
    expect(viaForm.status).toBe(201);
  });
});

describe("the reader's own verification", () => {
  it("is null before any ID, awaiting after one is sent, approved once the payment is verified", async () => {
    const me = await student("sv-own");
    const read = async () => (await request(server).get("/billing/subscription").set(auth(me.token))).body.verification;
    expect(await read()).toBeNull();
    const id = (await withId(me.token)).body.payment.id as string;
    expect(await read()).toEqual({ status: "awaiting", university: "University of Dhaka", session: "2023-24" });
    await request(server).post(`/admin/billing/payments/${id}/verify`).set(auth(admin));
    expect((await read()).status).toBe("approved");
  });
});

describe("review", () => {
  it("serves the ID card link to payment viewers and shows the verification on the payment", async () => {
    const me = await student("sv-admin");
    const sub = await withId(me.token);
    const id = sub.body.payment.id as string;
    const one = await request(server).get(`/admin/billing/payments/${id}`).set(auth(admin));
    expect(one.body.payment.verification).toEqual({ university: "University of Dhaka", session: "2023-24", status: "awaiting" });
    const list = await request(server).get("/admin/billing/payments").query({ q: id }).set(auth(admin));
    expect(list.body.payments[0].verification.status).toBe("awaiting");
    const card = await request(server).get(`/admin/billing/payments/${id}/id-card`).set(auth(admin));
    expect(card.status).toBe(200);
    expect(card.body.url).toContain(`student-ids/${me.id}/`);
    expect((await request(server).get(`/admin/billing/payments/${id}/id-card`)).status).toBe(401);
  });

  it("verifying the payment approves the verification and puts the reader on students", async () => {
    const me = await student("sv-verify");
    const id = (await withId(me.token)).body.payment.id as string;
    const res = await request(server).post(`/admin/billing/payments/${id}/verify`).set(auth(admin));
    expect(res.status).toBe(200);
    expect(res.body.payment.verification.status).toBe("approved");
    expect((await rows(me.id))[0]!.status).toBe("approved");
    expect(await planOf(me.id)).toBe("students");
  });

  it("an approved student renews with plain JSON, and rejecting that payment keeps the approval", async () => {
    const me = await student("sv-renew");
    const first = (await withId(me.token)).body.payment.id as string;
    await request(server).post(`/admin/billing/payments/${first}/verify`).set(auth(admin));
    const renewal = await request(server).post("/billing/checkout").set(auth(me.token)).send({ ...base, trxId: trx() });
    expect(renewal.status).toBe(201);
    expect(renewal.body.payment.status).toBe("awaiting");
    const rej = await request(server).post(`/admin/billing/payments/${renewal.body.payment.id}/reject`).set(auth(admin)).send({ reason: "notFound" });
    expect(rej.status).toBe(200);
    const all = await rows(me.id);
    expect(all).toHaveLength(1);
    expect(all[0]!.status).toBe("approved");
  });

  it("rejecting a first payment rejects its verification, and the student can try again", async () => {
    const me = await student("sv-reject");
    const id = (await withId(me.token)).body.payment.id as string;
    expect((await request(server).post(`/admin/billing/payments/${id}/reject`).set(auth(admin)).send({ reason: "amount" })).status).toBe(200);
    expect((await rows(me.id))[0]!.status).toBe("rejected");
    // Not verified, so the ID is needed again
    expect((await request(server).post("/billing/checkout").set(auth(me.token)).send({ ...base, trxId: trx() })).status).toBe(400);
    expect((await withId(me.token)).status).toBe(201);
    expect(await rows(me.id)).toHaveLength(2);
  });
});
