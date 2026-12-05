import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { db } from "../src/lib/supabase.js";
import { LAND_LAW_IDS } from "../src/modules/catalogue/editorial.js";
import type { TablesInsert } from "../src/types/database.js";

// Adds a few laws from bdlaws to the catalogue without re-running the whole import: the laws parse_bdlaws.py wrote
// into one folder (index.json plus <slug>.json each), with their parts and sections. A law already held (same slug
// or bdlaws id) is skipped, so running it twice changes nothing.
//
//   python3 scripts/sources/fetch_bdlaws.py work/ (or save act-details-<id>.html pages by hand)
//   python3 scripts/sources/parse_bdlaws.py work/acts.json work/raw work/out
//   npx tsx --env-file=.env scripts/add-bdlaws-laws.ts work/out [--dry-run]

type Block = { kind: string; mark?: string; text: string; notes?: number[] };
interface Row {
  slug: string; bdlawsId: number; language: "en" | "bn"; title: string; actNo: string; year: number;
  type: "constitution" | "act" | "ordinance" | "po"; status: "in-force" | "repealed"; subject: string; description: string;
  sections: number; unit: "sections" | "articles";
}
interface Act {
  longTitle: string; preamble: string; date: string;
  parts: { id: string; title: string; range: string; banner?: string; sub?: string; sections: { n: string; title: string; body?: Block[]; notes?: string[] }[] }[];
}

const dir = process.argv[2];
const dry = process.argv.includes("--dry-run");
if (!dir) throw new Error("Usage: add-bdlaws-laws.ts <folder written by parse_bdlaws.py> [--dry-run]");
const read = <T>(file: string): T => JSON.parse(readFileSync(path.join(dir, file), "utf8").replace(/\\u0000/g, "")) as T;

const rows = read<Row[]>("index.json");
const held = await db.from("laws").select("slug,bdlaws_id").or(`slug.in.(${rows.map((r) => `"${r.slug}"`).join(",")}),bdlaws_id.in.(${rows.map((r) => r.bdlawsId).join(",")})`);
if (held.error) throw new Error(held.error.message);
const taken = new Set(held.data.flatMap((h) => [h.slug, `#${h.bdlaws_id}`]));

for (const row of rows) {
  if (taken.has(row.slug) || taken.has(`#${row.bdlawsId}`)) {
    console.log(`skip  ${row.bdlawsId} ${row.slug} (already held)`);
    continue;
  }
  const act = read<Act>(`${row.slug}.json`);
  const law: TablesInsert<"laws"> = {
    slug: row.slug, bdlaws_id: row.bdlawsId, title: row.title, title_bn: null, act_no: row.actNo, act_no_bn: null, year: row.year,
    type: row.type, status: row.status === "repealed" ? "repealed" : "in_force", subject: LAND_LAW_IDS.has(row.bdlawsId) ? "land" : row.subject,
    description: row.description, description_bn: null, language: row.language, unit: row.unit, section_count: row.sections,
    long_title: act.longTitle, preamble: act.preamble, enacted_on: act.date, curated: false, views: 0, published: true,
  };
  const parts: TablesInsert<"law_parts">[] = [];
  const sections: TablesInsert<"law_sections">[] = [];
  let order = 0;
  for (const [pi, p] of act.parts.entries()) {
    const id = randomUUID();
    parts.push({ id, law_slug: row.slug, part_id: p.id, title: p.title, range: p.range, banner: p.banner ?? null, sub: p.sub ?? null, sort_order: pi });
    for (const s of p.sections) {
      sections.push({ law_slug: row.slug, part_id: id, n: s.n, title: s.title, body: (s.body ?? []) as never, notes: (s.notes ?? []) as never, sort_order: order++ });
    }
  }
  console.log(`${dry ? "would add" : "add"}  ${row.bdlawsId} ${row.slug} — ${law.status}, ${law.subject}, ${parts.length} parts, ${sections.length} sections`);
  if (dry) continue;
  const steps = [
    () => db.from("laws").insert(law),
    () => db.from("law_parts").insert(parts),
    () => db.from("law_sections").insert(sections),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) {
      // Leave nothing half-added: the law's row takes its parts and sections with it
      await db.from("law_sections").delete().eq("law_slug", row.slug);
      await db.from("law_parts").delete().eq("law_slug", row.slug);
      await db.from("laws").delete().eq("slug", row.slug);
      throw new Error(`${row.slug}: ${error.message}`);
    }
  }
}
