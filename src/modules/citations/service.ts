import { env } from "../../config/env.js";
import { entitlementsOf } from "../../lib/entitlements.js";
import { db } from "../../lib/supabase.js";
import { answerDocx, answerPdf, type FileFormat } from "../assistant/files.js";
import { fetchAllIn, orderLabel, scheduleNumber, sectionLabel, text, type Lang } from "../catalogue/shared.js";
import { cite, listMarkdown, plain, STYLES, type LawSource, type Source, type Style } from "./format.js";

/** What an address of the site points at: a judgment, a law, or a section or Order of one. */
export type Ref = { kind: "case"; slug: string } | { kind: "law"; slug: string; part?: { kind: "section" | "order"; n: string } };

/** Reads a page's path, public (/bd/…) or in the dashboard, as the reader's library keeps it; null for any other. */
export function refOf(path: string): Ref | null {
  const m = /^\/(?:bd|dashboard)\/(cases|laws|acts)\/([a-z0-9][a-z0-9-]*)(?:\/(.+))?$/i.exec(path);
  if (!m) return null;
  const [, where, slug, rest] = m as unknown as [string, string, string, string | undefined];
  if (where === "cases") return rest ? null : { kind: "case", slug };
  const part = rest && /^(?:(section|order)-|(sections)\/)([\w-]{1,20})$/i.exec(rest);
  // Any other page of a law (its text, its cases) cites the law itself
  return { kind: "law", slug, ...(part && { part: { kind: part[1]?.toLowerCase() === "order" ? "order" : "section", n: part[3]! } }) };
}

type CaseRow = { slug: string; title: string; citation: string; case_no: string; court: string; decided_on: string | null; date_known: boolean; author: string | null };
type LawRow = { slug: string; title: string; title_bn: string | null; act_no: string; act_no_bn: string | null; unit: string };
type PartRow = { law_slug: string; n: string; title: string; title_tr: string | null };

/** The published judgments and laws behind the paths, in the order given; what isn't found (or isn't out) is null. */
export async function sourcesOf(paths: string[]): Promise<(Source | null)[]> {
  const refs = paths.map(refOf);
  const caseSlugs = [...new Set(refs.flatMap((r) => (r?.kind === "case" ? [r.slug] : [])))];
  const lawRefs = refs.filter((r) => r?.kind === "law");
  const lawSlugs = [...new Set(lawRefs.map((r) => r.slug))];
  const parted = (kind: "section" | "order") => lawRefs.filter((r) => r.part?.kind === kind);
  // Only the sections named, of the laws named: a law can hold hundreds
  const numbers = (kind: "section" | "order") => [...new Set(parted(kind).map((r) => r.part!.n))];
  const lawsWith = (kind: "section" | "order") => [...new Set(parted(kind).map((r) => r.slug))];

  const [cases, laws, sections, orders] = await Promise.all([
    fetchAllIn<CaseRow>(caseSlugs, (batch, a, b) => db.from("judgments").select("slug,title,citation,case_no,court,decided_on,date_known,author").eq("published", true).in("slug", batch).order("slug").range(a, b)),
    fetchAllIn<LawRow>(lawSlugs, (batch, a, b) => db.from("laws").select("slug,title,title_bn,act_no,act_no_bn,unit").eq("published", true).in("slug", batch).order("slug").range(a, b)),
    fetchAllIn<PartRow>(lawsWith("section"), (batch, a, b) => db.from("law_sections").select("law_slug,n,title,title_tr").in("law_slug", batch).in("n", numbers("section")).order("id").range(a, b)),
    fetchAllIn<PartRow & { roman: string }>(lawsWith("order"), (batch, a, b) => db.from("law_orders").select("law_slug,n,title,title_tr,roman").in("law_slug", batch).in("n", numbers("order")).order("id").range(a, b)),
  ]);
  const caseBy = new Map(cases.map((c) => [c.slug, c]));
  const lawBy = new Map(laws.map((l) => [l.slug, l]));

  return refs.map((r): Source | null => {
    if (r?.kind === "case") {
      const c = caseBy.get(r.slug);
      return c ? { kind: "case", title: c.title, citation: c.citation, caseNo: c.case_no, court: c.court as "AD" | "HCD", date: c.date_known ? c.decided_on : null, author: c.author, path: `/bd/cases/${c.slug}` } : null;
    }
    const l = r && lawBy.get(r.slug);
    if (!r || !l) return null;
    const base = { kind: "law" as const, title: text(l.title, l.title_bn), actNo: text(l.act_no || (l.act_no_bn ?? ""), l.act_no_bn) };
    if (!r.part) return { ...base, provision: null, path: `/bd/laws/${l.slug}` };
    const { kind, n } = r.part;
    let provision: LawSource["provision"] = null;
    if (kind === "order") {
      const o = orders.find((x) => x.law_slug === l.slug && x.n === n);
      if (o) provision = { kind, n: o.n, label: orderLabel(o.roman, o.n), title: text(o.title, o.title_tr) };
    } else {
      const s = sections.find((x) => x.law_slug === l.slug && x.n === n);
      if (s) provision = { kind: scheduleNumber(n) ? "schedule" : l.unit === "articles" ? "article" : "section", n: s.n, label: sectionLabel(s.n, l.unit as "sections" | "articles"), title: text(s.title, s.title_tr) };
    }
    return provision && { ...base, provision, path: `/bd/laws/${l.slug}/${kind}-${n}` };
  });
}

/** Every form of each citation, for the screen. */
export async function citations(paths: string[], lang: Lang) {
  const sources = await sourcesOf(paths);
  return {
    items: sources.flatMap((s, i) => (s ? [{ path: paths[i]!, kind: s.kind, styles: Object.fromEntries(STYLES.map((style) => [style, plain(cite(s, style, lang, env.READER_URL))])) as Record<Style, string> }] : [])),
    /** Pages that have no citation: unpublished since they were saved, or not a law or a judgment. */
    missing: sources.filter((s) => !s).length,
  };
}

/** May this reader take citations as a file? The citationExport switch says which plans; staff have Pro's, and a
 * licensed campus the full paid access it is sold with. */
export async function mayExport(userId: string, ip: string | null): Promise<boolean> {
  const [{ data: flag }, plan] = await Promise.all([db.from("feature_flags").select("enabled,access").eq("id", "citationExport").maybeSingle(), entitlementsOf(userId, ip)]);
  if (!flag?.enabled) return false;
  const access = (flag.access ?? {}) as Record<string, string>;
  return plan.kind === "university" || access[plan.planId] === "full";
}

/** The list as a Word file or a PDF, plain enough to go into a filing; null when nothing in it can be cited. */
export async function citationFile(paths: string[], style: Style, lang: Lang, format: FileFormat) {
  const sources = (await sourcesOf(paths)).filter((s) => s !== null);
  if (!sources.length) return null;
  const file = { question: "Citations", markdown: listMarkdown(sources, style, lang, env.READER_URL), lang, at: new Date().toISOString(), plain: true };
  return format === "docx" ? answerDocx(file) : answerPdf(file);
}
