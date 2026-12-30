import { verifyAccessToken } from "../../lib/accounts.js";
import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { z } from "zod";
import { db } from "../../lib/supabase.js";
import { parsed, validate } from "../../middleware/validate.js";
import { casesCitingLaw, courtTotals, getCase, latestCases, listCases, mostCitedSections } from "./cases.service.js";
import { catalogueTotals, getActText, getLaw, getOrder, getSection, LAW_TYPES, listLaws, popularLaws, SUBJECTS } from "./laws.service.js";
import { casesQuery, latestQuery, lawsQuery, provisionParam, readSchema, searchQuery, slugParam } from "./schemas.js";
import { searchLaws } from "./search.service.js";
import { sitemapIndex, sitemapSections, slugIndex } from "./sitemap.service.js";
import { sectionHub } from "./section-hub.service.js";
import { sectionLabel, text } from "./shared.js";
import { siteOnly } from "../../middleware/site-only.js";
import { requireReader } from "../../middleware/auth.js";
import { forbidden } from "../../lib/errors.js";
import { checkPdfAllowance } from "./pdf-allowance.js";
import { compareCases, MAX_COMPARED } from "./compare.service.js";
import { hasFeature } from "../../lib/feature-access.js";
import { checkAccess } from "./access.service.js";
import { accessSchema } from "./schemas.js";
import { sendPdf } from "../../lib/pdf/document.js";
import { judgmentPdf } from "../../lib/pdf/judgment.js";
import { lawPdf } from "../../lib/pdf/law.js";
import { viewerIp } from "../../lib/viewer-ip.js";

// Public: laws, sections, judgments and search, as the reader site reads them. No sign-in; only published rows.

export const catalogueRouter = Router();

/* -------------------------------------------------------------- reference */

catalogueRouter.get("/subjects", (_req, res) => {
  res.json({ subjects: Object.entries(SUBJECTS).map(([key, label]) => ({ key, label })), types: Object.entries(LAW_TYPES).map(([key, label]) => ({ key, label })) });
});

catalogueRouter.get("/totals", async (_req, res) => {
  const count = async (q: PromiseLike<{ count: number | null; error: { message: string } | null }>) => {
    const { count: n, error } = await q;
    if (error) throw new Error(`Database: ${error.message}`);
    return n ?? 0;
  };
  const head = { count: "exact", head: true } as const;
  const [laws, courts, sections, rules, judgments] = await Promise.all([
    catalogueTotals(),
    courtTotals(),
    count(db.from("law_sections").select("id", head)),
    count(db.from("law_rules").select("id", head)),
    count(db.from("judgments").select("slug", head).eq("published", true)),
  ]);
  // sections, rules and judgments are what the About page counts
  res.json({ laws, courts, sections, rules, judgments });
});

/* ------------------------------------------------------------------- laws */

catalogueRouter.get("/laws", validate("query", lawsQuery), async (req, res) => {
  const q = parsed<z.infer<typeof lawsQuery>>(req, "query");
  const result = await listLaws({
    query: q.q,
    field: q.field,
    types: q.types,
    statuses: q.statuses,
    yearFrom: q.yearFrom,
    yearTo: q.yearTo,
    subject: q.subject,
    letter: q.letter,
    sort: q.sort,
    page: q.perPage === "all" ? 1 : q.page,
    perPage: q.perPage === "all" ? 2000 : q.perPage,
  });
  if (q.fields === "summary") {
    res.json({ ...result, laws: result.laws.map(({ longTitle: _l, preamble: _p, date: _d, updatedAt: _u, ...rest }) => rest) });
    return;
  }
  res.json(result);
});

catalogueRouter.get("/laws/search", siteOnly, validate("query", searchQuery), async (req, res) => {
  const { q, limit } = parsed<z.infer<typeof searchQuery>>(req, "query");
  res.json({ hits: await searchLaws(q, limit) });
});

catalogueRouter.get("/laws/:slug", validate("params", slugParam), async (req, res) => {
  res.json(await getLaw(parsed<{ slug: string }>(req, "params").slug));
});

catalogueRouter.get("/laws/:slug/text", siteOnly, validate("params", slugParam), async (req, res) => {
  res.json({ text: await getActText(parsed<{ slug: string }>(req, "params").slug) });
});

catalogueRouter.get("/laws/:slug/cases", validate("params", slugParam), async (req, res) => {
  const { slug } = parsed<{ slug: string }>(req, "params");
  await getLaw(slug);
  res.json({ cases: await casesCitingLaw(slug) });
});

catalogueRouter.get("/laws/:slug/sections/:n", siteOnly, validate("params", provisionParam), async (req, res) => {
  const { slug, n } = parsed<{ slug: string; n: string }>(req, "params");
  res.json({ section: await getSection(slug, n) });
});

catalogueRouter.get("/laws/:slug/orders/:n", siteOnly, validate("params", provisionParam), async (req, res) => {
  const { slug, n } = parsed<{ slug: string; n: string }>(req, "params");
  res.json({ order: await getOrder(slug, n) });
});

/* ------------------------------------------------------------------ cases */

catalogueRouter.get("/cases", validate("query", casesQuery), async (req, res) => {
  const q = parsed<z.infer<typeof casesQuery>>(req, "query");
  res.json(await listCases({ query: q.q, field: q.field, courts: q.courts, types: q.types, yearFrom: q.yearFrom, yearTo: q.yearTo, law: q.law, keyword: q.keyword, sort: q.sort, page: q.perPage === "all" ? 1 : q.page, perPage: q.perPage === "all" ? 1000 : q.perPage }));
});

catalogueRouter.get("/cases/latest", validate("query", latestQuery), async (req, res) => {
  res.json({ cases: await latestCases(parsed<{ limit: number }>(req, "query").limit) });
});

const compareQuery = z.object({
  slugs: z
    .string()
    .max(400)
    .default("")
    .transform((v) => [...new Set(v.split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9][a-z0-9-]*$/i.test(s)))].slice(0, MAX_COMPARED)),
});

/** Up to three judgments side by side, for the plans the caseComparison switch names. With no slugs it only answers
 * whether this reader has it. */
catalogueRouter.get("/compare", siteOnly, requireReader, validate("query", compareQuery), async (req, res) => {
  if (!(await hasFeature(req.reader!.id, viewerIp(req), "caseComparison"))) throw forbidden("Comparing judgments comes with the Pro and Team plans. / রায় তুলনা প্রো ও টিম প্ল্যানে পাওয়া যায়।", { plan: "upgrade" });
  res.json(await compareCases(parsed<z.infer<typeof compareQuery>>(req, "query").slugs));
});

catalogueRouter.get("/cases/:slug", siteOnly, validate("params", slugParam), async (req, res) => {
  res.json({ case: await getCase(parsed<{ slug: string }>(req, "params").slug) });
});

/* -------------------------------------------------------------------- PDF */

const pdfQuery = z.object({
  lang: z.enum(["en", "bn"]).default("en"),
  // Only these sections (one section's page, or one page of the bare-act book); the whole law without it
  sections: z
    .string()
    .max(4000)
    .optional()
    .transform((v) => (v ? new Set(v.split(",").map((s) => s.trim()).filter(Boolean)) : undefined)),
});
const pdfLimiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false });

/** 403 (with the day's numbers for the reader's toast) when the reader's plan has no PDFs left for this document. */
async function assertPdfAllowed(userId: string, kind: "law" | "judgment", slug: string, ip: string | null) {
  // The pdfDownload master switch: off means nobody downloads, whatever the plan
  const { data: flag } = await db.from("feature_flags").select("enabled").eq("id", "pdfDownload").maybeSingle();
  if (flag && !flag.enabled) throw forbidden("PDF downloads are turned off right now. / পিডিএফ ডাউনলোড এখন বন্ধ আছে।");
  const a = await checkPdfAllowance(userId, kind, slug, ip);
  if (a.allowed) return;
  throw forbidden(
    a.limit === 0
      ? "PDF downloads aren't included in your plan. Upgrade to download. / আপনার প্ল্যানে পিডিএফ ডাউনলোড নেই। ডাউনলোড করতে আপগ্রেড করুন।"
      : "You've used today's PDF downloads. Upgrade your plan or come back tomorrow. / আজকের পিডিএফ ডাউনলোড শেষ। প্ল্যান আপগ্রেড করুন বা কাল আবার আসুন।",
    { used: String(a.used), limit: String(a.limit) },
  );
}

/** The law as a PDF, whole or a few sections, in the reader's language. */
catalogueRouter.get("/laws/:slug/pdf", siteOnly, pdfLimiter, requireReader, validate("params", slugParam), validate("query", pdfQuery), async (req, res) => {
  const { slug } = parsed<{ slug: string }>(req, "params");
  const q = parsed<z.infer<typeof pdfQuery>>(req, "query");
  const [detail, body] = await Promise.all([getLaw(slug), getActText(slug)]);
  await assertPdfAllowed(req.reader!.id, "law", slug, viewerIp(req)); // after the lookup: a missing slug 404s unmetered
  const { bytes, name } = await lawPdf(detail.law, body, q.lang, q.sections?.size ? q.sections : undefined);
  sendPdf(res, bytes, name);
});

/** A judgment as a PDF. */
catalogueRouter.get("/cases/:slug/pdf", siteOnly, pdfLimiter, requireReader, validate("params", slugParam), validate("query", pdfQuery.pick({ lang: true })), async (req, res) => {
  const { slug } = parsed<{ slug: string }>(req, "params");
  const { lang } = parsed<{ lang: "en" | "bn" }>(req, "query");
  const judgment = await getCase(slug);
  await assertPdfAllowed(req.reader!.id, "judgment", slug, viewerIp(req));
  const { bytes, name } = await judgmentPdf(judgment, lang);
  sendPdf(res, bytes, name);
});

/* ---------------------------------------------------------------- sitemap */

const sitemapRange = z.object({
  from: z.coerce.number().int().min(0),
  to: z.coerce.number().int().min(0),
}).refine((r) => r.to >= r.from && r.to - r.from < 20_000, "At most 20,000 sections at a time.");

/** For the reader site's sitemap: every published law, its Orders and whether it has a full text, every judgment,
 * and how many sections there are. */
catalogueRouter.get("/sitemap", async (_req, res) => {
  res.json(await sitemapIndex());
});

/** Every law and judgment address, and where renamed laws went: the reader site's proxy checks addresses with it. */
catalogueRouter.get("/slugs", async (_req, res) => {
  res.json(await slugIndex());
});

const hubParam = z.object({ n: z.string().regex(/^[0-9]+[a-z]{0,3}$/i, "Not a section number.") });

/** One section number across every law (section 73 of the Contract Act, the CPC, the CrPC…), most-read laws first. */
catalogueRouter.get("/sections/:n", validate("params", hubParam), async (req, res) => {
  const { n } = parsed<z.infer<typeof hubParam>>(req, "params");
  res.json(await sectionHub(n.toUpperCase().replace(/^0+(?=\d)/, "")));
});

/** A range of sections, for one sitemap file. */
catalogueRouter.get("/sitemap/sections", validate("query", sitemapRange), async (req, res) => {
  const { from, to } = parsed<z.infer<typeof sitemapRange>>(req, "query");
  res.json({ sections: await sitemapSections(from, to) });
});

/* ------------------------------------------------------------------- home */

/** Everything the landing page shows: popular laws, the newest judgments, and the sections readers open most. */
catalogueRouter.get("/home", async (_req, res) => {
  const since = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const [laws, cases, month, week] = await Promise.all([
    popularLaws(6),
    latestCases(5),
    db.from("catalogue_reads").select("slug,n").eq("kind", "section").gte("read_at", since(30)).limit(5000),
    db.from("catalogue_reads").select("slug,n").eq("kind", "section").gte("read_at", since(7)).limit(5000),
  ]);
  const tally = (rows: { slug: string; n: string | null }[] | null) => {
    const counts = new Map<string, number>();
    for (const r of rows ?? []) if (r.n) counts.set(`${r.slug}\n${r.n}`, (counts.get(`${r.slug}\n${r.n}`) ?? 0) + 1);
    return counts;
  };
  const monthly = tally(month.data);
  const weekly = tally(week.data);
  // Until readers have opened enough sections, the most-cited ones stand in
  let top = [...monthly.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([key, views]) => {
    const [law, n] = key.split("\n") as [string, string];
    return { law, n, views };
  });
  if (top.length < 5) top = [...top, ...(await mostCitedSections(5)).filter((c) => !top.some((t) => t.law === c.law && t.n === c.n))].slice(0, 5);
  const lawSlugs = [...new Set(top.map((t) => t.law))];
  const [lawRows, sectionRows] = await Promise.all([
    lawSlugs.length ? db.from("laws").select("slug,title,title_bn,unit").in("slug", lawSlugs) : { data: [] },
    lawSlugs.length ? db.from("law_sections").select("law_slug,n,title,title_tr").in("law_slug", lawSlugs).in("n", top.map((t) => t.n)) : { data: [] },
  ]);
  const lawBy = new Map((lawRows.data ?? []).map((l) => [l.slug, l]));
  const sections = top.flatMap((t) => {
    const law = lawBy.get(t.law);
    const s = (sectionRows.data ?? []).find((x) => x.law_slug === t.law && x.n === t.n);
    if (!law || !s) return [];
    const unit = law.unit as "sections" | "articles";
    return [{
      href: `/bd/laws/${t.law}/section-${t.n}`,
      law: t.law,
      n: t.n,
      label: sectionLabel(t.n, unit),
      title: text(s.title, s.title_tr),
      lawTitle: text(law.title, law.title_bn),
      views: { month: monthly.get(`${t.law}\n${t.n}`) ?? t.views, week: weekly.get(`${t.law}\n${t.n}`) ?? 0 },
    }];
  });
  res.json({ laws, cases, sections });
});

/* ------------------------------------------------------------------ reads */

const reads = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false });

// One read per viewer and page every half hour, so reloads don't move "most viewed" or the week's figures.
// Kept in this process's memory: a restart or a second instance may count one extra read, which is harmless.
const READ_WINDOW_MS = 30 * 60 * 1000;
const recentReads = new Map<string, number>();

/** Whether this viewer already read this page in the window; records it when not. */
export function seenRecently(key: string, now = Date.now()) {
  const last = recentReads.get(key);
  if (last !== undefined && now - last < READ_WINDOW_MS) return true;
  recentReads.set(key, now);
  // Forget old entries now and then so the map stays small
  if (recentReads.size > 50_000) for (const [k, t] of recentReads) if (now - t >= READ_WINDOW_MS) recentReads.delete(k);
  return false;
}

/** A reader opened a law, section, Order or judgment. Counts towards "most viewed"; who read it is kept only when
 * the request carries a token. Repeats within half an hour from the same reader (or address) aren't counted. */
catalogueRouter.post("/reads", reads, validate("body", readSchema), async (req, res) => {
  const b = req.body as z.infer<typeof readSchema>;
  const token = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : null;
  const user = token ? ((await verifyAccessToken(token).catch(() => null))?.id ?? null) : null;
  const viewer = user ?? `ip:${req.ip ?? "unknown"}`;
  if (seenRecently(`${viewer}|${b.kind}|${b.slug}|${b.n ?? ""}`)) {
    res.status(202).json({ ok: true, counted: false });
    return;
  }
  await db.from("catalogue_reads").insert({ kind: b.kind, slug: b.slug, n: b.n ?? null, user_id: user });
  res.status(202).json({ ok: true, counted: true });
});

/* ----------------------------------------------------------------- access */

// Reading checks come from the site's server, a few per page view; this stops one address hammering it
const accessLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  // The site's server calls for every visitor, so count the visitor's address it passes on
  keyGenerator: (req) => ipKeyGenerator(viewerIp(req) ?? "0.0.0.0"),
  message: { error: { code: "too_many_requests", message: "Too many pages too quickly. Slow down a little." } },
});

/** May this viewer read this section, Order, judgment or whole act? Counts it towards their allowance when so. The
 * site's server asks before it sends the text, with the viewer's device id and address. */
catalogueRouter.post("/access", siteOnly, accessLimiter, validate("body", accessSchema), async (req, res) => {
  const b = req.body as z.infer<typeof accessSchema>;
  const token = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : null;
  const user = token ? ((await verifyAccessToken(token).catch(() => null))?.id ?? null) : null;
  const device = typeof req.headers["x-viewer-device"] === "string" && /^[a-z0-9-]{16,64}$/i.test(req.headers["x-viewer-device"]) ? req.headers["x-viewer-device"] : null;
  res.json(await checkAccess({ ...b, user, device, ip: viewerIp(req) }));
});
