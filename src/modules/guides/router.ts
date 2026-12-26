import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { parsed, validate } from "../../middleware/validate.js";
import { guideCategories, guideOf } from "./shared.js";

// Public: the published guides in the team's order, one guide with others to read next, and counting a read.

export const guidesRouter = Router();

const listQuery = z.object({
  category: z.enum([...guideCategories, "all"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(24),
});

guidesRouter.get("/", validate("query", listQuery), async (req, res) => {
  const q = parsed<z.infer<typeof listQuery>>(req, "query");
  let query = db.from("guides").select("*", { count: "exact" }).eq("status", "published");
  if (q.category !== "all") query = query.eq("category", q.category);
  const from = (q.page - 1) * q.perPage;
  // A failed read is an error, not an empty list: the site would cache "no guides"
  const { data, count, error } = await query.order("sort_order").order("number").range(from, from + q.perPage - 1);
  res.json({ guides: unwrap({ data, error }).map((g) => guideOf(g)), total: count ?? 0, page: q.page, perPage: q.perPage });
});

const slugParam = z.object({ slug: z.string().min(1).max(120) });

guidesRouter.get("/:slug", validate("params", slugParam), async (req, res) => {
  const { slug } = parsed<{ slug: string }>(req, "params");
  const g = unwrap(await db.from("guides").select("*").eq("slug", slug).eq("status", "published").maybeSingle(), "That guide");
  const { data } = await db.from("guides").select("*").eq("status", "published").neq("id", g.id).order("sort_order").order("number");
  // The same topic first
  const others = data ?? [];
  const more = [...others.filter((o) => o.category === g.category), ...others.filter((o) => o.category !== g.category)].slice(0, 3);
  res.json({ guide: guideOf(g, true), more: more.map((m) => guideOf(m)) });
});

const reads = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });

guidesRouter.post("/:slug/read", reads, validate("params", slugParam), async (req, res) => {
  await db.rpc("guide_read", { p_slug: parsed<{ slug: string }>(req, "params").slug });
  res.status(204).end();
});
