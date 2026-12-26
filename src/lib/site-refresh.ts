import { env } from "../config/env.js";
import { logger } from "./logger.js";

// The reader site caches what everyone sees (laws, judgments, news, pages, plans…) for minutes or hours. After a team
// save, this tells it which cached things changed (its cache tags, lawsboi/src/lib/**) so the next visit shows the
// change. Called from logAudit, which every admin write goes through.

/** The site's cache tags a team action touched; none for actions the site doesn't show (tickets, roles…). */
export function tagsFor(action: string, target: { type: string; id: string }): string[] {
  const [kind] = action.split(".");
  if (target.type === "law") return ["catalogue", `law:${target.id}`];
  if (target.type === "case") return ["catalogue", `case:${target.id}`];
  switch (kind) {
    case "law":
      return ["catalogue"];
    case "case":
      return ["catalogue"];
    case "intl":
      return ["international", `international:${target.id}`, "sitemap"];
    case "news":
      return ["news", "sitemap"];
    case "guide":
      return ["guides", "sitemap"];
    case "ad":
      return ["ads"];
    case "article":
      return ["content-articles"];
    case "faq":
      return ["content-faqs"];
    case "page":
      return ["content-pages"];
    case "flag":
      return ["content-flags"];
    case "plan":
      return ["billing-plans"];
    case "settings":
      return action === "settings.ads" ? ["ads"] : action === "settings.contact" ? ["content-contact"] : action === "settings.accounts" ? ["billing-accounts"] : [];
    default:
      return [];
  }
}

/** Tells the reader site to drop these tags. Never throws, gives up after a few seconds: the save already happened,
 * and at worst the page refreshes when its cache runs out. Nothing is sent under test. */
export async function refreshSite(tags: string[]) {
  const secret = env.REVALIDATE_SECRET;
  if (!tags.length || !secret || env.NODE_ENV === "test" || process.env.VITEST) return;
  try {
    const res = await fetch(`${env.READER_URL.replace(/\/+$/, "")}/api/revalidate`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${secret}` },
      body: JSON.stringify({ tags: [...new Set(tags)] }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) logger.warn({ status: res.status, tags }, "site refresh refused");
  } catch (err) {
    logger.warn({ err, tags }, "site refresh failed");
  }
}
