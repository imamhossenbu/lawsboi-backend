import { Router } from "express";
import { z } from "zod";
import { requireReader } from "../../middleware/auth.js";
import { parsed, validate } from "../../middleware/validate.js";
import { phoneSchema } from "../../lib/phone.js";
import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { changePasswordSchema } from "../auth/schemas.js";
import { changePassword, deleteAccount } from "../auth/service.js";
import { updateAccount } from "../../lib/accounts.js";
import { borrowedTeamOf } from "../billing/team.js";
import { profileOf } from "./service.js";
import { limitsOf } from "./limits.js";
import { notFound } from "../../lib/errors.js";
import { sendPdf } from "../../lib/pdf/document.js";
import { findOrgInvoice, orgInvoicePdf } from "../orgs/invoice.js";
import { orgInvoices, orgUsageFull } from "../orgs/service.js";
import { viewerIp } from "../../lib/viewer-ip.js";

export const meRouter = Router();
meRouter.use(requireReader);

/** `team`: the team plan a member is on while `plan`, their own, is free; null for everyone else. */
meRouter.get("/", async (req, res) => {
  res.json({ user: { ...profileOf(req.reader!), team: await borrowedTeamOf(req.reader!) } });
});

/** The campus contact person's page: their organization's licence, pooled use and invoices. */
meRouter.get("/institution", async (req, res) => {
  const org = (await db.from("organizations").select("*").eq("contact_user_id", req.reader!.id).order("number").limit(1).maybeSingle()).data;
  if (!org) throw notFound("An institution for this account");
  const [usage, invoices] = await Promise.all([orgUsageFull(org.id), orgInvoices(org.id)]);
  res.json({
    name: { en: org.name, bn: org.name_bn || org.name },
    activeUntil: org.active_until,
    status: org.status,
    ipRanges: org.ip_ranges as string[],
    pools: { questions: org.monthly_questions, pdfs: org.monthly_pdfs },
    usage,
    invoices,
  });
});

const invoicePdfQuery = z.object({ lang: z.enum(["en", "bn"]).optional(), inline: z.enum(["1"]).optional() });

/** One of the institution's invoices as a PDF; only the contact person's own organization's. */
meRouter.get("/institution/invoices/:invoiceId/pdf", validate("params", z.object({ invoiceId: z.string().uuid() })), validate("query", invoicePdfQuery), async (req, res) => {
  const me = req.reader!;
  const { invoiceId } = parsed<{ invoiceId: string }>(req, "params");
  const q = parsed<z.infer<typeof invoicePdfQuery>>(req, "query");
  const orgs = (await db.from("organizations").select("*").eq("contact_user_id", me.id)).data ?? [];
  const invoice = orgs.length ? (await db.from("org_invoices").select("*").eq("id", invoiceId).in("org_id", orgs.map((o) => o.id)).maybeSingle()).data : null;
  const org = orgs.find((o) => o.id === invoice?.org_id);
  if (!invoice || !org) throw notFound("That invoice");
  const { bytes, name } = await orgInvoicePdf(invoice, org, q.lang ?? me.lang);
  sendPdf(res, bytes, name, !!q.inline);
});

meRouter.get("/limits", async (req, res) => {
  res.json(await limitsOf(req.reader!.id, viewerIp(req)));
});

const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    lang: z.enum(["en", "bn"]),
    profile: z
      .object({
        phone: phoneSchema,
        profession: z.enum(["student", "researcher", "lawyer", "judge", "academic", "other"]),
        organization: z.string().trim().max(120),
        location: z.string().trim().max(120),
        photo: z.string().max(200_000).nullable(),
      })
      .partial(),
    preferences: z.record(z.string(), z.unknown()),
    notifications: z.record(z.string(), z.unknown()),
  })
  .partial();

meRouter.patch("/", validate("body", patchSchema), async (req, res) => {
  const b = req.body;
  const me = req.reader!;
  const patch = {
    ...(b.name !== undefined && { name: b.name }),
    ...(b.lang !== undefined && { lang: b.lang }),
    ...(b.profile?.phone !== undefined && { phone: b.profile.phone }),
    ...(b.profile?.profession !== undefined && { profession: b.profile.profession }),
    ...(b.profile?.organization !== undefined && { organization: b.profile.organization }),
    ...(b.profile?.location !== undefined && { location: b.profile.location }),
    ...(b.profile?.photo !== undefined && { photo_url: b.profile.photo }),
    ...(b.preferences !== undefined && { preferences: { ...(me.preferences as object), ...b.preferences } as never }),
    ...(b.notifications !== undefined && { notifications: { ...(me.notifications as object), ...b.notifications } as never }),
  };
  const updated = unwrap(await db.from("profiles").update(patch).eq("id", me.id).select("*").single(), "Your profile");
  if (b.name !== undefined || b.lang !== undefined) {
    await updateAccount(me.id, { meta: { kind: "reader", name: updated.name, lang: updated.lang } });
  }
  res.json({ user: { ...profileOf(updated), team: await borrowedTeamOf(updated) } });
});

meRouter.post("/password", validate("body", changePasswordSchema), async (req, res) => {
  await changePassword(req.reader!.email, req.reader!.id, req.body.current, req.body.password, req.authUser!.sessionId);
  res.json({ ok: true });
});

/** Closes the account. The password confirms it's really them; everything they own goes with the account. */
meRouter.delete("/", validate("body", z.object({ password: z.string().min(1) })), async (req, res) => {
  await deleteAccount(req.reader!.email, req.reader!.id, req.body.password);
  res.status(204).end();
});

/* ---------------------------------------------------------- notifications */

// The reader's own notifications (ticket replies, payment outcomes, legal news) beside the announcements in the
// bell, newest first. Opening one marks it read; "mark all read" clears the badge.

const noticeQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(30) });

meRouter.get("/notifications", validate("query", noticeQuery), async (req, res) => {
  const { limit } = noticeQuery.parse(req.query);
  const me = req.reader!.id;
  const [rows, unread] = await Promise.all([
    db.from("reader_notifications").select("*").eq("user_id", me).order("created_at", { ascending: false }).limit(limit),
    db.from("reader_notifications").select("id", { count: "exact", head: true }).eq("user_id", me).is("read_at", null),
  ]);
  res.json({
    notifications: unwrap(rows).map((n) => ({
      id: n.id,
      kind: n.kind,
      title: { en: n.title, bn: n.title_bn },
      body: { en: n.body, bn: n.body_bn },
      link: n.link,
      at: n.created_at,
      read: !!n.read_at,
    })),
    unread: unread.count ?? 0,
  });
});

meRouter.post("/notifications/read-all", async (req, res) => {
  await db.from("reader_notifications").update({ read_at: new Date().toISOString() }).eq("user_id", req.reader!.id).is("read_at", null);
  res.status(204).end();
});

meRouter.post("/notifications/:id/read", validate("params", z.object({ id: z.uuid() })), async (req, res) => {
  await db.from("reader_notifications").update({ read_at: new Date().toISOString() }).eq("user_id", req.reader!.id).eq("id", String(req.params.id)).is("read_at", null);
  res.status(204).end();
});

/* --------------------------------------------------------- contact messages */

// What the reader wrote on the contact page and the team's reply, newest first: messages sent while signed in, and
// ones sent signed out from the account's own email address.

meRouter.get("/contact-messages", async (req, res) => {
  const me = req.reader!;
  const email = me.email.toLowerCase().replace(/[,()"]/g, "");
  const rows = unwrap(
    await db
      .from("contact_messages")
      .select("public_id,topic,subject,message,status,reply,replied_at,created_at")
      .or(`user_id.eq.${me.id},email.eq."${email}"`)
      .order("created_at", { ascending: false })
      .limit(50),
  );
  res.json({
    messages: rows.map((m) => ({
      id: m.public_id,
      topic: m.topic,
      subject: m.subject,
      message: m.message,
      // The team's own states stay inside: the reader sees whether it is answered
      status: m.reply ? "replied" : "waiting",
      reply: m.reply,
      repliedAt: m.replied_at,
      createdAt: m.created_at,
    })),
  });
});

/* ----------------------------------------------------------------- resume */

// Where the reader left off (the page, how far down, its title), so the site can offer "continue where you left
// off" on any device. Kept in profiles.preferences.resume.

const resumeSchema = z.object({
  path: z.string().trim().min(1).max(600).regex(/^\/(?!\/)/, "A site path."),
  title: z.string().trim().max(240).default(""),
  scroll: z.number().min(0).max(1).default(0),
});

meRouter.get("/resume", (req, res) => {
  const prefs = (req.reader!.preferences ?? {}) as { resume?: unknown };
  res.json({ resume: prefs.resume ?? null });
});

meRouter.put("/resume", validate("body", resumeSchema), async (req, res) => {
  const prefs = (req.reader!.preferences ?? {}) as Record<string, unknown>;
  const resume = { ...(req.body as z.infer<typeof resumeSchema>), at: new Date().toISOString() };
  await db.from("profiles").update({ preferences: { ...prefs, resume } as never }).eq("id", req.reader!.id);
  res.json({ resume });
});
