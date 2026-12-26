import { Router } from "express";
import { z } from "zod";
import { badRequest, unwrap } from "../../../lib/errors.js";
import { db } from "../../../lib/supabase.js";
import { requirePermission, requireTeam } from "../../../middleware/auth.js";
import { parsed, validate } from "../../../middleware/validate.js";
import { logAudit } from "../../audit/service.js";
import { guideCategories, guideOf, guideSlug, SLUG, type GuideRow } from "../../guides/shared.js";

// The team's side of legal guides: every guide with drafts, writing, publishing and deleting.

export const adminGuidesRouter = Router();
adminGuidesRouter.use(requireTeam, requirePermission("guides.view"));

// The reviewer as typed, each language on its own, so the editor doesn't show a fallback as if it had been written
const adminGuideOf = (g: GuideRow) => ({
  ...guideOf(g, true),
  reviewer: { name: g.reviewer_name, nameBn: g.reviewer_name_bn, title: g.reviewer_title, titleBn: g.reviewer_title_bn },
  order: g.sort_order,
  status: g.status,
  createdAt: g.created_at,
});

const listQuery = z.object({
  status: z.enum(["all", "published", "draft"]).default("all"),
  category: z.enum([...guideCategories, "all"]).default("all"),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
});

adminGuidesRouter.get("/", validate("query", listQuery), async (req, res) => {
  const q = parsed<z.infer<typeof listQuery>>(req, "query");
  let query = db.from("guides").select("*", { count: "exact" });
  if (q.status !== "all") query = query.eq("status", q.status);
  if (q.category !== "all") query = query.eq("category", q.category);
  if (q.q) {
    const term = q.q.replace(/[%_,()"\\]/g, " ");
    query = query.or(`title.ilike.%${term}%,title_bn.ilike.%${term}%,summary.ilike.%${term}%,summary_bn.ilike.%${term}%`);
  }
  const from = (q.page - 1) * q.perPage;
  const [{ data, count, error }, published, drafts, views] = await Promise.all([
    query.order("sort_order").order("number").range(from, from + q.perPage - 1),
    db.from("guides").select("id", { count: "exact", head: true }).eq("status", "published"),
    db.from("guides").select("id", { count: "exact", head: true }).eq("status", "draft"),
    db.from("guides").select("views"),
  ]);
  res.json({
    guides: unwrap({ data, error }).map(adminGuideOf),
    total: count ?? 0,
    page: q.page,
    perPage: q.perPage,
    stats: { published: published.count ?? 0, drafts: drafts.count ?? 0, views: (views.data ?? []).reduce((s, r) => s + r.views, 0) },
  });
});

const idParam = z.object({ id: z.string().regex(/^GDE-\d{5,}$/) });
const find = async (id: string) => unwrap(await db.from("guides").select("*").eq("public_id", id).maybeSingle(), "That guide");

adminGuidesRouter.get("/:id", validate("params", idParam), async (req, res) => {
  res.json({ guide: adminGuideOf(await find(parsed<{ id: string }>(req, "params").id)) });
});

const person = z.string().trim().max(160).default("");
export const guideSchema = z.object({
  /** Empty: made from the English title. */
  slug: z.string().trim().max(100).regex(SLUG, "Use small letters, digits and hyphens.").or(z.literal("")).default(""),
  title: z.string().trim().min(3).max(240),
  titleBn: z.string().trim().max(240).default(""),
  summary: z.string().trim().max(600).default(""),
  summaryBn: z.string().trim().max(600).default(""),
  body: z.string().trim().max(60_000).default(""),
  bodyBn: z.string().trim().max(60_000).default(""),
  category: z.enum(guideCategories).default("other"),
  cover: z.url({ protocol: /^https?$/ }).max(1000).nullable().default(null),
  reviewer: z.object({ name: person, nameBn: person, title: person, titleBn: person }).default({ name: "", nameBn: "", title: "", titleBn: "" }),
  checkedOn: z.iso.date().nullable().default(null),
  order: z.number().int().min(0).max(9999).default(100),
});
type GuideBody = z.infer<typeof guideSchema>;

const rowOf = (b: GuideBody) => ({
  slug: b.slug || guideSlug(b.title),
  title: b.title,
  title_bn: b.titleBn,
  summary: b.summary,
  summary_bn: b.summaryBn,
  body: b.body,
  body_bn: b.bodyBn,
  category: b.category,
  cover_url: b.cover,
  reviewer_name: b.reviewer.name,
  reviewer_name_bn: b.reviewer.nameBn,
  reviewer_title: b.reviewer.title,
  reviewer_title_bn: b.reviewer.titleBn,
  checked_on: b.checkedOn,
  sort_order: b.order,
});

const label = (g: GuideRow) => ({ en: g.title, bn: g.title_bn || g.title });
const SAME_ADDRESS = "A guide with that address";

/** What a guide needs in both languages before readers see it. */
function assertComplete(g: Pick<GuideRow, "title_bn" | "summary" | "summary_bn" | "body" | "body_bn">) {
  const missing = (["title_bn", "summary", "summary_bn", "body", "body_bn"] as const).filter((k) => !g[k].trim());
  if (missing.length) throw badRequest("A published guide needs its title, summary and text in both languages.", Object.fromEntries(missing.map((k) => [k, "required"])));
}

adminGuidesRouter.post("/", requirePermission("guides.write"), validate("body", guideSchema), async (req, res) => {
  const g = unwrap(await db.from("guides").insert({ ...rowOf(req.body), author_id: req.member!.id }).select("*").single(), SAME_ADDRESS);
  await logAudit(req, { action: "guide.create", target: { type: "guide", id: g.public_id, label: label(g) } });
  res.status(201).json({ guide: adminGuideOf(g) });
});

adminGuidesRouter.patch("/:id", requirePermission("guides.write"), validate("params", idParam), validate("body", guideSchema), async (req, res) => {
  const before = await find(parsed<{ id: string }>(req, "params").id);
  // Once it has been out, its address stays: links and search results point at it
  const row = { ...rowOf(req.body), ...(before.published_at || !(req.body as GuideBody).slug ? { slug: before.slug } : {}) };
  if (before.status === "published") assertComplete(row);
  const g = unwrap(await db.from("guides").update(row).eq("id", before.id).select("*").single(), SAME_ADDRESS);
  await logAudit(req, { action: "guide.edit", target: { type: "guide", id: g.public_id, label: label(g) } });
  res.json({ guide: adminGuideOf(g) });
});

adminGuidesRouter.post("/:id/publish", requirePermission("guides.publish"), validate("params", idParam), validate("body", z.object({ published: z.boolean() })), async (req, res) => {
  const before = await find(parsed<{ id: string }>(req, "params").id);
  const published = req.body.published as boolean;
  if (published) assertComplete(before);
  const g = unwrap(
    await db
      .from("guides")
      .update({ status: published ? "published" : "draft", ...(published && !before.published_at ? { published_at: new Date().toISOString() } : {}) })
      .eq("id", before.id)
      .select("*")
      .single(),
  );
  await logAudit(req, { action: published ? "guide.publish" : "guide.unpublish", target: { type: "guide", id: g.public_id, label: label(g) } });
  res.json({ guide: adminGuideOf(g) });
});

adminGuidesRouter.delete("/:id", requirePermission("guides.delete"), validate("params", idParam), async (req, res) => {
  const g = await find(parsed<{ id: string }>(req, "params").id);
  unwrap(await db.from("guides").delete().eq("id", g.id).select("id"));
  await logAudit(req, { action: "guide.delete", target: { type: "guide", id: g.public_id, label: label(g) } });
  res.status(204).end();
});
