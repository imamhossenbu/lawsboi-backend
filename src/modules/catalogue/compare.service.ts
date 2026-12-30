import { db } from "../../lib/supabase.js";
import { unwrap } from "../../lib/errors.js";
import { summariesOf, type CaseSummary, type LawRef } from "./cases.service.js";
import { finalOrder } from "./final-order.js";
import { stringsOf, type JudgmentDb } from "./shared.js";

// Judgments side by side: who decided, on what, under which provisions and precedents, and what was ordered, with what
// they have in common marked. Everything is on record or quoted; nothing here is written by a model.

export const MAX_COMPARED = 3;

/** `shared`: another of the judgments compared has it too. */
export interface Marked {
  text: string;
  shared: boolean;
}

export interface ComparedCase extends Omit<CaseSummary, "laws" | "judges"> {
  origin: string | null;
  parties: { appellant: string; respondent: string } | null;
  petition: boolean;
  bench: Marked[];
  /** "provision": another cites the same section or Order; "law": another cites the same law elsewhere. */
  laws: (LawRef & { shared: "provision" | "law" | null })[];
  precedents: Marked[];
  /** The closing order in the court's words, or null when it can't be told apart. */
  order: string[] | null;
  /** Which of the others this one cites. */
  cites: string[];
}

/** One judge however a report prints the name: "Mr. Justice Md. Ali Reza", "Md. Ali Reza, J". */
export const judgeKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\b(?:mr|mrs|ms|madam|hon'?ble|the|chief|justice)\b\.?/g, " ")
    .replace(/,?\s*\bc?\.?\s?j\.?\s*$/, "")
    .replace(/[^\p{L}\p{M}]+/gu, "");

/** One report however it is written: "49 DLR (1997) AD 1" and "49 DLR(AD) (1997) 1". */
export const reportKey = (citation: string) => (citation.toUpperCase().match(/[\p{L}\p{M}]+|\d+/gu) ?? []).sort().join(" ");

const provisionKey = (l: LawRef) => (l.kind === "law" || !l.n ? null : [l.law, l.kind === "rule" ? "order" : l.kind, l.n].join("|").toLowerCase());

/** The first of each, by key: a judgment can name one report twice in two ways. */
function unique<T>(list: T[], key: (item: T) => string) {
  const seen = new Set<string>();
  return list.filter((x) => key(x) && !seen.has(key(x)) && seen.add(key(x)));
}

type Extra = { origin: string | null; parties: unknown; petition: boolean; citations_referred: string[]; body: unknown };

/** The parts of the comparison, from the judgments' summaries and the rest of their rows, in the order given. */
export function compared(cases: (CaseSummary & Extra)[]): ComparedCase[] {
  const count = (keys: (string | null)[][]) => {
    const n = new Map<string, number>();
    for (const list of keys) for (const k of new Set(list)) if (k) n.set(k, (n.get(k) ?? 0) + 1);
    return (k: string | null) => !!k && (n.get(k) ?? 0) > 1;
  };
  const judge = count(cases.map((c) => c.judges.map(judgeKey)));
  const report = count(cases.map((c) => c.citations_referred.map(reportKey)));
  const law = count(cases.map((c) => c.laws.map((l) => l.law)));
  const provision = count(cases.map((c) => c.laws.map(provisionKey)));
  const rank = { provision: 0, law: 1, none: 2 };

  return cases.map(({ laws, judges, origin, parties, petition, citations_referred, body, ...c }) => ({
    ...c,
    origin,
    parties: (parties as ComparedCase["parties"]) ?? null,
    petition,
    bench: unique(judges, judgeKey).map((text) => ({ text, shared: judge(judgeKey(text)) })),
    // What they share comes first, so it lines up at the top of each column
    laws: laws.map((l) => ({ ...l, shared: provision(provisionKey(l)) ? ("provision" as const) : law(l.law) ? ("law" as const) : null })).sort((a, b) => rank[a.shared ?? "none"] - rank[b.shared ?? "none"]),
    precedents: unique(citations_referred, reportKey)
      .map((text) => ({ text, shared: report(reportKey(text)) }))
      .sort((a, b) => Number(b.shared) - Number(a.shared)),
    order: finalOrder(stringsOf(body)),
    cites: cases.filter((o) => o.slug !== c.slug && citations_referred.some((r) => reportKey(r) === reportKey(o.citation))).map((o) => o.slug),
  }));
}

const extraOf = (r: JudgmentDb): Extra => ({ origin: r.origin, parties: r.parties, petition: r.petition, citations_referred: r.citations_referred, body: r.paragraphs });

/** The published judgments among the slugs, compared. */
export async function compareCases(slugs: string[]) {
  if (!slugs.length) return { cases: [], missing: 0 };
  const rows = unwrap(await db.from("judgments").select("*").in("slug", slugs).eq("published", true));
  rows.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));
  const summaries = await summariesOf(rows);
  return { cases: compared(summaries.map((s, i) => ({ ...s, ...extraOf(rows[i]!) }))), missing: slugs.length - rows.length };
}
