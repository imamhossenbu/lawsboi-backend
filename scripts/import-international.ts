import { existsSync, readFileSync } from "node:fs";
import { db } from "../src/lib/supabase.js";
import { readCsv } from "./lib/csv.js";

// Loads data/international/*.csv into intl_instruments and intl_cases (safe to run again: rows are matched on
// name and address, or court, reference and name). The link check (scripts/check-intl-links.ts, written to
// link-check.json) settles each address: a "pattern" address that opened becomes verified, one that answered 404
// becomes broken; sites that turn automated visitors away (403, 429) keep the status the list gave them.
//   npx tsx --env-file=.env scripts/import-international.ts

const dir = new URL("../data/international/", import.meta.url).pathname;
type Check = { status: number; checkedAt: string };
const checks: Record<string, Check> = existsSync(dir + "link-check.json") ? JSON.parse(readFileSync(dir + "link-check.json", "utf8")) : {};

const categories: Record<string, string> = {
  Foundational: "foundational",
  "Treaty law and sources": "treaty-law",
  "Customary law and general principles": "custom",
  "State responsibility": "state-responsibility",
  "Human rights (universal)": "human-rights",
  "Human rights (regional)": "regional-human-rights",
  "Refugee and statelessness law": "refugee",
  "International humanitarian law": "ihl",
  "International criminal law": "criminal",
  "Law of the sea": "sea",
  "Diplomatic and consular law, immunities": "diplomatic",
  "Disarmament and arms control": "disarmament",
  Environment: "environment",
  "Trade, investment and commercial law": "trade",
  "Transnational crime": "transnational-crime",
  "Regional organisations": "regional-orgs",
  "Portals (find the rest here)": "portals",
};
const kinds: Record<string, string> = {
  Contentious: "contentious",
  Advisory: "advisory",
  "Advisory opinion": "advisory",
  Opinion: "advisory",
  "Criminal case": "criminal",
  "Criminal appeal and trial": "criminal",
  Situation: "situation",
  "Inter-State arbitration": "arbitration",
  "Human rights judgment": "judgment",
  Judgment: "judgment",
  Communication: "communication",
  "Panel and Appellate Body reports": "report",
  Portal: "portal",
};
const defaultNotes: Record<string, string> = {
  itlos: "URL copied from the ITLOS list of cases page",
  icc: "Name from ICC 'The Court Today' (24 Sept 2026). Link is the ICC cases page; open the case from there",
};

function linkStatus(given: string, url: string) {
  const c = checks[url];
  const base = given.toLowerCase();
  if (c && [404, 410].includes(c.status)) return "broken";
  if (base === "pattern" && c && c.status >= 200 && c.status < 300) return "verified";
  return base;
}
const checkOf = (url: string) => ({ http_status: checks[url]?.status ?? null, checked_at: checks[url]?.checkedAt ?? null });
/** "Golder v. United Kingdom (1975)" → 1975; "(Merits, 1988)" → 1988; "(1995-1996)" → 1995. */
const yearIn = (name: string) => {
  const m = name.match(/\((?:[^()]*?,\s*)?(1[89]\d\d|20\d\d)(?:-\d{4})?\)\s*$/);
  return m ? Number(m[1]) : null;
};

const instruments = readCsv(dir + "instruments.csv").map((r, i) => {
  const category = categories[r.category!];
  if (!category) throw new Error(`Unknown category: ${r.category}`);
  return {
    category,
    name: r.name!,
    year: /^\d{4}$/.test(r.year!) ? Number(r.year) : null,
    url: r.url!,
    link_status: linkStatus(r.link_status!, r.url!),
    publisher: r.publisher ?? "",
    notes: r.notes ?? "",
    sort: (i + 1) * 10,
    ...checkOf(r.url!),
  };
});

const icj = readCsv(dir + "icj-cases.csv").map((r) => {
  const url = `https://www.icj-cij.org/case/${r.gl}`;
  return {
    court: "icj",
    case_ref: `ICJ General List No. ${r.gl}`,
    name: r.name!,
    kind: kinds[r.type!]!,
    year: null,
    url,
    link_status: linkStatus("PATTERN", url),
    notes:
      r.title_source === "icj"
        ? "Title matched on the ICJ's list of all cases"
        : r.title_source === "page"
          ? "Title checked against the case's own ICJ page (Nov 2026)"
          : "Title from the Wikipedia list only; confirm on the ICJ site",
    sort: Number(r.gl) * 10,
    ...checkOf(url),
  };
});
const others = readCsv(dir + "other-cases.csv").map((r, i) => {
  const court = r.court!.toLowerCase();
  const kind = kinds[r.type!];
  if (!kind) throw new Error(`Unknown case type: ${r.type}`);
  return {
    court,
    case_ref: r.case_ref === "-" ? "" : r.case_ref!,
    name: r.case_name!,
    kind,
    year: yearIn(r.case_name!),
    url: r.url!,
    link_status: linkStatus(r.link_status!, r.url!),
    notes: r.notes || defaultNotes[court] || "",
    sort: (i + 1) * 10,
    ...checkOf(r.url!),
  };
});

const a = await db.from("intl_instruments").upsert(instruments, { onConflict: "name,url" });
if (a.error) throw a.error;
const b = await db.from("intl_cases").upsert([...icj, ...others], { onConflict: "court,case_ref,name" });
if (b.error) throw b.error;
const tally = (rows: { link_status: string }[]) => rows.reduce<Record<string, number>>((m, r) => ((m[r.link_status] = (m[r.link_status] ?? 0) + 1), m), {});
console.log(`${instruments.length} instruments`, tally(instruments));
console.log(`${icj.length + others.length} cases`, tally([...icj, ...others]));
