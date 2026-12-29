import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { takeModelCall } from "../../lib/ai/allowance.js";
import { HttpError, notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { viewerIp } from "../../lib/viewer-ip.js";
import { siteOnly } from "../../middleware/site-only.js";
import { parsed, validate } from "../../middleware/validate.js";
import { sendFile, type FileFormat } from "../assistant/files.js";
import { draftDetail, draftFile, listDrafts, readStory } from "./service.js";
import { draftOf } from "./templates.js";

// Documents to fill in (notices, agreements, GDs, applications), open to everyone through the reader site. Nothing typed
// into one is stored: the values come with the request for the file and go with it.
export const draftsRouter = Router();
draftsRouter.use(siteOnly);

const idParam = z.object({ id: z.string().max(60) });
const template = (id: string) => {
  const d = draftOf(id);
  if (!d) throw notFound("That document");
  return d;
};
/** The visitor behind the site's server, which is what all these requests come from. */
const perVisitor = (limit: number) =>
  rateLimit({ windowMs: 60 * 60 * 1000, limit, standardHeaders: "draft-8", legacyHeaders: false, keyGenerator: (req) => viewerIp(req) ?? "unknown", validate: false, message: { error: { code: "too_many_requests", message: "Too many documents from here. Try again in an hour." } } });

draftsRouter.get("/", (_req, res) => {
  res.json({ drafts: listDrafts() });
});

draftsRouter.get("/:id", validate("params", idParam), async (req, res) => {
  res.json({ draft: await draftDetail(template(parsed<{ id: string }>(req, "params").id)) });
});

const fileBody = z.object({ format: z.enum(["docx", "pdf"]), values: z.record(z.string().max(40), z.string().max(3_000)) });
draftsRouter.post("/:id/file", perVisitor(40), validate("params", idParam), validate("body", fileBody), async (req, res) => {
  const { format, values } = req.body as { format: FileFormat; values: Record<string, string> };
  sendFile(res, await draftFile(template(parsed<{ id: string }>(req, "params").id), values, format), format);
});

draftsRouter.post("/:id/fill", validate("params", idParam), validate("body", z.object({ story: z.string().trim().min(10).max(4_000) })), async (req, res) => {
  const d = template(parsed<{ id: string }>(req, "params").id);
  if (!takeModelCall(viewerIp(req) ?? "unknown")) throw new HttpError("too_many_requests", "Too many requests from here. Try again in a few minutes.");
  const values = await readStory(d, (req.body as { story: string }).story).catch((err: Error) => {
    logger.warn({ err: err.message }, "draft story not read");
    return null;
  });
  if (!values) throw new HttpError("unavailable", "This can't be read right now. Fill in the form yourself.");
  res.json({ values });
});
