import { db } from "../src/lib/supabase.js";
import { caseKey, normalName } from "./lib/intl-keys.js";

// Looks for the same international instrument or case twice: instruments with the same name (brought to a common
// form) and year, or the same name whatever the year; cases with the same court, reference and name. Also lists rows
// that share an address, which is often fine (the UN Convention against Transnational Organized Crime and its three
// Protocols are annexed to one resolution; many cases link to their court's list), so it is shown for a look, not
// merged. With --merge, each group of true duplicates keeps one row — the one with a full text, else the oldest —
// and deletes the rest.
//   npx tsx --env-file=.env scripts/check-international-duplicates.ts [--merge]

const merge = process.argv.includes("--merge");

async function all<T>(table: "intl_instruments" | "intl_cases", columns: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(columns).order("number").range(from, from + 999);
    if (error) throw error;
    out.push(...(data as T[]));
    if (data.length < 1000) return out;
  }
}

type Ins = { id: string; public_id: string; name: string; year: number | null; url: string; source_url: string; has_text: boolean; number: number };
type Case = { id: string; public_id: string; court: string; case_ref: string; name: string; url: string; number: number };

const groups = <T>(rows: T[], key: (r: T) => string) => {
  const m = new Map<string, T[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return [...m.values()].filter((g) => g.length > 1);
};

const instruments = await all<Ins>("intl_instruments", "id,public_id,name,year,url,source_url,has_text,number");
const cases = await all<Case>("intl_cases", "id,public_id,court,case_ref,name,url,number");

const sameInstrument = groups(instruments, (r) => normalName(r.name));
const sameCase = groups(cases, (r) => caseKey(r.court, r.case_ref, r.name));
// The same reference at the same court, whatever the name ("Van Gend & Loos" / "Van Gend en Loos"); leading zeros aside
const refKey = (r: Case) => `${r.court}|${r.case_ref.toLowerCase().replace(/\b0+(\d)/g, "$1").replace(/[^a-z0-9/]+/g, " ").trim()}`;
const sameRef = groups(cases.filter((r) => r.case_ref && !/^(situation|portal)/i.test(r.case_ref)), refKey);
const label = (r: Ins) => `${r.public_id} ${r.name}${r.year ? ` (${r.year})` : ""}${r.has_text ? " [text]" : ""}`;

console.log(`Instruments: ${instruments.length}. Same instrument twice: ${sameInstrument.length} group(s).`);
for (const g of sameInstrument) console.log("  - " + g.map(label).join("  |  "));
console.log(`Cases: ${cases.length}. Same case twice (court + reference + name): ${sameCase.length} group(s).`);
for (const g of sameCase) console.log("  - " + g.map((r) => `${r.public_id} ${r.court} ${r.case_ref} ${r.name}`).join("  |  "));
console.log(`Cases with the same court and reference (names differ): ${sameRef.length} group(s) — for a look; joined cases and situations can share one.`);
for (const g of sameRef) console.log("  - " + g.map((r) => `${r.public_id} ${r.court} ${r.case_ref} ${r.name.slice(0, 60)}`).join("  |  "));

const sharedUrl = groups(instruments.filter((r) => r.url), (r) => r.url);
console.log(`Instruments sharing an address (for a look, not merged): ${sharedUrl.length} group(s).`);
for (const g of sharedUrl) console.log("  - " + g.map((r) => `${r.public_id} ${r.name.slice(0, 70)}`).join("  |  ") + `  ← ${g[0]!.url}`);
const sharedCaseUrl = groups(cases.filter((r) => r.url), (r) => r.url);
console.log(`Cases sharing an address: ${sharedCaseUrl.length} group(s), ${sharedCaseUrl.reduce((n, g) => n + g.length, 0)} cases (court lists and portals).`);

if (merge) {
  // Only rows that agree on the year (or have none) are the same instrument for certain
  for (const g of sameInstrument.filter((g) => new Set(g.map((r) => r.year).filter((y) => y !== null)).size <= 1)) {
    const keep = [...g].sort((a, b) => Number(b.has_text) - Number(a.has_text) || a.number - b.number)[0]!;
    const drop = g.filter((r) => r.id !== keep.id).map((r) => r.id);
    const { error } = await db.from("intl_instruments").delete().in("id", drop);
    if (error) throw error;
    console.log(`Merged into ${label(keep)}: removed ${drop.length}.`);
  }
  for (const g of sameCase) {
    const keep = [...g].sort((a, b) => a.number - b.number)[0]!;
    const { error } = await db.from("intl_cases").delete().in("id", g.filter((r) => r.id !== keep.id).map((r) => r.id));
    if (error) throw error;
  }
}
