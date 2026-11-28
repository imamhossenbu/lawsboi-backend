import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Express } from "express";
import { adminToken, app, reader } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

type Sent = { to: string; subject: string; text: string; attachments?: { filename: string; content: Buffer; contentType?: string }[] };
const sent = vi.hoisted(() => [] as Sent[]);
vi.mock("../src/lib/mail/send.js", () => ({
  sendMail: vi.fn(async (m: Sent) => {
    sent.push(m);
    return "sent";
  }),
}));

let server: Express;
let admin: string;
let db: typeof import("../src/lib/supabase.js").db;
let contact: Awaited<ReturnType<typeof reader>>;
const orgIds: string[] = [];
const as = (t: string) => ({ Authorization: `Bearer ${t}` });
const mailsTo = (email: string) => sent.filter((m) => m.to === email);
const until = async (fn: () => boolean) => {
  for (let i = 0; i < 50 && !fn(); i++) await new Promise((r) => setTimeout(r, 100));
};

async function org(contactId: string | null) {
  const { data, error } = await db.from("organizations").insert({ name: "Mail Test University", contact_user_id: contactId, active_until: "2041-12-31T00:00:00Z", status: "active" }).select("*").single();
  if (error) throw new Error(error.message);
  orgIds.push(data.id);
  return data;
}

beforeAll(async () => {
  server = await app();
  ({ db } = await import("../src/lib/supabase.js"));
  admin = await adminToken(server);
  contact = await reader(server, "oinv-contact");
}, 90_000);

afterAll(async () => {
  try {
    if (orgIds.length) {
      const ids = ((await db.from("organizations").select("public_id").in("id", orgIds)).data ?? []).map((o) => o.public_id);
      if (ids.length) await db.from("audit_logs").delete().eq("target_type", "organization").in("target_id", ids);
      await db.from("org_invoices").delete().in("org_id", orgIds);
      await db.from("organizations").delete().in("id", orgIds);
    }
  } finally {
    await contact?.cleanup();
  }
}, 90_000);

describe("recording a campus invoice mails the contact person", () => {
  it("sends one mail with the PDF to the contact, and the response is unchanged", async () => {
    const o = await org(contact.id);
    const res = await request(server).post(`/admin/organizations/${o.public_id}/invoices`).set(as(admin)).send({ period: "2041-03", amount: 5000, method: "bank", reference: "OINV-1" });
    expect(res.status).toBe(201);
    expect(Object.keys(res.body)).toEqual(["invoices"]);
    expect(res.body.invoices).toHaveLength(1);
    await until(() => mailsTo(contact.email).length > 0);
    const mails = mailsTo(contact.email);
    expect(mails).toHaveLength(1);
    expect(mails[0]!.subject).toContain("campus licence invoice");
    expect(mails[0]!.text).toContain("Mail Test University");
    expect(mails[0]!.text).toContain("/dashboard/institution");
    const att = mails[0]!.attachments!;
    expect(att).toHaveLength(1);
    expect(att[0]!.contentType).toBe("application/pdf");
    expect(att[0]!.filename).toMatch(/\.pdf$/);
    expect(att[0]!.content.subarray(0, 4).toString()).toBe("%PDF");
  });

  it("sends nothing for an organization without a contact", async () => {
    const o = await org(null);
    const before = sent.length;
    const res = await request(server).post(`/admin/organizations/${o.public_id}/invoices`).set(as(admin)).send({ period: "2041-03", amount: 100, method: "bank", reference: "OINV-2" });
    expect(res.status).toBe(201);
    await new Promise((r) => setTimeout(r, 1500));
    expect(sent.length).toBe(before);
  });
});
