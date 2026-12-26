import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { db } from "../src/lib/supabase.js";
import { guideCategories, SLUG } from "../src/modules/guides/shared.js";

// Loads content/guides/<slug>/{meta.json,en.md,bn.md} into the guides table as drafts; publishing is done by a person in
// the admin panel. A guide already in the table is left alone, so edits made there are never overwritten.
//
//   npx tsx --env-file=.env scripts/import-guides.ts [--dry-run]

const dir = new URL("../content/guides/", import.meta.url);
const text = (max: number) => z.object({ en: z.string().trim().min(3).max(max), bn: z.string().trim().min(3).max(max) });
const metaSchema = z.object({ slug: z.string().regex(SLUG), order: z.number().int(), category: z.enum(guideCategories), checkedOn: z.iso.date(), title: text(240), summary: text(600) });

const root = decodeURIComponent(dir.pathname);
const rows = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => {
    const read = (file: string) => readFileSync(join(root, d.name, file), "utf8").trim();
    const meta = metaSchema.parse(JSON.parse(read("meta.json")));
    if (meta.slug !== d.name) throw new Error(`${d.name}: meta.json says "${meta.slug}"`);
    const [body, body_bn] = [read("en.md"), read("bn.md")];
    if (!body || !body_bn) throw new Error(`${d.name}: a language is empty`);
    return {
      slug: meta.slug,
      title: meta.title.en,
      title_bn: meta.title.bn,
      summary: meta.summary.en,
      summary_bn: meta.summary.bn,
      body,
      body_bn,
      category: meta.category,
      checked_on: meta.checkedOn,
      sort_order: meta.order,
      status: "draft" as const,
    };
  })
  .sort((a, b) => a.sort_order - b.sort_order);

const { data, error } = await db.from("guides").select("slug");
if (error) throw new Error(error.message);
const there = new Set(data.map((g) => g.slug));
const fresh = rows.filter((r) => !there.has(r.slug));
if (!process.argv.includes("--dry-run") && fresh.length) {
  const { error: failed } = await db.from("guides").insert(fresh);
  if (failed) throw new Error(failed.message);
}
console.log(`${rows.length} guides read, ${fresh.length} ${process.argv.includes("--dry-run") ? "would be added" : "added"} as drafts, ${rows.length - fresh.length} already there`);
