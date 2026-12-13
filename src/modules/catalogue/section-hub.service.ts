import { db } from "../../lib/supabase.js";
import { notFound } from "../../lib/errors.js";
import { blocksOf, fetchAll, statusOut, text, translationOf, type Text } from "./shared.js";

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
}

const SNIPPETS = 40;
const SNIPPET_CHARS = 220;

const clipText = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= SNIPPET_CHARS) return t;
  const cut = t.slice(0, SNIPPET_CHARS);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), SNIPPET_CHARS - 30)).trimEnd()}…`;
};

export async function sectionHub(n: string): Promise<{ n: string; total: number; entries: HubEntry[] }> {
  const rows = await fetchAll<{ law_slug: string; title: string; title_tr: string | null; body: unknown; translation: unknown }>((from, to) =>
    db.from("law_sections").select("law_slug,title,title_tr,body,translation").eq("n", n).order("law_slug").range(from, to),
  );
  if (!rows.length) throw notFound("That section number");
  const slugs = [...new Set(rows.map((r) => r.law_slug))];
  const laws = await fetchAll<{ slug: string; title: string; title_bn: string | null; year: number; status: string; views: number; act_no: string; act_no_bn: string | null; language: string }>(
    (from, to) =>
      db.from("laws").select("slug,title,title_bn,year,status,views,act_no,act_no_bn,language").in("slug", slugs).eq("published", true).eq("unit", "sections").order("slug").range(from, to),
  );
  const bySlug = new Map(laws.map((l) => [l.slug, l]));
  const picked = rows
    .filter((r) => bySlug.has(r.law_slug))
    .map((r) => ({ row: r, law: bySlug.get(r.law_slug)! }))
    .sort((a, b) => Number(b.law.views) - Number(a.law.views) || b.law.year - a.law.year || a.law.slug.localeCompare(b.law.slug));
  if (!picked.length) throw notFound("That section number");

  const entries = picked.map(({ row, law }, i): HubEntry => {
    const bangla = law.language === "bn";
    // The stored translation is in the law's other language
    const both = (original: string, translated: string | null | undefined): Text =>
      bangla ? { en: translated || original, bn: original } : text(original, translated || null);
    const tr = translationOf(row.translation);
    const entry: HubEntry = {
      law: { slug: law.slug, title: text(law.title, law.title_bn), year: law.year, status: statusOut(law.status) as HubEntry["law"]["status"], actNo: text(law.act_no, law.act_no_bn) },
      title: both(row.title, row.title_tr ?? tr?.t),
    };
    if (i < SNIPPETS) {
      const first = blocksOf(row.body).map((b) => b.text).join(" ");
      const firstTr = tr?.b?.join(" ");
      if (first) entry.snippet = both(clipText(first), firstTr ? clipText(firstTr) : null);
    }
    return entry;
  });
  return { n, total: entries.length, entries };
}

/** Section numbers held by at least two published laws (numbered in sections): the hub pages worth listing. */
export async function hubNumbers(): Promise<string[]> {
  const { data, error } = await db.rpc("section_hub_numbers");
  if (error) throw new Error(`Database: ${error.message}`);
  return (data as { n: string }[]).map((r) => r.n);
}
