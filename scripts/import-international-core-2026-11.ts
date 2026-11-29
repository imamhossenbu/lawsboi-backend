import { existsSync, readFileSync } from "node:fs";
import { db } from "../src/lib/supabase.js";
import { instrumentKey } from "./lib/intl-keys.js";

// Adds the core international instruments (data/international/instruments-core-2026-11.json: the old collection's
// instruments without its portals and without what is already there, and further core instruments) with their full
// texts (texts-2026-11/<number>.txt, from the full-text fetch), and restores the 351 international cases from
// backup-2026-11-29.json. Never adds a second row for the same instrument or case: an instrument is matched on what it
// is (its name brought to a common form, see lib/intl-keys.ts), a case on court, reference and name. Safe to run
// again: what is there is updated, nothing is added twice.
//   npx tsx --env-file=.env scripts/import-international-core-2026-11.ts

const dir = new URL("../data/international/", import.meta.url).pathname;
type Item = { number: number; name: string; year: number | null; category: string; sourceLabel: string; sourceUrl: string; notes: string };
type ReportItem = { number: number; status: "fetched" | "failed"; url?: string };
const list = JSON.parse(readFileSync(dir + "instruments-core-2026-11.json", "utf8")) as { instruments: Item[] };
const report = JSON.parse(readFileSync(dir + "fulltext-report-2026-11.json", "utf8")) as { items: ReportItem[] };
const found = new Map(report.items.map((r) => [r.number, r]));

const publishers: [RegExp, string][] = [
  [/documents\.un\.org/, "United Nations (official document)"],
  [/treaties\.un\.org\/doc\/Publication\/UNTS/, "United Nations Treaty Series"],
  [/treaties\.un\.org/, "United Nations Treaty Collection"],
  [/legal\.un\.org/, "UN Office of Legal Affairs"],
  [/un\.org\/depts\/los/, "UN Division for Ocean Affairs and the Law of the Sea"],
  [/(www\.)?un\.org/, "United Nations"],
  [/ihl-databases\.icrc\.org/, "ICRC IHL Database"],
  [/icj-cij\.org/, "International Court of Justice"],
  [/echr\.coe\.int|coe\.int/, "Council of Europe"],
  [/au\.int/, "African Union"],
  [/wto\.org/, "WTO"],
  [/who\.int/, "World Health Organization"],
  [/hcch\.net/, "Hague Conference on Private International Law"],
  [/asean\.org/, "ASEAN Secretariat"],
  [/saarc-sec\.org/, "SAARC Secretariat"],
  [/avalon\.law\.yale\.edu/, "The Avalon Project (Yale Law School)"],
  [/ctbto\.org/, "CTBTO"],
  [/iaea\.org/, "IAEA"],
  [/unccd\.int/, "UNCCD Secretariat"],
];
const publisherOf = (url: string, fallback: string) => publishers.find(([re]) => re.test(url))?.[1] ?? fallback;

// What is there already, by instrument
const { data: existingRows, error } = await db.from("intl_instruments").select("id,name,year,body");
if (error) throw error;
const byKey = new Map(existingRows.map((r) => [instrumentKey(r.name, r.year), r]));

const now = new Date().toISOString();
let added = 0;
let updated = 0;
let withText = 0;
for (const item of list.instruments) {
  const r = found.get(item.number);
  const file = `${dir}texts-2026-11/${String(item.number).padStart(3, "0")}.txt`;
  const body = r?.status === "fetched" && existsSync(file) ? readFileSync(file, "utf8") : "";
  if (body) withText++;
  const url = body && r?.url ? r.url : item.sourceUrl;
  const row = {
    category: item.category,
    name: item.name,
    year: item.year,
    url,
    source_url: item.sourceUrl,
    link_status: body ? "verified" : /^https?:\/\/[^/]+\/?$/.test(item.sourceUrl) ? "portal" : "pattern",
    publisher: publisherOf(url, item.sourceLabel),
    notes: [item.notes, body && /\/UNTS\//.test(url) ? "Text as registered in the United Nations Treaty Series; later amendments are not included." : ""].filter(Boolean).join(" "),
    body,
    http_status: body ? 200 : null,
    checked_at: body ? now : null,
    // The core instruments come first in their subject; the November list sorts from 2000
    sort: (item.number - 200) * 10,
    published: true,
  };
  const same = byKey.get(instrumentKey(item.name, item.year));
  if (same) {
    // Never replace a text that is there with nothing
    const patch = body || !same.body ? row : { ...row, body: same.body, url: undefined, link_status: undefined, http_status: undefined, checked_at: undefined };
    const { error: e } = await db.from("intl_instruments").update(JSON.parse(JSON.stringify(patch))).eq("id", same.id);
    if (e) throw e;
    updated++;
  } else {
    const { data, error: e } = await db.from("intl_instruments").insert(row).select("id,name,year,body").single();
    if (e) throw e;
    byKey.set(instrumentKey(data.name, data.year), data);
    added++;
  }
}
console.log(`Core instruments: ${list.instruments.length} — ${added} added, ${updated} already there (updated), ${withText} with full text.`);

// The international cases, as they were
type CaseRow = { court: string; case_ref: string; name: string; name_bn: string; kind: string; year: number | null; url: string; link_status: string; notes: string; notes_bn: string; http_status: number | null; checked_at: string | null; sort: number; published: boolean };
const backup = JSON.parse(readFileSync(dir + "backup-2026-11-29.json", "utf8")) as { cases: CaseRow[] };
const cases = backup.cases.map((c) => ({
  court: c.court, case_ref: c.case_ref, name: c.name, name_bn: c.name_bn, kind: c.kind, year: c.year, url: c.url, link_status: c.link_status,
  notes: c.notes, notes_bn: c.notes_bn, http_status: c.http_status, checked_at: c.checked_at, sort: c.sort, published: c.published,
}));
for (let i = 0; i < cases.length; i += 100) {
  // Court, reference and name are the case: an existing one is updated, never added again
  const { error: e } = await db.from("intl_cases").upsert(cases.slice(i, i + 100), { onConflict: "court,case_ref,name" });
  if (e) throw e;
}
const { count: after } = await db.from("intl_cases").select("id", { count: "exact", head: true });
console.log(`International cases: ${cases.length} in the backup; ${after} in the table now.`);
