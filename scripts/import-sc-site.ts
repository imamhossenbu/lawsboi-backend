import { readFileSync } from "node:fs";
import path from "node:path";
import { db } from "../src/lib/supabase.js";
import type { TablesInsert } from "../src/types/database.js";

// Loads the judgments read from the Supreme Court's own site (scripts/sources/parse_sc_site.py) as drafts: nothing here
// is ever published by a script, the team checks each one in the admin panel. A judgment already in the database is left
// alone, so a second run adds only what is missing and never undoes the team's edits.
//
//   tsx --env-file=.env scripts/import-sc-site.ts            what would be added (reads only)
//   tsx --env-file=.env scripts/import-sc-site.ts --write    add the judgments
//   … --links [--write]                                      the provisions they cite, for judgments that have none yet
//
// Run --links only once the deployed API counts citations of published judgments alone.

const CASES = path.join(path.resolve(process.env.CATALOGUE_DIR ?? new URL("../data/catalogue", import.meta.url).pathname), "cases");
const WRITE = process.argv.includes("--write");
const SOURCE_NAME = "supremecourt.gov.bd";

interface SiteCase {
  slug: string; title: string; citation: string; caseNo: string; origin: string; court: "AD" | "HCD"; date: string | null; dateKnown: boolean;
  hearing?: string; judges: string[]; author?: string; type: string; keywords: string[]; parties: { appellant: string; respondent: string }; petition: boolean;
  advocates: { side: string; names: string }[]; laws: { law: string; kind?: string; n?: string; rule?: number }[]; citationsReferred: string[]; excerpt: string;
  source: { volume: string; page: number; url: string };
}

// Postgres jsonb can't hold U+0000
const json = <T>(file: string): T => JSON.parse(readFileSync(file, "utf8").replace(/\\u0000/g, "")) as T;
const must = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error || r.data === null) throw new Error(`Database: ${r.error?.message ?? "no answer"}`);
  return r.data;
};
async function inBatches<T, R>(items: T[], size: number, run: (batch: T[]) => Promise<R[]>): Promise<R[]> {
  const all: R[] = [];
  for (let i = 0; i < items.length; i += size) all.push(...(await run(items.slice(i, i + size))));
  return all;
}

const index = json<SiteCase[]>(path.join(CASES, "sc-site-index.json"));
const bySlug = new Map(index.map((c) => [c.slug, c]));
if (bySlug.size !== index.length) throw new Error("sc-site-index.json holds a slug twice");
const present = await inBatches([...bySlug.keys()], 100, async (slugs) => must(await db.from("judgments").select("slug,published,source").in("slug", slugs)));

if (process.argv.includes("--links")) {
  const ours = present.filter((j) => (j.source as { volume?: string } | null)?.volume === SOURCE_NAME).map((j) => j.slug);
  // One request per judgment batch, small enough that its links stay under PostgREST's 1,000 rows
  const linked = new Set((await inBatches(ours, 10, async (slugs) => must(await db.from("judgment_laws").select("judgment_slug").in("judgment_slug", slugs)))).map((l) => l.judgment_slug));
  const cited = [...new Set(index.flatMap((c) => c.laws.map((l) => l.law)))];
  const known = new Set(must(await db.from("laws").select("slug").in("slug", cited)).map((l) => l.slug));
  const unknown = cited.filter((l) => !known.has(l));
  const links: TablesInsert<"judgment_laws">[] = ours
    .filter((slug) => !linked.has(slug))
    .flatMap((slug) =>
      bySlug.get(slug)!.laws.flatMap((l, i) =>
        known.has(l.law) ? [{ judgment_slug: slug, law_slug: l.law, kind: l.kind && l.n ? l.kind : "law", n: l.n ?? "", rule: l.rule ?? null, sort_order: i }] : [],
      ),
    );
  console.log(`${ours.length} judgments from the court's site, ${linked.size} already linked; ${links.length} citations to add`, unknown.length ? `(laws not in the catalogue: ${unknown.join(", ")})` : "");
  if (WRITE) console.log("added", (await inBatches(links, 200, async (rows) => must(await db.from("judgment_laws").insert(rows).select("id")))).length);
} else {
  const have = new Set(present.map((j) => j.slug));
  const rows = index.filter((c) => !have.has(c.slug)).map((c): TablesInsert<"judgments"> => {
    const paragraphs = json<string[]>(path.join(CASES, "judgments", `${c.slug}.json`));
    if (!paragraphs.length) throw new Error(`${c.slug} has no text`);
    return {
      slug: c.slug, title: c.title, citation: c.citation, case_no: c.caseNo, origin: c.origin || null, court: c.court, decided_on: c.date, date_known: c.dateKnown,
      hearing: c.hearing ?? null, judges: c.judges, author: c.author ?? null, type: c.type, keywords: c.keywords, parties: c.parties as never, petition: c.petition,
      advocates: c.advocates as never, excerpt: c.excerpt, paragraphs: paragraphs as never, paragraph_count: paragraphs.length, citations_referred: c.citationsReferred,
      related_slugs: [], source: c.source as never, language: "en", published: false,
    };
  });
  console.log(`${index.length} judgments, ${have.size} already in the database, ${rows.length} to add as drafts`);
  // Whole judgment texts: small batches keep each statement well inside the database's timeout. Insert, not upsert.
  if (WRITE) console.log("added", (await inBatches(rows, 20, async (batch) => must(await db.from("judgments").insert(batch).select("slug")))).length);
}
if (!WRITE) console.log("Nothing written: add --write.");
