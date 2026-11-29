import { Router } from "express";
import { isIP } from "node:net";
import { z } from "zod";
import { requirePermission, requireTeam } from "../../../middleware/auth.js";
import { parsed, validate } from "../../../middleware/validate.js";
import { badRequest, unwrap } from "../../../lib/errors.js";
import { db } from "../../../lib/supabase.js";
import type { Tables, TablesUpdate } from "../../../types/database.js";
import { logAudit } from "../../audit/service.js";
import { sendPdf } from "../../../lib/pdf/document.js";
import { findOrgInvoice, notifyOrgInvoice, orgInvoicePdf } from "../../orgs/invoice.js";
import { orgBilling, orgInvoices, orgUsageFull } from "../../orgs/service.js";

// The team's Organizations page: university site licences, their IP ranges, pools and manual invoices.

export const adminOrgsRouter = Router();
adminOrgsRouter.use(requireTeam);

type OrgRow = Tables<"organizations">;
/** What a new licence costs a year unless the team sets another price (the column's default too). */
export const DEFAULT_ORG_PRICE = 2999;

function addressBits(addr: string): { bits: bigint; width: number } | null {
  const v = isIP(addr);
  if (v === 4) return { bits: addr.split(".").reduce((n, o) => (n << 8n) | BigInt(o), 0n), width: 32 };
  if (v === 6) {
    let a = addr;
    const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(a);
    if (v4) {
      const [p, q, r, s] = v4[1]!.split(".").map(Number) as [number, number, number, number];
      a = a.replace(v4[1]!, `${((p << 8) | q).toString(16)}:${((r << 8) | s).toString(16)}`);
    }
    const [head, tail] = a.split("::");
    const h = head ? head.split(":") : [];
    const t = tail ? tail.split(":") : [];
    const groups = a.includes("::") ? [...h, ...Array<string>(8 - h.length - t.length).fill("0"), ...t] : h;
    return { bits: groups.reduce((n, g) => (n << 16n) | BigInt(parseInt(g || "0", 16)), 0n), width: 128 };
  }
  return null;
}

/** Why a CIDR is unusable, or null when it is a network address with a prefix of at least /16 (IPv4) or /32 (IPv6). Host bits
 * set are rejected (Postgres would too). */
export function cidrProblem(value: string): string | null {
  const m = /^([^/\s]+)\/(\d{1,3})$/.exec(value);
  if (!m) return `"${value}" is not a CIDR range like 203.0.113.0/24`;
  const a = addressBits(m[1]!);
  const prefix = Number(m[2]);
  if (!a || prefix > a.width) return `"${value}" is not a valid IPv4 or IPv6 range`;
  // A campus is never bigger than this; a wider range would hand the licence to a whole ISP (or the internet)
  const widest = a.width === 32 ? 16 : 32;
  if (prefix < widest) return `Range too wide: "${value}" is larger than /${widest}; list the campus's own ranges`;
  const hostMask = (1n << BigInt(a.width - prefix)) - 1n;
  if (a.bits & hostMask) return `"${value}" has host bits set; use the network address of the range`;
  return null;
}

const cidrList = z
  .array(z.string().transform((s) => s.trim()))
  .max(100)
  .superRefine((list, ctx) => {
    for (const v of list) {
      const p = cidrProblem(v);
      if (p) ctx.addIssue({ code: "custom", message: p });
    }
  });

const orgBody = z.object({
  name: z.string().trim().min(1).max(160),
  nameBn: z.string().trim().max(160).optional(),
  contactEmail: z.string().trim().toLowerCase().max(200).optional().or(z.literal("").transform(() => null)),
  ipRanges: cidrList,
  monthlyQuestions: z.number().int().min(0).max(10_000_000),
  monthlyPdfs: z.number().int().min(0).max(10_000_000),
  activeUntil: z.iso.datetime({ offset: true }),
  status: z.enum(["active", "suspended"]),
  notes: z.string().max(4000),
  price: z.number().int().min(0).max(100_000_000),
  billingCycle: z.enum(["monthly", "yearly", "once"]),
});
type OrgBody = z.infer<typeof orgBody>;

const idParam = z.object({ id: z.string().regex(/^ORG-\d{4,}$/) });

async function contactId(email: string | null | undefined): Promise<string | null | undefined> {
  if (email === undefined) return undefined;
  if (email === null || email === "") return null;
  const p = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (!p.data) throw badRequest("No account has that email.", { contactEmail: "unknown" });
  return p.data.id;
}

async function shapeOf(o: OrgRow, contact: { id: string; public_id: string; name: string; email: string } | null) {
  return {
    id: o.public_id,
    name: { en: o.name, bn: o.name_bn || o.name },
    contact: contact ? { id: contact.public_id, name: contact.name, email: contact.email } : null,
    ipRanges: o.ip_ranges as string[],
    pools: { questions: o.monthly_questions, pdfs: o.monthly_pdfs },
    activeUntil: o.active_until,
    status: o.status,
    notes: o.notes,
    price: o.price,
    billingCycle: o.billing_cycle,
    billing: await orgBilling(o),
    usage: await orgUsageFull(o.id),
  };
}

async function contactOf(o: OrgRow) {
  if (!o.contact_user_id) return null;
  return (await db.from("profiles").select("id,public_id,name,email").eq("id", o.contact_user_id).maybeSingle()).data ?? null;
}

async function findOrg(publicId: string): Promise<OrgRow> {
  return unwrap(await db.from("organizations").select("*").eq("public_id", publicId).maybeSingle(), "That organization");
}

const label = (o: OrgRow) => ({ type: "organization", id: o.public_id, label: { en: o.name, bn: o.name_bn || o.name } });

adminOrgsRouter.get("/", requirePermission("plans.view"), async (_req, res) => {
  const rows = unwrap(await db.from("organizations").select("*").order("number"));
  const ids = rows.map((r) => r.contact_user_id).filter((x): x is string => !!x);
  const profiles = ids.length ? unwrap(await db.from("profiles").select("id,public_id,name,email").in("id", ids)) : [];
  const byId = new Map(profiles.map((p) => [p.id, p]));
  res.json({ organizations: await Promise.all(rows.map((o) => shapeOf(o, (o.contact_user_id && byId.get(o.contact_user_id)) || null))) });
});

adminOrgsRouter.post("/", requirePermission("plans.create"), validate("body", orgBody.partial({ contactEmail: true, price: true, billingCycle: true })), async (req, res) => {
  const b = req.body as OrgBody;
  const contact = await contactId(b.contactEmail);
  const row = unwrap(
    await db
      .from("organizations")
      .insert({ name: b.name, name_bn: b.nameBn ?? "", contact_user_id: contact ?? null, ip_ranges: b.ipRanges, monthly_questions: b.monthlyQuestions, monthly_pdfs: b.monthlyPdfs, active_until: b.activeUntil, status: b.status, notes: b.notes, price: b.price ?? DEFAULT_ORG_PRICE, billing_cycle: b.billingCycle ?? "yearly" })
      .select("*")
      .single(),
  );
  await logAudit(req, { action: "org.create", target: label(row), changes: [{ field: "ipRanges", to: b.ipRanges }, { field: "activeUntil", to: b.activeUntil }] });
  res.status(201).json({ organization: await shapeOf(row, await contactOf(row)) });
});

adminOrgsRouter.patch("/:id", requirePermission("plans.edit"), validate("params", idParam), validate("body", orgBody.partial()), async (req, res) => {
  const before = await findOrg(parsed<{ id: string }>(req, "params").id);
  const b = req.body as Partial<OrgBody>;
  const contact = await contactId(b.contactEmail);
  const patch: TablesUpdate<"organizations"> = {
    ...(b.name !== undefined && { name: b.name }),
    ...(b.nameBn !== undefined && { name_bn: b.nameBn }),
    ...(contact !== undefined && { contact_user_id: contact }),
    ...(b.ipRanges !== undefined && { ip_ranges: b.ipRanges }),
    ...(b.monthlyQuestions !== undefined && { monthly_questions: b.monthlyQuestions }),
    ...(b.monthlyPdfs !== undefined && { monthly_pdfs: b.monthlyPdfs }),
    // A new end date is a new term: its reminders must go out again
    ...(b.activeUntil !== undefined && { active_until: b.activeUntil, ...(new Date(b.activeUntil).getTime() !== new Date(before.active_until).getTime() && { reminded_at: null, reminded_1d_at: null }) }),
    ...(b.status !== undefined && { status: b.status }),
    ...(b.notes !== undefined && { notes: b.notes }),
    ...(b.price !== undefined && { price: b.price }),
    ...(b.billingCycle !== undefined && { billing_cycle: b.billingCycle }),
  };
  const row = Object.keys(patch).length ? unwrap(await db.from("organizations").update(patch).eq("id", before.id).select("*").single()) : before;
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const changes = [
    ...(b.name !== undefined && b.name !== before.name ? [{ field: "name", from: before.name, to: b.name }] : []),
    ...(b.nameBn !== undefined && b.nameBn !== before.name_bn ? [{ field: "nameBn", from: before.name_bn, to: b.nameBn }] : []),
    ...(b.ipRanges !== undefined && !same(b.ipRanges, before.ip_ranges) ? [{ field: "ipRanges", from: before.ip_ranges, to: b.ipRanges }] : []),
    ...(b.status !== undefined && b.status !== before.status ? [{ field: "status", from: before.status, to: b.status }] : []),
    ...(b.activeUntil !== undefined && new Date(b.activeUntil).getTime() !== new Date(before.active_until).getTime() ? [{ field: "activeUntil", from: before.active_until, to: b.activeUntil }] : []),
    ...(b.monthlyQuestions !== undefined && b.monthlyQuestions !== before.monthly_questions ? [{ field: "monthlyQuestions", from: before.monthly_questions, to: b.monthlyQuestions }] : []),
    ...(b.monthlyPdfs !== undefined && b.monthlyPdfs !== before.monthly_pdfs ? [{ field: "monthlyPdfs", from: before.monthly_pdfs, to: b.monthlyPdfs }] : []),
    ...(b.price !== undefined && b.price !== before.price ? [{ field: "price", from: before.price, to: b.price }] : []),
    ...(b.billingCycle !== undefined && b.billingCycle !== before.billing_cycle ? [{ field: "billingCycle", from: before.billing_cycle, to: b.billingCycle }] : []),
    ...(b.notes !== undefined && b.notes !== before.notes ? [{ field: "notes", from: before.notes, to: b.notes }] : []),
    ...(contact !== undefined && contact !== before.contact_user_id ? [{ field: "contact", from: before.contact_user_id, to: contact }] : []),
  ];
  if (changes.length) await logAudit(req, { action: "org.edit", target: label(row), changes });
  res.json({ organization: await shapeOf(row, await contactOf(row)) });
});

const invoiceBody = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM"),
  amount: z.number().int().min(0).max(100_000_000),
  method: z.string().trim().min(1).max(40),
  reference: z.string().trim().max(200).default(""),
});

adminOrgsRouter.get("/:id/invoices", requirePermission("plans.view"), validate("params", idParam), async (req, res) => {
  const org = await findOrg(parsed<{ id: string }>(req, "params").id);
  res.json({ invoices: await orgInvoices(org.id) });
});

adminOrgsRouter.post("/:id/invoices", requirePermission("plans.edit"), validate("params", idParam), validate("body", invoiceBody), async (req, res) => {
  const org = await findOrg(parsed<{ id: string }>(req, "params").id);
  const b = req.body as z.infer<typeof invoiceBody>;
  const invoice = unwrap(await db.from("org_invoices").insert({ org_id: org.id, period: `${b.period}-01`, amount: b.amount, method: b.method, reference: b.reference, created_by: req.member?.id ?? null }).select("*").single());
  notifyOrgInvoice(invoice, org);
  await logAudit(req, { action: "org.invoice", target: label(org), changes: [{ field: "invoice", to: { period: b.period, amount: b.amount, method: b.method } }] });
  res.status(201).json({ invoices: await orgInvoices(org.id) });
});

const pdfQuery = z.object({ lang: z.enum(["en", "bn"]).default("en"), inline: z.enum(["1"]).optional() });

adminOrgsRouter.get("/:id/invoices/:invoiceId/pdf", requirePermission("plans.view"), validate("params", idParam.extend({ invoiceId: z.string().uuid() })), validate("query", pdfQuery), async (req, res) => {
  const { id, invoiceId } = parsed<{ id: string; invoiceId: string }>(req, "params");
  const q = parsed<z.infer<typeof pdfQuery>>(req, "query");
  const org = await findOrg(id);
  const { bytes, name } = await orgInvoicePdf(await findOrgInvoice(org.id, invoiceId), org, q.lang);
  sendPdf(res, bytes, name, !!q.inline);
});
