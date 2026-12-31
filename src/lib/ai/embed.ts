import { env } from "../../config/env.js";
import { logger } from "../logger.js";
import { AiError } from "./gemini.js";

// Text embeddings for the library's semantic search: Gemini's embedding model, asked for short vectors (256 numbers
// each, the model's Matryoshka training keeps them meaningful at that size) so tens of thousands of chunks fit the
// database. Documents and queries are embedded with their own task types, as the model expects.

const BASE = "https://generativelanguage.googleapis.com/v1beta";
export const EMBED_MODEL = "gemini-embedding-001";
export const EMBED_DIMS = 256;
/** The model's batch endpoint takes this many texts at once. */
const BATCH = 100;

/** Google refused because this minute's share (texts or tokens) is used up: a minute later it works again, unlike the
 * day's quota. */
export class MinuteLimit extends AiError {}

/** Which limit a 429 names: its violations carry ids like "EmbedContentTokensPerMinutePerProjectPerModel-FreeTier". */
export const isMinuteLimit = (error: unknown) => {
  const text = JSON.stringify(error ?? "");
  return /PerMinute|per minute/i.test(text) && !/PerDay|per day/i.test(text);
};

/** Roughly how many tokens a text is, on the high side: about four English letters each, Bangla about one a letter. */
export function tokensOf(text: string) {
  const ascii = text.replace(/[^\x00-\x7f]/g, "").length;
  return Math.ceil(ascii / 3.5 + (text.length - ascii));
}

export type EmbedTask = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

function normalise(v: number[]) {
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}

/** One batch. `patient` (the daily index build) waits and retries on server trouble; a reader's question (not patient)
 * gives up at once, so a used-up quota costs it nothing and the keyword search answers instead. */
async function batchEmbed(texts: string[], task: EmbedTask, attempt = 0, patient = true): Promise<number[][]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), patient ? 60_000 : 6_000);
  try {
    const res = await fetch(`${BASE}/models/${EMBED_MODEL}:batchEmbedContents`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY! },
      body: JSON.stringify({
        requests: texts.map((text) => ({ model: `models/${EMBED_MODEL}`, content: { parts: [{ text }] }, taskType: task, outputDimensionality: EMBED_DIMS })),
      }),
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => ({}))) as { embeddings?: { values: number[] }[]; error?: { message?: string } };
    if (!res.ok) {
      // Server trouble passes; wait and try again a few times. A limit is the caller's to wait out (a minute or a day)
      if (patient && res.status >= 500 && attempt < 3) {
        await new Promise((r) => setTimeout(r, 2_000 * 2 ** attempt));
        return batchEmbed(texts, task, attempt + 1, patient);
      }
      if (res.status === 429 && isMinuteLimit(json.error)) throw new MinuteLimit("unavailable", "embedding: this minute's limit is used up");
      throw new AiError("unavailable", `embedding: ${json.error?.message ?? `HTTP ${res.status}`}`);
    }
    const out = json.embeddings ?? [];
    if (out.length !== texts.length) throw new AiError("invalid", "embedding: the model returned the wrong number of vectors");
    // Vectors shorter than the model's full size aren't unit length until normalised
    return out.map((e) => normalise(e.values));
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (patient && (err as Error).name === "AbortError" && attempt < 3) return batchEmbed(texts, task, attempt + 1, patient);
    throw new AiError("unavailable", `embedding: ${(err as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}

/** One vector per text, in order. Long texts are cut at about 8,000 characters (the chunker keeps them shorter). */
export async function embedTexts(texts: string[], task: EmbedTask = "RETRIEVAL_DOCUMENT", patient = true): Promise<number[][]> {
  if (!env.GEMINI_API_KEY) throw new AiError("not_configured", "No AI model is connected (GEMINI_API_KEY).");
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const slice = texts.slice(i, i + BATCH).map((t) => t.slice(0, 8_000) || " ");
    out.push(...(await batchEmbed(slice, task, 0, patient)));
  }
  return out;
}

/** The reader's search queries as vectors; [] when the model can't be reached (the keyword search still runs). */
export async function embedQueries(queries: string[]): Promise<number[][]> {
  try {
    return await embedTexts(queries, "RETRIEVAL_QUERY", false);
  } catch (err) {
    logger.warn({ err: (err as Error).message }, "query embedding failed");
    return [];
  }
}

/** A vector as Postgres reads it: "[0.1,0.2,…]". */
export const vectorLiteral = (v: number[]) => `[${v.map((x) => x.toFixed(6)).join(",")}]`;
