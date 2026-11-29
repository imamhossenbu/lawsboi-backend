import { db } from "../../lib/supabase.js";
import { clip, normalize, text } from "../catalogue/shared.js";
import type { SourceHit, SourceRef } from "./service.js";

// The international collection as assistant sources: treaties and other instruments (intl_instruments) and the cases
// of international courts (intl_cases). Only their metadata is stored (name, year, court or publisher, notes), so a
// hit's text is that metadata, and its link is the reader's international page searched for the item's name.

/** Words too common in the collection's names to pick an item out on their own ("Convention", "Rights"…). */
const GENERIC = new Set(
  (
    "convention conventions protocol protocols treaty treaties international declaration covenant charter agreement " +
    "agreements rights right human court courts united nations nation law laws statute rules rule against state states " +
    "protection general optional additional concerning relating relations elimination forms all on of the and for to v vs " +
    "case cases advisory opinion organization organisation world punishment prevention crime crimes criminal offence " +
    "offences penalty penalties justice suppression fundamental freedom freedoms person persons status settlement " +
    "dispute disputes cooperation"
  ).split(" "),
);

const COURTS: Record<string, string> = {
  icj: "International Court of Justice",
  itlos: "International Tribunal for the Law of the Sea",
  icc: "International Criminal Court",
  pca: "Permanent Court of Arbitration",
  irmct: "ICTY/ICTR and IRMCT",
  ecthr: "European Court of Human Rights",
  iacthr: "Inter-American Court of Human Rights",
  african: "African human rights system",
  cjeu: "Court of Justice of the European Union",
  wto: "WTO dispute settlement",
  pcij: "Permanent Court of International Justice",
  investment: "Investment arbitration",
  hybrid: "Hybrid tribunal",
};
export const intlCourtName = (court: string) => COURTS[court] ?? court.toUpperCase();

export interface IntlRow {
  kind: "instrument" | "case";
  public_id: string;
  name: string;
  name_bn: string;
  year: number | null;
  url: string;
  notes: string;
  notes_bn: string;
  /** Instruments */
  category?: string;
  publisher?: string;
  /** Cases */
  court?: string;
  case_kind?: string;
  case_ref?: string;
}

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The word starts a word of the field ("ozone" in "the Ozone Layer", not "act" in "contract"). */
const has = (field: string | null | undefined, word: string) => !!field && new RegExp(`(?:^|[^\\p{L}\\p{M}\\p{N}])${escape(word)}`, "u").test(normalize(field));

/** How well an item matches the question's words: 0 when it shouldn't be a source. It needs a distinctive word of
 * its name (not just "Convention", "Rights" or "Punishment") and, besides that, another of the question's words or at
 * least half of them somewhere in its metadata. */
export function intlScore(row: IntlRow, words: string[]) {
  if (!words.length) return 0;
  const named = [row.name, row.name_bn, row.case_ref];
  const other = [row.category, row.publisher, row.court && intlCourtName(row.court), row.court, row.case_kind, row.notes, row.notes_bn, row.year ? String(row.year) : ""];
  let score = 0;
  let matched = 0;
  let distinctive = 0;
  for (const w of words) {
    const inName = named.some((f) => has(f, w));
    const inOther = !inName && other.some((f) => has(f, w));
    if (inName) {
      score += GENERIC.has(w) ? 1 : 3;
      if (!GENERIC.has(w)) distinctive++;
    } else if (inOther) score += 1;
    if (inName || inOther) matched++;
  }
  if (!distinctive || (matched < 2 && matched / words.length < 0.5)) return 0;
  return score + matched / words.length;
}

/** What the model is told about an item: everything stored about it. */
export function intlText(row: IntlRow) {
  const lines =
    row.kind === "instrument"
      ? [
          `International instrument in Lawsboi's international law collection: ${row.name}`,
          row.year ? `Adopted or opened for signature: ${row.year}` : "",
          row.category ? `Subject: ${row.category}` : "",
          row.publisher ? `Official text published by: ${row.publisher}` : "",
        ]
      : [
          `International case in Lawsboi's international law collection: ${row.name}`,
          row.court ? `Court or tribunal: ${intlCourtName(row.court)}` : "",
          row.case_ref ? `Reference: ${row.case_ref}` : "",
          row.case_kind ? `Kind: ${row.case_kind}` : "",
          row.year ? `Year: ${row.year}` : "",
        ];
  return [...lines, row.notes ? `Notes: ${row.notes}` : "", "(Only these details are stored, not the text itself.)"].filter(Boolean).join("\n");
}

/** An item as a source the reader sees and the answer can cite. */
export function intlHitOf(row: IntlRow): { hit: SourceHit; ref: SourceRef } {
  const instrument = row.kind === "instrument";
  const label = instrument
    ? [row.publisher, row.year].filter(Boolean).join(", ") || "International instrument"
    : [row.court ? intlCourtName(row.court) : "", row.case_ref, row.year].filter(Boolean).join(", ") || "International case";
  return {
    hit: {
      kind: "intl",
      id: row.public_id,
      title: text(row.name, row.name_bn || null),
      label: { en: label, bn: label },
      context: instrument ? { en: "International law: instrument", bn: "আন্তর্জাতিক আইন: দলিল" } : { en: "International law: case", bn: "আন্তর্জাতিক আইন: মামলা" },
      snippet: { en: clip(row.notes, 240), bn: clip(row.notes_bn || row.notes, 240) },
      // Read on Lawsboi itself
      href: `/international/${row.public_id}`,
      url: row.url,
    },
    ref: { kind: "intl", id: row.public_id, text: intlText(row) },
  };
}

/** The best few items of the international collection for the question's words; [] when none is a real match. */
export async function searchIntl(words: string[], options: { instruments: boolean; cases: boolean; max?: number }): Promise<{ hit: SourceHit; ref: SourceRef }[]> {
  // Only distinctive words pick candidates (every row's name has "Convention" or "v."), and only letters reach the filter
  const picks = words.filter((w) => !GENERIC.has(w) && w.length > 2 && /^[\p{L}\p{M}]+$/u.test(w)).slice(0, 6);
  if (!picks.length || (!options.instruments && !options.cases)) return [];
  const filter = (cols: string[]) => picks.flatMap((w) => cols.map((c) => `${c}.ilike.*${w}*`)).join(",");
  const [instruments, cases] = await Promise.all([
    options.instruments
      ? db.from("intl_instruments").select("public_id,name,name_bn,year,url,notes,notes_bn,category,publisher").eq("published", true).or(filter(["name", "name_bn"])).limit(60)
      : null,
    options.cases ? db.from("intl_cases").select("public_id,name,name_bn,year,url,notes,notes_bn,court,kind,case_ref").eq("published", true).or(filter(["name", "name_bn", "case_ref"])).limit(60) : null,
  ]);
  const rows: IntlRow[] = [
    ...(instruments?.data ?? []).map((r) => ({ ...r, kind: "instrument" as const })),
    ...(cases?.data ?? []).map(({ kind, ...r }) => ({ ...r, kind: "case" as const, case_kind: kind })),
  ];
  return rows
    .map((row) => ({ row, score: intlScore(row, words) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, options.max ?? 3)
    .map((x) => intlHitOf(x.row));
}
