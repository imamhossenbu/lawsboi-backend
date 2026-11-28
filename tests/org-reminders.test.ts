import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Express } from "express";
import { adminToken, app, reader, sweep } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

const sent = vi.hoisted(() => [] as { to: string; subject: string; text: string }[]);
const notices = vi.hoisted(() => [] as string[]);
vi.mock("../src/lib/mail/send.js", () => ({
  sendMail: vi.fn(async (m: { to: string; subject: string; text: string }) => {
    sent.push(m);
    return "sent";
  }),
}));
vi.mock("../src/lib/telegram.js", async (orig) => ({
  ...(await orig<typeof import("../src/lib/telegram.js")>()),
  notifyTeam: vi.fn(async (t: string) => void notices.push(t)),
}));

// The tick looks at every organization, so the tests run it at a made-up "now" far from any real licence's end date
const NOW = new Date("2041-06-10T06:00:00Z");
const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString();
const mailsTo = (email: string) => sent.filter((m) => m.to === email);

let server: Express;
let admin: string;
let db: typeof import("../src/lib/supabase.js").db;
let remind: typeof import("../src/modules/orgs/service.js").remindOrganizations;
let a: Awaited<ReturnType<typeof reader>>;
let b: Awaited<ReturnType<typeof reader>>;
let c: Awaited<ReturnType<typeof reader>>;
let d: Awaited<ReturnType<typeof reader>>;
const orgIds: string[] = [];
let n = 0;

async function org(contact: string | null, activeUntil: string, over: Record<string, unknown> = {}) {
  const { data, error } = await db
    .from("organizations")
    .insert({ name: `Reminder Test ${++n}`, contact_user_id: contact, active_until: activeUntil, status: "active", ...over })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  orgIds.push(data.id);
  return data;
}
const fresh = async (id: string) => (await db.from("organizations").select("*").eq("id", id).single()).data!;

beforeAll(async () => {
  server = await app();
  ({ db } = await import("../src/lib/supabase.js"));
  ({ remindOrganizations: remind } = await import("../src/modules/orgs/service.js"));
  await sweep();
  admin = await adminToken(server);
  [a, b, c, d] = await Promise.all([reader(server, "rem-a"), reader(server, "rem-b"), reader(server, "rem-c"), reader(server, "rem-d")]);
}, 90_000);

afterAll(async () => {
  try {
    if (orgIds.length) {
      const ids = ((await db.from("organizations").select("public_id").in("id", orgIds)).data ?? []).map((o) => o.public_id);
      if (ids.length) await db.from("audit_logs").delete().eq("target_type", "organization").in("target_id", ids);
      await db.from("organizations").delete().in("id", orgIds);
    }
  } finally {
    for (const p of [a, b, c, d]) await p?.cleanup();
  }
}, 90_000);

describe("campus licence reminders", () => {
  it("sends the 3-day reminder once, then the 1-day reminder once", async () => {
    const o = await org(a.id, at(2.5));
    await remind(NOW);
    expect(mailsTo(a.email)).toHaveLength(1);
    expect(mailsTo(a.email)[0]!.subject).toBe("Your Lawsboi campus licence ends in 3 days");
    expect(mailsTo(a.email)[0]!.text).toContain("Reminder Test");
    expect(mailsTo(a.email)[0]!.text).toContain("/dashboard/institution");
    expect(notices.some((t) => t.includes(o.public_id))).toBe(true);
    expect((await fresh(o.id)).reminded_at).not.toBeNull();

    // A second tick sends nothing new
    await remind(new Date(NOW.getTime() + 3_600_000));
    expect(mailsTo(a.email)).toHaveLength(1);

    // Inside the last day: the 1-day reminder, once
    const later = new Date(NOW.getTime() + 1.8 * 86_400_000);
    await remind(later);
    expect(mailsTo(a.email)).toHaveLength(2);
    expect(mailsTo(a.email)[1]!.subject).toBe("Your Lawsboi campus licence ends tomorrow");
    await remind(later);
    expect(mailsTo(a.email)).toHaveLength(2);
    expect((await fresh(o.id)).reminded_1d_at).not.toBeNull();
  });

  it("skips a missed 3-day reminder inside the last day instead of sending it late", async () => {
    await org(b.id, at(0.5));
    await remind(NOW);
    expect(mailsTo(b.email).map((m) => m.subject)).toEqual(["Your Lawsboi campus licence ends tomorrow"]);
  });

  it("skips suspended, contactless, already ended and far-off licences", async () => {
    const before = sent.length;
    const s = await org(c.id, at(2), { status: "suspended" });
    const none = await org(null, at(2));
    const past = await org(c.id, at(-1));
    const far = await org(c.id, at(10));
    await remind(NOW);
    expect(mailsTo(c.email)).toHaveLength(0);
    expect(sent.length).toBe(before);
    for (const o of [s, none, past, far]) expect((await fresh(o.id)).reminded_at).toBeNull();
  });

  it("resets the flags when an admin changes active_until, so the next term is reminded again", async () => {
    const o = await org(d.id, at(2));
    await remind(NOW);
    expect(mailsTo(d.email)).toHaveLength(1);
    expect((await fresh(o.id)).reminded_at).not.toBeNull();

    // Same date: flags stay
    const same = await request(server).patch(`/admin/organizations/${o.public_id}`).set({ Authorization: `Bearer ${admin}` }).send({ activeUntil: o.active_until, notes: "x" });
    expect(same.status).toBe(200);
    expect((await fresh(o.id)).reminded_at).not.toBeNull();

    const res = await request(server).patch(`/admin/organizations/${o.public_id}`).set({ Authorization: `Bearer ${admin}` }).send({ activeUntil: at(2.2) });
    expect(res.status).toBe(200);
    const row = await fresh(o.id);
    expect(row.reminded_at).toBeNull();
    expect(row.reminded_1d_at).toBeNull();
    await remind(NOW);
    expect(mailsTo(d.email)).toHaveLength(2);
  });
});
