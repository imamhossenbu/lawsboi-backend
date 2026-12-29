import { readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { db } from "../src/lib/supabase.js";
import type { TablesInsert } from "../src/types/database.js";

// Loads the judgments read from the Supreme Court's own site (scripts/sources/parse_sc_site.py for the
// Appellate Division, parse_sc_hcd.py for the High Court Division) as drafts: nothing here is ever published by a script, the team checks each one in the admin panel. A judgment already in the database is left
// alone, so a second run adds only what is missing and never undoes the team's edits.
//
//   tsx --env-file=.env scripts/import-sc-site.ts            what would be added (reads only)
//   tsx --env-file=.env scripts/import-sc-site.ts --write    add the judgments
//   … --hcd                                                  the High Court Division's instead of the Appellate Division's
//   … --links [--write]                                      the provisions they cite, for judgments that have none yet
//
// Run --links only once the deployed API counts citations of published judgments alone.

const CASES = path.join(path.resolve(process.env.CATALOGUE_DIR ?? new URL("../data/catalogue", import.meta.url).pathname), "cases");
const WRITE = process.argv.includes("--write");
const HCD = process.argv.includes("--hcd");
const SET = HCD ? "sc-hcd" : "sc-site";
const SOURCE_NAME = "supremecourt.gov.bd";

interface SiteCase {
  slug: string; title: string; citation: string; caseNo: string; origin: string; court: "AD" | "HCD"; date: string | null; dateKnown: boolean;
  hearing?: string; judges: string[]; author?: string; type: string; keywords: string[]; parties: { appellant: string; respondent: string }; petition: boolean;
  advocates: { side: string; names: string }[]; laws: { law: string; kind?: string; n?: string; rule?: number }[]; citationsReferred: string[]; excerpt: string;
  source: { volume: string; page: number; url: string }; language?: "en" | "bn";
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

const index = json<SiteCase[]>(path.join(CASES, `${SET}-index.json`));
const bySlug = new Map(index.map((c) => [c.slug, c]));
if (bySlug.size !== index.length) throw new Error(`${SET}-index.json holds a slug twice`);
// What the parser found odd, under the names the admin panel shows (judgments.review_notes)
const NOTES: Record<string, string> = {
  sensitive: "sensitive", brokenBangla: "broken_text", muchCut: "broken_text", datesDiffer: "dates_differ", hearingDateOnly: "date_from_hearing", noAuthor: "no_author",
  caseNoDiffers: "case_no_differs", partiesUnsure: "parties_unsure", noDate: "no_date", noBench: "no_bench",
};
const look = new Map(json<{ look: { slug: string; notes: string[] }[] }>(path.join(CASES, `${SET}-report.json`)).look.map((x) => [x.slug, [...new Set(x.notes.flatMap((n) => NOTES[n] ?? []))]]));
// The High Court Division's texts are thousands: one compressed file, { slug: paragraphs }
const packed = HCD ? (JSON.parse(gunzipSync(readFileSync(path.join(CASES, "sc-hcd-texts.json.gz"))).toString("utf8").replace(/\\u0000/g, "")) as Record<string, string[]>) : null;
const textOf = (slug: string): string[] => packed?.[slug] ?? (packed ? [] : json<string[]>(path.join(CASES, "judgments", `${slug}.json`)));

const present = await inBatches([...bySlug.keys()], 100, async (slugs) => must(await db.from("judgments").select("slug,published,source").in("slug", slugs)));

if (process.argv.includes("--links")) {
  const ours = present.filter((j) => (j.source as { volume?: string } | null)?.volume === SOURCE_NAME).map((j) => j.slug);
  // One request per judgment batch, small enough that its links stay under PostgREST's 1,000 rows
  const linked = new Set((await inBatches(ours, 10, async (slugs) => must(await db.from("judgment_laws").select("judgment_slug").in("judgment_slug", slugs)))).map((l) => l.judgment_slug));
  const cited = [...new Set(index.flatMap((c) => c.laws.map((l) => l.law)))];
  const known = new Set((await inBatches(cited, 100, async (slugs) => must(await db.from("laws").select("slug").in("slug", slugs)))).map((l) => l.slug));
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
    const paragraphs = textOf(c.slug);
    if (!paragraphs.length) throw new Error(`${c.slug} has no text`);
    return {
      slug: c.slug, title: c.title, citation: c.citation, case_no: c.caseNo, origin: c.origin || null, court: c.court, decided_on: c.date, date_known: c.dateKnown,
      hearing: c.hearing ?? null, judges: c.judges, author: c.author ?? null, type: c.type, keywords: c.keywords, parties: c.parties as never, petition: c.petition,
      advocates: c.advocates as never, excerpt: c.excerpt, paragraphs: paragraphs as never, paragraph_count: paragraphs.length, citations_referred: c.citationsReferred,
      related_slugs: [], source: c.source as never, language: c.language ?? "en", review_notes: look.get(c.slug) ?? [], published: false,
    };
  });
  console.log(`${index.length} judgments, ${have.size} already in the database, ${rows.length} to add as drafts`);
  // Whole judgment texts: at most 20 and about 600 KB a statement, inside the gateway's limit on a request and well
  // inside the database's timeout. Insert, not upsert.
  const batches: TablesInsert<"judgments">[][] = [];
  let bytes = Infinity;
  for (const row of rows) {
    const size = Buffer.byteLength(JSON.stringify(row));
    if (bytes + size > 600_000 || batches.at(-1)!.length >= 20) {
      batches.push([]);
      bytes = 0;
    }
    batches.at(-1)!.push(row);
    bytes += size;
  }
  if (WRITE) {
    let added = 0;
    for (const batch of batches) added += must(await db.from("judgments").insert(batch).select("slug")).length;
    console.log("added", added);
  }
}
if (!WRITE) console.log("Nothing written: add --write.");
