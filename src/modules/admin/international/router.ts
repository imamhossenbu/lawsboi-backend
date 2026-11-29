import { Router, type RequestHandler } from "express";
import { z, type ZodType } from "zod";
import { unwrap } from "../../../lib/errors.js";
import { db } from "../../../lib/supabase.js";
import { requirePermission, requireTeam } from "../../../middleware/auth.js";
import { parsed, validate } from "../../../middleware/validate.js";
import { logAudit } from "../../audit/service.js";
import { adminCaseDetailOf, adminCaseOf, adminInstrumentDetailOf, adminInstrumentOf, caseKinds, instrumentCategories, intlCourts, linkStatuses } from "../../international/shared.js";

// The team's side of international law (admin → Laws → International law), under the laws permissions: list with
// search and filters, add, edit, hide from the site, delete. Instruments and cases share the routes by `kind`.

export const adminInternationalRouter = Router();
adminInternationalRouter.use(requireTeam, requirePermission("laws.view"));

const kindParam = z.object({ kind: z.enum(["instruments", "cases"]) });
const idParam = kindParam.extend({ id: z.string().regex(/^(INS-\d{4,}|ICS-\d{5,})$/) });
type Kind = z.infer<typeof kindParam>["kind"];
const table = (kind: Kind) => (kind === "instruments" ? "intl_instruments" : "intl_cases");

const listQuery = z.object({
  q: z.string().trim().max(120).optional(),
  // A category (instruments) or a court (cases)
  group: z.string().trim().max(40).optional(),
  status: z.enum([...linkStatuses, "all"]).default("all"),
  visibility: z.enum(["all", "published", "hidden"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(25),
});

adminInternationalRouter.get("/:kind", validate("params", kindParam), validate("query", listQuery), async (req, res) => {
  const { kind } = parsed<{ kind: Kind }>(req, "params");
  const q = parsed<z.infer<typeof listQuery>>(req, "query");
  // Both tables share every column but the group one; typed as instruments so the builder accepts either
  const groupCol = (kind === "instruments" ? "category" : "court") as "category";
  // The texts stay out of the list; the editor loads one entry with its text (GET /:kind/:id)
  const columns = `id,number,public_id,name,name_bn,year,url,link_status,notes,notes_bn,http_status,checked_at,sort,published,has_text,source_url,created_at,updated_at,${kind === "instruments" ? "category,publisher" : "court,case_ref,kind"}`;
  let query = db.from(table(kind) as "intl_instruments").select(columns, { count: "exact" });
  if (q.group) query = query.eq(groupCol, q.group);
  if (q.status !== "all") query = query.eq("link_status", q.status);
  if (q.visibility !== "all") query = query.eq("published", q.visibility === "published");
  if (q.q) {
    const term = q.q.replace(/[%_,()]/g, " ");
    query = query.or(kind === "instruments" ? `name.ilike.%${term}%,name_bn.ilike.%${term}%,publisher.ilike.%${term}%` : `name.ilike.%${term}%,name_bn.ilike.%${term}%,case_ref.ilike.%${term}%`);
  }
  const from = (q.page - 1) * q.perPage;
  // The tallies cover every row; the database answers at most 1,000 rows a request, so they're read in pages
  const tallyRows = async () => {
    const out: unknown[] = [];
    for (let at = 0; ; at += 1000) {
      const { data, error } = await db.from(table(kind)).select(`${groupCol},link_status,published`).order("number").range(at, at + 999);
      if (error) throw error;
      out.push(...data);
      if (data.length < 1000) return out;
    }
  };
  const [list, all] = await Promise.all([query.order(groupCol).order("sort").order("number").range(from, from + q.perPage - 1), tallyRows()]);
  if (list.error) throw list.error;
  const rows = all as unknown as { link_status: string; published: boolean; category?: string; court?: string }[];
  const tally = (pick: (r: (typeof rows)[number]) => string) => rows.reduce<Record<string, number>>((m, r) => ((m[pick(r)] = (m[pick(r)] ?? 0) + 1), m), {});
  const items = kind === "instruments" ? list.data.map((r) => adminInstrumentOf(r as never)) : list.data.map((r) => adminCaseOf(r as never));
  res.json({
    items,
    total: list.count ?? 0,
    page: q.page,
    perPage: q.perPage,
    stats: {
      total: rows.length,
      published: rows.filter((r) => r.published).length,
      byStatus: tally((r) => r.link_status),
      byGroup: tally((r) => (kind === "instruments" ? r.category! : r.court!)),
    },
  });
});

const common = {
  name: z.string().trim().min(2).max(600),
  nameBn: z.string().trim().max(600).default(""),
  year: z.number().int().min(1600).max(2100).nullable().default(null),
  // The official address, kept as the source note; the text itself is read on Lawsboi
  url: z.union([z.url().max(1000), z.literal("")]).default(""),
  // Left out (the list's show/hide toggle, which has no text in hand) keeps what is stored
  sourceUrl: z.union([z.url().max(1000), z.literal("")]).optional(),
  body: z.string().max(20_000_000).optional(),
  bodyBn: z.string().max(20_000_000).optional(),
  linkStatus: z.enum(linkStatuses).default("pattern"),
  notes: z.string().trim().max(1000).default(""),
  notesBn: z.string().trim().max(1000).default(""),
  sort: z.number().int().min(0).max(100_000).default(0),
  published: z.boolean().default(true),
};
const instrumentSchema = z.object({ ...common, category: z.enum(instrumentCategories), publisher: z.string().trim().max(200).default("") });
const caseSchema = z.object({ ...common, court: z.enum(intlCourts), ref: z.string().trim().max(200).default(""), kind: z.enum(caseKinds) });
const schemaOf = (kind: Kind) => (kind === "instruments" ? instrumentSchema : caseSchema);

function rowOf(kind: Kind, body: unknown) {
  const b = body as z.infer<typeof instrumentSchema> & z.infer<typeof caseSchema>;
  const base = { name: b.name, name_bn: b.nameBn, year: b.year, url: b.url, ...(b.sourceUrl !== undefined && { source_url: b.sourceUrl }), ...(b.body !== undefined && { body: b.body }), ...(b.bodyBn !== undefined && { body_bn: b.bodyBn }), link_status: b.linkStatus, notes: b.notes, notes_bn: b.notesBn, sort: b.sort, published: b.published };
  return kind === "instruments" ? { ...base, category: b.category, publisher: b.publisher } : { ...base, court: b.court, case_ref: b.ref, kind: b.kind };
}

/** Validates the body against the kind named in the address (the schema differs per kind). */
const validateBody: RequestHandler = (req, res, next) => validate("body", schemaOf(parsed<{ kind: Kind }>(req, "params").kind) as ZodType)(req, res, next);

const out = (kind: Kind, r: unknown) => (kind === "instruments" ? adminInstrumentDetailOf(r as never) : adminCaseDetailOf(r as never));
const label = (r: { name: string; name_bn: string }) => ({ en: r.name, bn: r.name_bn || r.name });
const auditType = (kind: Kind) => (kind === "instruments" ? "intl_instrument" : "intl_case");

adminInternationalRouter.post("/:kind", requirePermission("laws.add"), validate("params", kindParam), validateBody, async (req, res) => {
  const { kind } = parsed<{ kind: Kind }>(req, "params");
  const r = unwrap(await db.from(table(kind)).insert(rowOf(kind, req.body) as never).select("*").single()) as { public_id: string; name: string; name_bn: string };
  await logAudit(req, { action: "intl.create", target: { type: auditType(kind), id: r.public_id, label: label(r) } });
  res.status(201).json({ item: out(kind, r) });
});

const find = async (kind: Kind, id: string) => unwrap(await db.from(table(kind)).select("*").eq("public_id", id).maybeSingle(), "That entry") as { id: string; public_id: string; name: string; name_bn: string };

adminInternationalRouter.get("/:kind/:id", validate("params", idParam), async (req, res) => {
  const { kind, id } = parsed<{ kind: Kind; id: string }>(req, "params");
  res.json({ item: out(kind, await find(kind, id)) });
});

adminInternationalRouter.patch("/:kind/:id", requirePermission("laws.edit"), validate("params", idParam), validateBody, async (req, res) => {
  const { kind, id } = parsed<{ kind: Kind; id: string }>(req, "params");
  const before = await find(kind, id);
  const r = unwrap(await db.from(table(kind)).update(rowOf(kind, req.body) as never).eq("id", before.id).select("*").single()) as { public_id: string; name: string; name_bn: string };
  await logAudit(req, { action: "intl.edit", target: { type: auditType(kind), id: r.public_id, label: label(r) } });
  res.json({ item: out(kind, r) });
});

adminInternationalRouter.delete("/:kind/:id", requirePermission("laws.edit"), validate("params", idParam), async (req, res) => {
  const { kind, id } = parsed<{ kind: Kind; id: string }>(req, "params");
  const r = await find(kind, id);
  await db.from(table(kind)).delete().eq("id", r.id);
  await logAudit(req, { action: "intl.delete", target: { type: auditType(kind), id: r.public_id, label: label(r) } });
  res.status(204).end();
});
