import { readFileSync } from "node:fs";
import { db } from "../src/lib/supabase.js";

// Fills the instruments the automated fetch couldn't: full texts taken by hand from openly readable copies (each row's
// note says which), and for the ILO conventions whose text sites turn automated downloads away, their NORMLEX page as
// the link readers follow. Safe to run again; run it after the other international imports.
//   npx tsx --env-file=.env scripts/import-international-manual-2026-11.ts

type Manual = {
  texts: Record<string, { body: string; url: string; sourceUrl: string; note: string }>;
  links: Record<string, string>;
};
const data = JSON.parse(readFileSync(new URL("../data/international/manual-texts-2026-11.json", import.meta.url), "utf8")) as Manual;

for (const [id, t] of Object.entries(data.texts)) {
  const { error, data: row } = await db.from("intl_instruments").update({ body: t.body, url: t.url, source_url: t.sourceUrl, notes: t.note, link_status: "verified" }).eq("public_id", id).select("public_id").maybeSingle();
  if (error) throw error;
  console.log(row ? `text  ${id}` : `missing ${id}`);
}
for (const [id, url] of Object.entries(data.links)) {
  const { error, data: row } = await db.from("intl_instruments").update({ url, source_url: url }).eq("public_id", id).eq("body", "").select("public_id").maybeSingle();
  if (error) throw error;
  console.log(row ? `link  ${id}` : `skipped ${id} (has a text or is missing)`);
}
