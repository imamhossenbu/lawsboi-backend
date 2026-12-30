import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { forbidden, notFound } from "../../lib/errors.js";
import { hasFeature } from "../../lib/feature-access.js";
import { viewerIp } from "../../lib/viewer-ip.js";
import { requireReader } from "../../middleware/auth.js";
import { siteOnly } from "../../middleware/site-only.js";
import { validate } from "../../middleware/validate.js";
import { sendFile } from "../assistant/files.js";
import { STYLES } from "./format.js";
import { citationFile, citations } from "./service.js";

// Citations of judgments and laws. Reading and copying them is open to everyone; the Word and PDF files are for the
// plans the citationExport switch names (Pro and Team).
export const citationsRouter = Router();
citationsRouter.use(siteOnly);

/** Every request comes from the site's server, so the limit goes by the visitor behind it. */
citationsRouter.use(rateLimit({ windowMs: 60_000, limit: 40, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: (req) => viewerIp(req) ?? "unknown", validate: false }));

export const MAX_ITEMS = 200;
const body = z.object({
  // Pages of the site, as the library keeps them; the same page twice is cited once
  paths: z.array(z.string().max(300)).min(1).max(MAX_ITEMS).transform((p) => [...new Set(p)]),
  lang: z.enum(["en", "bn"]).default("en"),
});
const fileBody = body.extend({ style: z.enum(STYLES), format: z.enum(["docx", "pdf"]) });

citationsRouter.post("/", validate("body", body), async (req, res) => {
  const b = req.body as z.infer<typeof body>;
  res.json(await citations(b.paths, b.lang));
});

citationsRouter.post("/file", requireReader, validate("body", fileBody), async (req, res) => {
  const b = req.body as z.infer<typeof fileBody>;
  if (!(await hasFeature(req.reader!.id, viewerIp(req), "citationExport"))) throw forbidden("Citation files come with the Pro and Team plans. / উদ্ধৃতির ফাইল প্রো ও টিম প্ল্যানে পাওয়া যায়।", { plan: "upgrade" });
  const file = await citationFile(b.paths, b.style, b.lang, b.format);
  if (!file) throw notFound("Anything to cite");
  sendFile(res, file, b.format);
});
