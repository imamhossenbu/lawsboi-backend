import { Router } from "express";
import { z } from "zod";
import { parsed, validate } from "../../middleware/validate.js";
import { siteOnly } from "../../middleware/site-only.js";
import { viewerIp } from "../../lib/viewer-ip.js";
import { globalSearch } from "./service.js";
import { understand } from "./understand.js";

// GET /search?q=&limit= — the reader site's top-bar search across laws, provisions, judgments and help articles.
export const searchRouter = Router();

const query = z.object({ q: z.string().max(200).default(""), limit: z.coerce.number().int().min(1).max(10).default(5) });

searchRouter.get("/", siteOnly, validate("query", query), async (req, res) => {
  const { q, limit } = parsed<z.infer<typeof query>>(req, "query");
  res.set("cache-control", "public, max-age=60");
  res.json(await globalSearch(q, limit));
});

// GET /search/meaning?q= — a problem in the reader's own words (Bangla, Banglish, English): what it is called in law, its
// provisions and its judgments. `understood` is null when the query isn't one.
const meaningQuery = z.object({ q: z.string().max(200).default("") });

searchRouter.get("/meaning", siteOnly, validate("query", meaningQuery), async (req, res) => {
  const { q } = parsed<z.infer<typeof meaningQuery>>(req, "query");
  res.set("cache-control", "private, max-age=300");
  res.json(await understand(q, viewerIp(req) ?? "unknown"));
});
