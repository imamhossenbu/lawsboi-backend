import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { requireReader } from "../../middleware/auth.js";
import { parsed, validate } from "../../middleware/validate.js";
import { notFound, unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { fetchAll } from "../catalogue/shared.js";
import { emptyRetrieved, firstNameOf, HISTORY_TURNS, isAboutLawsboi, languageOf, isSmallTalk, readImages, styleOf, withImageTerms, retrieveForAnswer, retrieveForFollowUp, withWriting, writeAnswer, type Turn } from "./answer.js";
import { logger } from "../../lib/logger.js";
import type { Lang } from "./service.js";
import { entitlementsOf } from "../../lib/entitlements.js";
import { assertAllowance, onPool, pinnedSource, usage, withPinned, type AskContext } from "./service.js";
import { viewerIp } from "../../lib/viewer-ip.js";
import { answerDocx, answerPdf, documentFromAnswer, fileOfWhat, fileReady, fileRequest, type FileFormat } from "./files.js";

// Readers: ask the assistant (counted against the plan's monthly allowance), see the month's usage and their history.
// Visitors get a few rate-limited, unlogged previews (the assistant page and the floating panel).
// An answer is the matching sources plus a text written from them (answer.ts); a failed write still returns 201
// with the sources, text: null and a reason, and still counts as a question.

export const assistantRouter = Router();

const askSchema = z.object({
  question: z.string().trim().min(2, "Ask a question.").max(500),
  scope: z.enum(["all", "laws", "cases"]).default("all"),
  lang: z.enum(["en", "bn"]).default("en"),
  // A follow-up in an existing chat; without it the question starts a new one
  conversationId: z.uuid().optional(),
  // Answer in the background and let the reader poll (see GET /ask/:id)
  async: z.boolean().optional(),
  // The law, section or judgment the reader asked from ("Ask AI" on its page): it leads the sources
  context: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("law"), slug: z.string().regex(/^[a-z0-9-]{1,120}$/), n: z.string().regex(/^[0-9]+[a-z]?(?:-\d+)?$/i).optional() }),
      z.object({ kind: z.literal("case"), slug: z.string().regex(/^[a-z0-9-]{1,120}$/) }),
    ])
    .optional(),
  // Photos or screenshots the reader attached (signed-in readers): base64 JPEG/PNG/WebP, made small by the site
  images: z
    .array(z.object({ mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().max(1_400_000).regex(/^[A-Za-z0-9+/=]+$/) }))
    .max(3)
    .optional(),
});

/** The page asked from, as a pinned source and the line the model is told about it. */
async function pinnedFor(context: AskContext | undefined) {
  if (!context) return null;
  const p = await pinnedSource(context).catch(() => null);
  return p && { ...p, note: `${p.hit.label.en}, ${p.hit.context.en}` };
}

// The chat's recent turns go to the model (answer.ts trims them to a character budget)
const EARLIER_TURNS = HISTORY_TURNS;

const previews = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false });

// Lexi answers signed-in readers only: the preview is closed to visitors too
assistantRouter.post("/preview", requireReader, previews, validate("body", askSchema), async (req, res) => {
  const b = req.body as z.infer<typeof askSchema>;
  const pinned = await pinnedFor(b.context);
  // "hi", "thanks": a friendly line, no search
  const found = isSmallTalk(b.question) || isAboutLawsboi(b.question) ? emptyRetrieved(b.question, b.scope) : withPinned(await retrieveForAnswer(b.question, b.scope, b.lang, {}), pinned);
  // The length follows the question (a greeting gets a line, a real situation gets its next steps), as for readers
  const written = await writeAnswer(b.question, b.lang, found, { caller: {}, ...(pinned && { pinned: pinned.note }) });
  res.json({ answer: withWriting(found.answer, written) });
});

/** The chat's last few questions and answers, oldest first; 404 when it isn't the reader's. */
async function earlierTurns(userId: string, conversationId: string): Promise<Turn[]> {
  const { data } = await db
    .from("assistant_questions")
    .select("id,question,answer,lang")
    .eq("user_id", userId)
    .eq("conversation_id", conversationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(EARLIER_TURNS);
  if (!data?.length) throw notFound("That conversation");
  return data.reverse().map((r) => ({ id: r.id, question: r.question, answer: (r.answer as { text?: string | null } | null)?.text ?? null, lang: r.lang }));
}

/** The answer's stored shape: the sources, the text and its citations, where it came from, and (while being
 * written) its status: "searching", "writing", then "done" or "failed". Older rows have no status: they are done. */
type Stored = Record<string, unknown> & {
  status?: "searching" | "writing" | "done" | "failed";
  /** The reader asked for this answer as a file: the format offered first (both can be downloaded). */
  file?: { format: FileFormat };
  /** What the file holds when it isn't the text itself (a file of the last answer: the document made from it). */
  document?: string;
  /** "file": the reader only asked for the last answer as a file (not counted against the day's questions). */
  kind?: "file";
};

/** The last answer in the chat that has text: what "word file a dao" means. */
const lastAnswered = (earlier: Turn[]) => [...earlier].reverse().find((t) => t.answer);

/** "word file a dao" after an answer: the document made from that answer, no search and no new answer. */
async function answerWithFile(me: { id: string }, b: z.infer<typeof askSchema>, earlier: Turn[], format: FileFormat) {
  const last = lastAnswered(earlier);
  const lang = (last?.lang as Lang | undefined) ?? languageOf(b.question, b.lang, earlier);
  const empty = { laws: [], cases: [], intl: [], citations: [], basis: null, reason: null };
  if (!last?.answer) {
    const text = fileOfWhat(format, lang);
    return { result: { query: b.question, scope: b.scope, lang, model: null, ...empty, text }, stored: { ...empty, text, model: null, status: "done" } as Stored, lang };
  }
  const document = await documentFromAnswer(last.question, last.answer, format, lang, { userId: me.id });
  const text = fileReady(format, lang);
  const stored: Stored = { ...empty, text, model: null, kind: "file", file: { format }, document, status: "done" };
  return { result: { query: b.question, scope: b.scope, lang, model: null, ...empty, text, file: { format } }, stored, lang };
}

/** Everything one question needs: the search, the writing, and the stored answer. `progress` is told the stage
 * as it changes (the asynchronous route writes it to the row). */
async function answerQuestion(me: { id: string; name: string; name_bn: string | null }, b: z.infer<typeof askSchema>, earlier: Turn[], plan: Awaited<ReturnType<typeof entitlementsOf>> | null, progress?: (stage: Stored) => Promise<void>) {
  // Lexi talks to the reader by first name; the plan only sets the register
  const persona = { name: firstNameOf(languageOf(b.question, b.lang, earlier) === "bn" && me.name_bn ? me.name_bn : me.name), style: styleOf(plan) };
  // A follow-up ("and in a dwelling house?") is searched in the light of the chat's last few questions
  const last = earlier.at(-1);
  const caller = { userId: me.id };
  const images = (b.images ?? []).map((i) => ({ type: "image" as const, data: i.data, mimeType: i.mimeType }));
  // An image's legal points join the question's words in the search
  const [pinned, seen] = await Promise.all([pinnedFor(b.context), readImages(images, b.question, caller)]);
  // "hi", "thanks" (with no image): a friendly line, no search
  const chatty = (isSmallTalk(b.question) || isAboutLawsboi(b.question)) && !images.length;
  const asked = chatty
    ? emptyRetrieved(b.question, b.scope)
    : last
      ? await retrieveForFollowUp(b.question, earlier.slice(-3).map((t) => t.question), b.scope, b.lang, caller, earlier)
      : await retrieveForAnswer(b.question, b.scope, b.lang, caller, earlier);
  const found = chatty ? asked : withPinned(await withImageTerms(asked, seen?.terms, b.scope), pinned);
  await progress?.({ status: "writing", laws: found.answer.laws, cases: found.answer.cases, intl: found.answer.intl });
  // "a plaint for … as a Word file": the answer is the document itself, offered as that file
  const wanted = fileRequest(b.question);
  const written = await writeAnswer(b.question, b.lang, found, { caller, earlier, persona, ...(images.length && { images }), ...(pinned && { pinned: pinned.note }), ...(wanted && { document: wanted.format }) });
  const result = withWriting(found.answer, written);
  const attachments = images.length ? { attachments: { images: images.length, gist: seen?.gist ?? null } } : {};
  const stored: Stored = {
    laws: result.laws,
    cases: result.cases,
    intl: result.intl,
    ...(result.web?.length && { web: result.web }),
    text: result.text,
    citations: result.citations,
    model: result.model,
    basis: result.basis,
    reason: result.reason ?? null,
    // The images themselves aren't kept: the chat shows how many there were and what they showed
    ...attachments,
    ...(b.context && { context: b.context }),
    ...(wanted && result.text && { file: { format: wanted.format } }),
    status: result.text ? "done" : "failed",
  };
  return { result: { ...result, ...attachments, ...(stored.file && { file: stored.file }) }, stored, lang: written.lang };
}

assistantRouter.post("/ask", requireReader, validate("body", askSchema), async (req, res) => {
  const me = req.reader!;
  const b = req.body as z.infer<typeof askSchema>;
  const earlier = b.conversationId ? await earlierTurns(me.id, b.conversationId) : [];
  const ip = viewerIp(req);
  const [before, plan] = await Promise.all([usage(me.id, ip), entitlementsOf(me.id, ip).catch(() => null)]);
  // "word file a dao" after an answer: a file of that answer, not a new question (it isn't counted)
  const wanted = fileRequest(b.question);
  const fileOnly = wanted?.only && !b.images?.length && lastAnswered(earlier) ? wanted.format : null;
  // A campus pool with questions left pays first; otherwise the reader's own daily allowance, as off campus
  const pooled = !fileOnly && onPool(before);
  if (!fileOnly && !pooled) assertAllowance(before);
  const usageAfter = fileOnly ? before : pooled ? { ...before, pool: { ...before.pool, used: before.pool.used + 1 } } : { ...before, used: before.used + 1 };
  const run = (progress?: (stage: Stored) => Promise<void>) => (fileOnly ? answerWithFile(me, b, earlier, fileOnly) : answerQuestion(me, b, earlier, plan, progress));
  const base = { user_id: me.id, org_id: pooled ? before.pool.orgId : null, ...(b.conversationId && { conversation_id: b.conversationId }), question: b.question, scope: b.scope };

  if (b.async) {
    // The row is written at once and answered in the background; the reader polls GET /assistant/ask/:id. A
    // front end behind a short request limit (a serverless function) can't wait the half minute an answer takes.
    const row = unwrap(
      await db
        .from("assistant_questions")
        .insert({ ...base, lang: languageOf(b.question, b.lang, earlier), answer: { status: "searching", ...(fileOnly && { kind: "file" }) } as never })
        .select("id,created_at,conversation_id")
        .single(),
    );
    const save = async (stage: Stored, lang?: Lang) => {
      const { error } = await db.from("assistant_questions").update({ answer: stage as never, ...(lang && { lang }) }).eq("id", row.id);
      if (error) logger.warn({ error: error.message, id: row.id }, "assistant answer not saved");
    };
    void run((stage) => save(stage))
      .then(({ stored, lang }) => save(stored, lang))
      .catch(async (err: unknown) => {
        logger.error({ err: err instanceof Error ? err.message : String(err), id: row.id }, "assistant answer failed");
        await save({ status: "failed", reason: "unavailable" });
      });
    res.status(202).json({ id: row.id, conversationId: row.conversation_id, at: row.created_at, status: "searching", usage: usageAfter });
    return;
  }

  const { result, stored, lang } = await run();
  const row = unwrap(await db.from("assistant_questions").insert({ ...base, lang, answer: stored as never }).select("id,created_at,conversation_id").single());
  res.status(201).json({ id: row.id, conversationId: row.conversation_id, at: row.created_at, answer: result, usage: usageAfter });
});

/** An answer being written (or written): its status, and the answer once it is done. */
assistantRouter.get("/ask/:id", requireReader, validate("params", z.object({ id: z.uuid() })), async (req, res) => {
  const { id } = parsed<{ id: string }>(req, "params");
  const { data } = await db.from("assistant_questions").select("id,conversation_id,question,lang,scope,answer,created_at").eq("id", id).eq("user_id", req.reader!.id).is("deleted_at", null).maybeSingle();
  if (!data) throw notFound("That question");
  const stored = (data.answer ?? {}) as Stored;
  const status = stored.status ?? (stored.text || stored.laws ? "done" : "failed");
  // A row stuck for long (the process died mid-answer) is reported failed
  const stuck = status !== "done" && status !== "failed" && Date.now() - new Date(data.created_at).getTime() > 3 * 60_000;
  const { status: _s, document: _d, ...answer } = stored;
  res.json({
    id: data.id,
    conversationId: data.conversation_id,
    at: data.created_at,
    status: stuck ? "failed" : status,
    ...(status === "done" || status === "failed" || stuck ? { answer: { query: data.question, scope: data.scope, lang: data.lang, ...answer } } : { sources: { laws: stored.laws ?? [], cases: stored.cases ?? [], intl: stored.intl ?? [] } }),
  });
});

const MIME: Record<FileFormat, string> = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pdf: "application/pdf" };

/** One of the reader's answers as a Word file or a PDF: the document made for it when they asked for a file, else
 * the answer's own text. */
assistantRouter.get(
  "/ask/:id/file",
  requireReader,
  validate("params", z.object({ id: z.uuid() })),
  validate("query", z.object({ format: z.enum(["docx", "pdf"]).default("docx") })),
  async (req, res) => {
    const { id } = parsed<{ id: string }>(req, "params");
    const { format } = parsed<{ format: FileFormat }>(req, "query");
    const { data } = await db.from("assistant_questions").select("question,lang,answer,created_at").eq("id", id).eq("user_id", req.reader!.id).is("deleted_at", null).maybeSingle();
    const stored = (data?.answer ?? {}) as Stored & { text?: string | null };
    const markdown = stored.document ?? stored.text;
    if (!data || !markdown) throw notFound("That answer");
    const made = await (format === "pdf" ? answerPdf : answerDocx)({ question: data.question, markdown, lang: data.lang as Lang, at: data.created_at });
    const base = made.name.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Lawsboi";
    const ascii = base.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, "-").replace(/^-+|-+$/g, "") || "Lawsboi-Lexi";
    res.setHeader("Content-Type", MIME[format]);
    res.setHeader("Content-Length", String(made.bytes.length));
    res.setHeader("Content-Disposition", `attachment; filename="${ascii}.${format}"; filename*=UTF-8''${encodeURIComponent(`${base}.${format}`)}`);
    res.setHeader("Cache-Control", "private, no-store");
    res.end(made.bytes);
  },
);

assistantRouter.get("/usage", requireReader, async (req, res) => {
  res.json({ usage: await usage(req.reader!.id, viewerIp(req)) });
});

const pageQuery = z.object({ page: z.coerce.number().int().min(1).default(1), perPage: z.coerce.number().int().min(1).max(100).default(20) });

const historyQuery = pageQuery.extend({ conversationId: z.uuid().optional(), saved: z.enum(["true", "false"]).optional() });

/** The reader's questions with their answers, newest first; one chat's with `conversationId`. */
assistantRouter.get("/history", requireReader, validate("query", historyQuery), async (req, res) => {
  const { page, perPage, conversationId, saved } = parsed<z.infer<typeof historyQuery>>(req, "query");
  const from = (page - 1) * perPage;
  let query = db
    .from("assistant_questions")
    .select("id,conversation_id,question,lang,scope,answer,saved,created_at", { count: "exact" })
    .eq("user_id", req.reader!.id)
    .is("deleted_at", null);
  if (conversationId) query = query.eq("conversation_id", conversationId);
  if (saved) query = query.eq("saved", saved === "true");
  const { data, count } = await query.order("created_at", { ascending: false }).range(from, from + perPage - 1);
  res.json({
    questions: (data ?? []).map((q) => ({ id: q.id, conversationId: q.conversation_id, question: q.question, lang: q.lang, scope: q.scope, answer: q.answer, saved: q.saved, at: q.created_at })),
    page,
    perPage,
    total: count ?? 0,
  });
});

/** The reader's chats, latest activity first: the first question as its title, how many questions, saved or not. */
assistantRouter.get("/conversations", requireReader, validate("query", pageQuery), async (req, res) => {
  const { page, perPage } = parsed<z.infer<typeof pageQuery>>(req, "query");
  const rows = await fetchAll<{ conversation_id: string; question: string; lang: string; saved: boolean; created_at: string }>((a, z_) =>
    db.from("assistant_questions").select("conversation_id,question,lang,saved,created_at").eq("user_id", req.reader!.id).is("deleted_at", null).order("created_at").range(a, z_) as never,
  );
  const chats = new Map<string, { id: string; title: string; lang: string; count: number; saved: boolean; startedAt: string; lastAt: string }>();
  for (const r of rows) {
    const c = chats.get(r.conversation_id) ?? { id: r.conversation_id, title: r.question, lang: r.lang, count: 0, saved: false, startedAt: r.created_at, lastAt: r.created_at };
    c.count++;
    c.saved ||= r.saved;
    c.lastAt = r.created_at;
    chats.set(r.conversation_id, c);
  }
  const all = [...chats.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const from = (page - 1) * perPage;
  res.json({ conversations: all.slice(from, from + perPage), page, perPage, total: all.length });
});

/** Erases what was asked and answered but keeps the rows: the month's allowance counts every question asked. */
const erase = { question: "", answer: null, saved: false };

assistantRouter.delete("/history/:id", requireReader, validate("params", z.object({ id: z.uuid() })), async (req, res) => {
  const { id } = parsed<{ id: string }>(req, "params");
  const { data } = await db
    .from("assistant_questions")
    .update({ ...erase, deleted_at: new Date().toISOString() })
    .eq("user_id", req.reader!.id)
    .is("deleted_at", null)
    .or(`conversation_id.eq.${id},id.eq.${id}`)
    .select("id");
  if (!data?.length) throw notFound("That conversation");
  res.status(204).end();
});

assistantRouter.delete("/history", requireReader, async (req, res) => {
  await db.from("assistant_questions").update({ ...erase, deleted_at: new Date().toISOString() }).eq("user_id", req.reader!.id).is("deleted_at", null);
  res.status(204).end();
});

/** Saves (or un-saves) a whole chat, for the Library. */
assistantRouter.post("/history/:id/save", requireReader, validate("params", z.object({ id: z.uuid() })), validate("body", z.object({ saved: z.boolean().default(true) })), async (req, res) => {
  const { id } = parsed<{ id: string }>(req, "params");
  const { data } = await db
    .from("assistant_questions")
    .update({ saved: req.body.saved })
    .eq("user_id", req.reader!.id)
    .is("deleted_at", null)
    .or(`conversation_id.eq.${id},id.eq.${id}`)
    .select("id");
  if (!data?.length) throw notFound("That conversation");
  res.json({ conversationId: id, saved: req.body.saved });
});
