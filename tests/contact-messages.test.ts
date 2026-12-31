import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 90_000 });
// No mail and no Telegram message to the team's chat from a test run
vi.mock("../src/lib/mail/send.js", () => ({ sendMail: vi.fn(async () => "sent") }));
vi.mock("../src/lib/telegram.js", async (importOriginal) => ({ ...(await importOriginal<object>()), notifyTeam: vi.fn(async () => undefined) }));
import request from "supertest";
import type { Express } from "express";
import { adminToken, app, reader } from "./billing.helpers.js";

let server: Express;
let admin: string;
let me: Awaited<ReturnType<typeof reader>>;
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const sent: string[] = [];

beforeAll(async () => {
  server = await app();
  admin = await adminToken(server);
  me = await reader(server, "contact");
}, 60_000);

afterAll(async () => {
  const { db } = await import("../src/lib/supabase.js");
  if (sent.length) await db.from("contact_messages").delete().in("public_id", sent);
  if (me) await db.from("reader_notifications").delete().eq("user_id", me.id);
  await me?.cleanup();
});

describe("contact replies on the reader's account", () => {
  it("needs a signed-in reader", async () => {
    expect((await request(server).get("/me/contact-messages")).status).toBe(401);
  });

  it("lists a message sent signed in and one sent signed out from the account's address, newest first", async () => {
    const body = { name: "Test contact", phone: "01712-908070", topic: "billing", subject: "Six months at once", message: "Can I pay for six months in one go?", lang: "en" };
    const signedIn = await request(server).post("/contact/messages").set(auth(me.token)).send({ ...body, email: me.email });
    expect(signedIn.status).toBe(201);
    sent.push(signedIn.body.id);
    // Signed out, with the address typed in capitals: still the reader's
    const signedOut = await request(server).post("/contact/messages").send({ ...body, subject: "Signed out", email: me.email.toUpperCase() });
    expect(signedOut.status).toBe(201);
    sent.push(signedOut.body.id);

    const res = await request(server).get("/me/contact-messages").set(auth(me.token));
    expect(res.status).toBe(200);
    expect(res.body.messages.map((m: { id: string }) => m.id)).toEqual([signedOut.body.id, signedIn.body.id]);
    expect(res.body.messages[1]).toMatchObject({ topic: "billing", subject: "Six months at once", status: "waiting", reply: null });
    // The team's own fields stay inside
    expect(res.body.messages[1]).not.toHaveProperty("ip");
    expect(res.body.messages[1]).not.toHaveProperty("email");
  });

  it("shows the team's reply and rings the reader's bell", async () => {
    const reply = await request(server).post(`/admin/messages/${sent[0]}/reply`).set(auth(admin)).send({ text: "Yes — choose 6 months at checkout." });
    expect(reply.status).toBe(200);

    const res = await request(server).get("/me/contact-messages").set(auth(me.token));
    const mine = res.body.messages.find((m: { id: string }) => m.id === sent[0]);
    expect(mine).toMatchObject({ status: "replied", reply: "Yes — choose 6 months at checkout." });
    expect(mine.repliedAt).toBeTruthy();

    // The bell row is written in the background
    let notice: { kind: string; link: string } | undefined;
    for (let i = 0; i < 10 && !notice; i++) {
      const bell = await request(server).get("/me/notifications").set(auth(me.token));
      notice = bell.body.notifications.find((n: { kind: string }) => n.kind === "contact_reply");
      if (!notice) await new Promise((r) => setTimeout(r, 300));
    }
    expect(notice).toMatchObject({ kind: "contact_reply", link: "/dashboard/help/messages" });
  });

  it("doesn't show another reader's messages", async () => {
    const other = await reader(server, "contact-other");
    try {
      const res = await request(server).get("/me/contact-messages").set(auth(other.token));
      expect(res.status).toBe(200);
      expect(res.body.messages).toEqual([]);
    } finally {
      await other.cleanup();
    }
  });
});
