import { existsSync, readFileSync } from "node:fs";
import { db } from "../src/lib/supabase.js";

// Loads the November 2026 list of international instruments (data/international/instruments-2026-11.json, 121 rows
// from the 123 numbered items of the shared audit: two were the same instrument listed twice) into intl_instruments,
// with each one's full text where it could be downloaded (data/international/texts-2026-11/<number>.txt, written by
// the full-text fetch; what it found is in fulltext-report-2026-11.json). Safe to run again: rows are matched on name.
//   npx tsx --env-file=.env scripts/import-international-2026-11.ts

const dir = new URL("../data/international/", import.meta.url).pathname;
type Item = { number: number; name: string; year: number | null; category: string; sourceLabel: string; sourceUrl: string; notes: string };
type ReportItem = { number: number; status: "fetched" | "failed"; url?: string; reason?: string };
const list = JSON.parse(readFileSync(dir + "instruments-2026-11.json", "utf8")) as { instruments: Item[] };
const report = JSON.parse(readFileSync(dir + "fulltext-report-2026-11.json", "utf8")) as { generated: string; items: ReportItem[] };
const found = new Map(report.items.map((r) => [r.number, r]));

/** Who publishes the address the text came from, for the source line. */
const publishers: [RegExp, string][] = [
  [/documents\.un\.org/, "United Nations (official document)"],
  [/treaties\.un\.org\/doc\/Publication\/UNTS/, "United Nations Treaty Series"],
  [/treaties\.un\.org/, "United Nations Treaty Collection"],
  [/legal\.un\.org/, "UN Office of Legal Affairs"],
  [/un\.org\/depts\/los/, "UN Division for Ocean Affairs and the Law of the Sea"],
  [/ihl-databases\.icrc\.org/, "ICRC IHL Database"],
  [/unodc\.org/, "UNODC"],
  [/unfccc\.int/, "UNFCCC"],
  [/cbd\.int/, "CBD Secretariat"],
  [/ozone\.unep\.org/, "Ozone Secretariat (UNEP)"],
  [/basel\.int|pic\.int|pops\.int/, "BRS Conventions Secretariat (UNEP)"],
  [/minamataconvention\.org/, "Minamata Convention Secretariat"],
  [/wto\.org/, "WTO"],
  [/icsid\.worldbank\.org/, "ICSID (World Bank Group)"],
  [/uncitral\.un\.org/, "UNCITRAL"],
  [/unoosa\.org/, "UNOOSA"],
  [/wipo\.int/, "WIPO"],
];
const publisherOf = (url: string, fallback: string) => publishers.find(([re]) => re.test(url))?.[1] ?? fallback;

const now = new Date().toISOString();
let inserted = 0;
let updated = 0;
let withText = 0;
for (const item of list.instruments) {
  const r = found.get(item.number);
  const file = `${dir}texts-2026-11/${String(item.number).padStart(3, "0")}.txt`;
  const body = r?.status === "fetched" && existsSync(file) ? readFileSync(file, "utf8") : "";
  if (body) withText++;
  // The official text's own address when it was downloaded; the list's link otherwise
  const url = body && r?.url ? r.url : item.sourceUrl;
  const row = {
    category: item.category,
    name: item.name,
    year: item.year,
    url,
    source_url: item.sourceUrl,
    link_status: body ? "verified" : /^https?:\/\/[^/]+\/?$|ihl-treaties$|normlex\.ilo\.org\/?$/.test(item.sourceUrl) ? "portal" : "pattern",
    publisher: publisherOf(url, item.sourceLabel),
    // A text read from the Treaty Series is the one registered when it was adopted
    notes: [item.notes, body && /\/UNTS\//.test(url) ? "Text as registered in the United Nations Treaty Series; later amendments are not included." : ""].filter(Boolean).join(" "),
    body,
    http_status: body ? 200 : null,
    checked_at: body ? now : null,
    // After the core instruments (import-international-core-2026-11.ts sorts those from 10)
    sort: 2000 + item.number * 10,
    published: true,
  };
  const { data: existing, error } = await db.from("intl_instruments").select("id").eq("name", item.name).maybeSingle();
  if (error) throw error;
  if (existing) {
    const { error: e } = await db.from("intl_instruments").update(row).eq("id", existing.id);
    if (e) throw e;
    updated++;
  } else {
    const { error: e } = await db.from("intl_instruments").insert(row);
    if (e) throw e;
    inserted++;
  }
}
console.log(`${list.instruments.length} instruments: ${inserted} added, ${updated} updated, ${withText} with full text.`);
