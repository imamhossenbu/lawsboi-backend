import { env } from "../../config/env.js";
import { logger } from "../logger.js";

// A last-resort web search for Lexi (Tavily): used only when the Lawsboi library holds nothing on a question, or the
// question is about something recent the library can't have yet. Official Bangladeshi and international legal sites
// are searched first; the open web only when they have nothing. Results are short extracts with their address.

export interface WebResult {
  title: string;
  url: string;
  content: string;
}

/** Official and well-known legal sources, searched before the open web. */
const TRUSTED = [
  "bdlaws.minlaw.gov.bd",
  "supremecourt.gov.bd",
  "minlaw.gov.bd",
  "legislativediv.gov.bd",
  "dpp.gov.bd",
  "bangladesh.gov.bd",
  "un.org",
  "treaties.un.org",
  "icj-cij.org",
  "icrc.org",
  "ohchr.org",
  "hudoc.echr.coe.int",
  "curia.europa.eu",
];

export const webConfigured = () => !!env.TAVILY_API_KEY && (env.NODE_ENV !== "test" || process.env.AI_LIVE === "1");

async function search(query: string, domains?: string[]): Promise<WebResult[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${env.TAVILY_API_KEY}` },
      body: JSON.stringify({ query, search_depth: "basic", max_results: 4, include_answer: false, ...(domains && { include_domains: domains }) }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { results?: { title?: string; url?: string; content?: string }[] };
    return (json.results ?? [])
      .filter((r) => r.url && r.content)
      .map((r) => ({ title: (r.title ?? r.url!).slice(0, 200), url: r.url!, content: r.content!.slice(0, 1_500) }));
  } finally {
    clearTimeout(timer);
  }
}

/** Up to three web extracts for a query: trusted legal sites first, the open web when they have nothing. Never throws. */
export async function webSearch(query: string): Promise<WebResult[]> {
  if (!webConfigured()) return [];
  try {
    const trusted = await search(query, TRUSTED);
    return (trusted.length ? trusted : await search(query)).slice(0, 3);
  } catch (err) {
    logger.warn({ err: (err as Error).message }, "web search failed");
    return [];
  }
}
