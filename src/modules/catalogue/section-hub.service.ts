import { db } from "../../lib/supabase.js";
import { notFound } from "../../lib/errors.js";
import { blocksOf, fetchAll, fetchAllIn, statusOut, text, translationOf, type Text, scheduleNumber } from "./shared.js";

// The section hub: one section number across every published law ("section 73" is the Contract Act's compensation
// rule, the CPC's rateable distribution, the CrPC's warrants…), for the reader site's /bd/sections/<n>. Laws are
// ordered by how much they are read, so the codes people look for come first; the first ones carry a short opening
// of the section's text, the rest only their headings. Laws numbered in articles (the Constitution) are left out:
// their "article 73" is another thing.

export interface HubEntry {
  law: { slug: string; title: Text; year: number; status: "in-force" | "repealed"; actNo: Text };
  title: Text;
  /** The section's opening words, for the first SNIPPETS entries. */
  snippet?: Text;
  /** A longer opening, for the first EXCERPTS entries (the page's questions and answers). */
  excerpt?: Text;
  /** Supreme Court judgments linked to this section of this law. */
  cases: number;
}

const SNIPPETS = 40;
const SNIPPET_CHARS = 220;
const EXCERPTS = 6;
const EXCERPT_CHARS = 460;

const clipText = (s: string, max = SNIPPET_CHARS) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).trimEnd()}…`;
};

/** Judgments per law for section `n`: those the catalogue links, and those the team added by hand, each once. */
async function casesPerLaw(n: string) {
  const [linked, curated] = await Promise.all([
    fetchAll<{ law_slug: string; judgment_slug: string }>((from, to) => db.from("judgment_laws").select("law_slug,judgment_slug,judgments!inner(published)").eq("kind", "section").eq("n", n).eq("judgments.published", true).order("law_slug").order("id").range(from, to)),
    fetchAll<{ law_slug: string; case_slug: string | null; citation: string; title: string }>((from, to) => db.from("law_section_related_cases").select("law_slug,case_slug,citation,title").eq("n", n).order("law_slug").range(from, to)),
  ]);
  const seen = new Map<string, Set<string>>();
  const add = (law: string, key: string) => (seen.get(law) ?? seen.set(law, new Set()).get(law)!).add(key);
  for (const r of linked) add(r.law_slug, r.judgment_slug);
  for (const r of curated) add(r.law_slug, r.case_slug || r.citation || r.title);
  return new Map([...seen].map(([law, set]) => [law, set.size]));
}

export async function sectionHub(n: string): Promise<{ n: string; total: number; entries: HubEntry[] }> {
  const rows = await fetchAll<{ law_slug: string; title: string; title_tr: string | null; body: unknown; translation: unknown }>((from, to) =>
    db.from("law_sections").select("law_slug,title,title_tr,body,translation").eq("n", n).order("law_slug").range(from, to),
  );
  if (!rows.length) throw notFound("That section number");
  const slugs = [...new Set(rows.map((r) => r.law_slug))];
  const laws = await fetchAllIn<{ slug: string; title: string; title_bn: string | null; year: number; status: string; views: number; act_no: string; act_no_bn: string | null; language: string }>(
    slugs,
    (batch, from, to) =>
      db.from("laws").select("slug,title,title_bn,year,status,views,act_no,act_no_bn,language").in("slug", batch).eq("published", true).eq("unit", "sections").order("slug").range(from, to),
  );
  const bySlug = new Map(laws.map((l) => [l.slug, l]));
  const picked = rows
    .filter((r) => bySlug.has(r.law_slug))
    .map((r) => ({ row: r, law: bySlug.get(r.law_slug)! }))
    .sort((a, b) => Number(b.law.views) - Number(a.law.views) || b.law.year - a.law.year || a.law.slug.localeCompare(b.law.slug));
  if (!picked.length) throw notFound("That section number");
  const cases = await casesPerLaw(n);

  const entries = picked.map(({ row, law }, i): HubEntry => {
    const bangla = law.language === "bn";
    // The stored translation is in the law's other language
    const both = (original: string, translated: string | null | undefined): Text =>
      bangla ? { en: translated || original, bn: original } : text(original, translated || null);
    const tr = translationOf(row.translation);
    const entry: HubEntry = {
      law: { slug: law.slug, title: text(law.title, law.title_bn), year: law.year, status: statusOut(law.status) as HubEntry["law"]["status"], actNo: text(law.act_no, law.act_no_bn) },
      title: both(row.title, row.title_tr ?? tr?.t),
      cases: cases.get(law.slug) ?? 0,
    };
    if (i < SNIPPETS) {
      const first = blocksOf(row.body).map((b) => b.text).join(" ");
      const firstTr = tr?.b?.join(" ");
      if (first) entry.snippet = both(clipText(first), firstTr ? clipText(firstTr) : null);
      if (first && i < EXCERPTS) entry.excerpt = both(clipText(first, EXCERPT_CHARS), firstTr ? clipText(firstTr, EXCERPT_CHARS) : null);
    }
    return entry;
  });
  return { n, total: entries.length, entries };
}

/** Section numbers held by at least two published laws (numbered in sections): the hub pages worth listing. */
export async function hubNumbers(): Promise<string[]> {
  const { data, error } = await db.rpc("section_hub_numbers");
  if (error) throw new Error(`Database: ${error.message}`);
  return (data as { n: string }[]).map((r) => r.n).filter((n) => !scheduleNumber(n));
}
