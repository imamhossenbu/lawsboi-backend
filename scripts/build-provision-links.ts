// Builds public.provision_links: reads every section and Rule, finds the provisions each one names ("section 94",
// "sections 10 and 11", "rule 1 of Order XXI", "Order XXXIX", "section 302 of the Penal Code", "ধারা ২৬ক",
// "নারী ও শিশু নির্যাতন দমন আইন, ২০০০ এর ধারা ৫"), keeps the ones that exist, and replaces the 'auto' links with
// them. Then (re)writes the 'curated' links below. Run again after importing texts:
//   npx tsx --env-file=.env scripts/build-provision-links.ts [--dry]
import { db } from "../src/lib/supabase.js";
import { LAW_ALIASES } from "../src/modules/catalogue/aliases.js";

type Kind = "section" | "order" | "rule";
interface Ref {
  law: string;
  kind: Kind;
  n: string;
  order?: string;
}
interface Link {
  from_law: string;
  from_kind: Kind;
  from_n: string;
  from_order: string | null;
  to_law: string;
  to_kind: Kind;
  to_n: string;
  to_order: string | null;
  source: "auto" | "curated";
}

const dry = process.argv.includes("--dry");

// Provisions read together though neither text names the other. Each pair links both ways on the page.
// [law, "302" | "o:39" | "39.1", law, …]
const CURATED: [string, string, string, string][] = [
  // CPC: the sections and the Orders that carry them out
  ...([
    ["26", "o:4"], ["27", "o:5"], ["30", "o:11"], ["33", "o:20"], ["38", "o:21"], ["47", "o:21"], ["51", "o:21"],
    ["55", "o:21"], ["60", "o:21"], ["75", "o:26"], ["79", "o:27"], ["80", "o:27"], ["88", "o:35"],
    ["94", "o:38"], ["94", "o:39"], ["94", "o:40"], ["95", "o:38"], ["95", "o:39"], ["94", "39.1"], ["94", "39.2"],
    ["151", "o:39"], ["151", "39.1"], ["96", "o:41"], ["100", "o:42"], ["104", "o:43"], ["107", "o:41"],
    ["109", "o:45"], ["113", "o:46"], ["114", "o:47"], ["10", "11"], ["96", "100"], ["114", "115"], ["104", "43.1"],
  ] as const).map(([a, b]) => ["cpc-1908", a, "cpc-1908", b] as [string, string, string, string]),
  // CrPC: arrest, investigation, cognizance, bail, revision
  ...([
    ["54", "61"], ["54", "167"], ["61", "167"], ["154", "155"], ["154", "156"], ["154", "157"], ["154", "173"],
    ["156", "190"], ["161", "162"], ["164", "364"], ["173", "190"], ["190", "200"], ["190", "204"], ["200", "202"],
    ["200", "203"], ["200", "204"], ["496", "497"], ["496", "498"], ["497", "498"], ["435", "439"], ["435", "439A"],
    ["439", "561A"], ["145", "146"], ["241A", "265C"],
  ] as const).map(([a, b]) => ["crpc-1898", a, "crpc-1898", b] as [string, string, string, string]),
  // Penal Code: each offence's definition and its punishment
  ...([
    ["299", "300"], ["299", "302"], ["299", "304"], ["300", "302"], ["300", "304"], ["34", "149"], ["141", "149"],
    ["375", "376"], ["378", "379"], ["378", "380"], ["383", "384"], ["390", "392"], ["391", "395"], ["405", "406"],
    ["405", "409"], ["415", "417"], ["415", "420"], ["425", "426"], ["441", "447"], ["441", "448"], ["463", "465"],
    ["463", "468"], ["463", "471"], ["499", "500"], ["503", "506"], ["319", "323"], ["320", "325"], ["320", "326"],
    ["359", "363"], ["359", "364"],
  ] as const).map(([a, b]) => ["penal-code-1860", a, "penal-code-1860", b] as [string, string, string, string]),
  // Evidence Act: confessions, burden of proof
  ...([["24", "25"], ["24", "26"], ["24", "27"], ["24", "30"], ["101", "102"], ["101", "103"], ["101", "106"]] as const).map(
    ([a, b]) => ["evidence-act-1872", a, "evidence-act-1872", b] as [string, string, string, string],
  ),
  // Constitution: the fundamental rights and the writ that enforces them
  ...(["26", "27", "31", "32", "44"] as const).map((a) => ["constitution-1972", "102", "constitution-1972", a] as [string, string, string, string]),
  // Across laws
  ["crpc-1898", "164", "evidence-act-1872", "24"],
  ["crpc-1898", "164", "evidence-act-1872", "26"],
  ["specific-relief-act-1877", "52", "cpc-1908", "o:39"],
  ["specific-relief-act-1877", "54", "cpc-1908", "o:39"],
  ["specific-relief-act-1877", "52", "specific-relief-act-1877", "54"],
  ["specific-relief-act-1877", "12", "specific-relief-act-1877", "21"],
  ["limitation-act-1908", "3", "limitation-act-1908", "5"],
  ["negotiable-instruments-act-1881", "138", "negotiable-instruments-act-1881", "141"],
];

/* ------------------------------------------------------------------ text */

const BN = "০১২৩৪৫৬৭৮৯";
const latin = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));
// Bangla letters after a section number: ২৬ক is 26A
const BN_SUFFIX: Record<string, string> = { ক: "A", খ: "B", গ: "C", ঘ: "D", ঙ: "E", চ: "F" };
const canonical = (n: string) => latin(n).replace(/[কখগঘঙচ]$/, (c) => BN_SUFFIX[c]!).toUpperCase();
const norm = (s: string) =>
  latin(s)
    .toLowerCase()
    .replace(/\bthe\b/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10, l: 50 };
const fromRoman = (r: string) => {
  let total = 0;
  const s = r.toLowerCase().replace(/a$/, "");
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN[s[i]!]!;
    total += v < (ROMAN[s[i + 1]!] ?? 0) ? -v : v;
  }
  return String(total) + (/a$/i.test(r) ? "A" : "");
};

const blocksText = (body: unknown) => (Array.isArray(body) ? (body as { text?: string }[]).map((b) => b.text ?? "").join("\n") : "");

async function all<T>(table: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table as "laws").select(columns).range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as T[]));
    if (data.length < 1000) return rows;
  }
}

/* ------------------------------------------------------------------ build */

const laws = await all<{ slug: string; title: string; title_bn: string | null; published: boolean }>("laws", "slug,title,title_bn,published");
const published = new Set(laws.filter((l) => l.published).map((l) => l.slug));
console.log(`${laws.length} laws`);

// Names a text calls a law by: its titles (with and without the year) and the common names in aliases.ts
const names = new Map<string, string | null>();
const addName = (name: string, slug: string) => {
  const key = norm(name);
  if (key.split(" ").length < 2 && !/[ঀ-৿]/.test(key)) return; // one English word is too loose ("Code")
  if (names.has(key) && names.get(key) !== slug) names.set(key, null); // shared by two laws: no good
  else names.set(key, slug);
};
for (const l of laws) {
  for (const t of [l.title, l.title_bn ?? ""].filter(Boolean)) {
    addName(t, l.slug);
    addName(t.replace(/,?\s*[\d০-৯]{4}.*$/, ""), l.slug);
  }
}
for (const a of LAW_ALIASES) for (const n of a.names) if (n.length > 4) addName(n, a.slug);
const nameList = [...names].filter(([, slug]) => slug).sort((a, b) => b[0].length - a[0].length) as [string, string][];

/** The law named right after a reference ("… of the Penal Code"), or "unknown" when another law is named we can't place. */
function lawAfter(after: string): string | null | "unknown" {
  const m = after.match(/^\s*(?:,?\s*(?:\(\d+\)|\([a-z]\)))*\s*of\s+(?:the\s+)?/i);
  if (!m) return null;
  const rest = norm(after.slice(m[0].length, m[0].length + 160));
  if (/^(this|that|said|such)\b/.test(rest)) return null;
  for (const [name, slug] of nameList) if (rest.startsWith(name + " ") || rest === name) return slug;
  return /^(code|act|ordinance|order|regulation|constitution)\b|^[a-z]+ (?:\w+ ){0,6}(act|code|ordinance)\b/.test(rest) ? "unknown" : null;
}

/** The law named right before a reference ("দণ্ডবিধির ধারা ৩০২", "… Act, 1898 (Act No. V of 1898) এর section 497"). */
function lawBefore(before: string): string | null | "unknown" {
  const tail = norm(before.slice(-180).replace(/\([^()]*\)\s*$/, "")).replace(/\s(এর|এ|র|ের)$/u, "");
  for (const [name, slug] of nameList) {
    if (tail.endsWith(" " + name) || tail === name) return slug;
    // Bangla possessive glued to the name: "দণ্ডবিধির"
    if (/[ঀ-৿]$/.test(name) && /(র|ের|এর)$/.test(tail) && tail.replace(/(এর|ের|র)$/u, "").endsWith(name)) return slug;
  }
  return /(act|ordinance|code|আইন|অধ্যাদেশ)\s*\d{4}\s*$/.test(tail) ? "unknown" : null;
}

const NUM = String.raw`[\d০-৯]+[A-Za-zকখগঘঙচ]{0,2}`;
const LIST = String.raw`${NUM}(?:\s*\([^)]{1,6}\))*(?:\s*(?:,|and|or|to|এবং|ও|বা|হইতে|থেকে)\s*${NUM}(?:\s*\([^)]{1,6}\))*)*`;
const SECTION_REFS = new RegExp(String.raw`\b(?:sections?|ss?\.)\s*(${LIST})|(?:ধারা|ধারার)\s*(${LIST})|\b(?:articles?|arts?\.)\s*(${LIST})|অনুচ্ছেদ\s*(${LIST})`, "gi");
const RULE_OF_ORDER = /\brules?\s+(\d+[A-Z]?)\s+of\s+Order\s+([IVXL]+A?|\d+A?)\b/g;
const ORDER_RULE = /\bOrder\s+([IVXL]+A?|\d+A?)\s*,?\s*rules?\s+(\d+[A-Z]?)\b/g;
const ORDER_ALONE = /\bOrder\s+([IVXL]+A?)\b(?!\s*,?\s*rules?)/g;

/** The numbers in "94 and 95", "10, 11 and 12", "100 to 103" (a short range spelled out), "5(1)". */
function numbersIn(list: string): string[] {
  const clean = list.replace(/\([^)]*\)/g, " ");
  const parts = clean.split(/\s*(?:,|and|or|এবং|ও|বা)\s*/);
  const out: string[] = [];
  for (const part of parts) {
    const range = part.match(new RegExp(String.raw`^(${NUM})\s*(?:to|হইতে|থেকে)\s*(${NUM})$`));
    if (range) {
      const [a, b] = [parseInt(latin(range[1]!), 10), parseInt(latin(range[2]!), 10)];
      if (b > a && b - a <= 10) for (let i = a; i <= b; i++) out.push(String(i));
      else out.push(canonical(range[1]!), canonical(range[2]!));
    } else if (part.trim()) out.push(canonical(part.trim()));
  }
  return out.filter((n) => /^\d/.test(n));
}

const sections = await all<{ law_slug: string; n: string; body: unknown }>("law_sections", "law_slug,n,body");
const orders = await all<{ id: string; law_slug: string; n: string; roman: string }>("law_orders", "id,law_slug,n,roman");
const rules = await all<{ order_id: string; law_slug: string; n: string; body: unknown }>("law_rules", "order_id,law_slug,n,body");
console.log(`${sections.length} sections, ${orders.length} Orders, ${rules.length} Rules`);

const sectionSet = new Set(sections.map((s) => `${s.law_slug}|${s.n.toUpperCase()}`));
const sectionN = new Map(sections.map((s) => [`${s.law_slug}|${s.n.toUpperCase()}`, s.n]));
const orderById = new Map(orders.map((o) => [o.id, o]));
const orderOf = (law: string, key: string) => {
  const k = key.toUpperCase();
  return orders.find((o) => o.law_slug === law && (o.n.toUpperCase() === k || o.roman.toUpperCase() === k || o.n.toUpperCase() === fromRoman(k)));
};
const ruleSet = new Set(rules.map((r) => `${r.law_slug}|${orderById.get(r.order_id)?.n}|${r.n.toUpperCase()}`));
const ruleN = new Map(rules.map((r) => [`${r.law_slug}|${orderById.get(r.order_id)?.n}|${r.n.toUpperCase()}`, r.n]));
const hasOrders = new Set(orders.map((o) => o.law_slug));

/** Every provision a text names, resolved to a law and checked against what we hold. */
function refsIn(text: string, ownLaw: string): Ref[] {
  const refs: Ref[] = [];
  const target = (at: number, end: number): string | null => {
    const after = lawAfter(text.slice(end, end + 200));
    if (after === "unknown") return null;
    if (after) return after;
    const before = lawBefore(text.slice(Math.max(0, at - 200), at));
    if (before === "unknown") return null;
    return before ?? ownLaw;
  };
  for (const m of text.matchAll(SECTION_REFS)) {
    const list = m[1] ?? m[2] ?? m[3] ?? m[4]!;
    const isArticle = !!(m[3] ?? m[4]);
    let law = target(m.index!, m.index! + m[0].length);
    if (!law) continue;
    // "Article 102" outside the Constitution without naming it: only if it's the Constitution
    if (isArticle && law === ownLaw && !/constitution|সংবিধান/i.test(text.slice(Math.max(0, m.index! - 200), m.index! + 250)) && ownLaw !== "constitution-1972") continue;
    if (isArticle && law !== ownLaw && law !== "constitution-1972") continue;
    if (isArticle && law === ownLaw && ownLaw !== "constitution-1972" && /constitution|সংবিধান/i.test(text.slice(m.index!, m.index! + 250))) law = "constitution-1972";
    for (const n of numbersIn(list)) {
      const key = `${law}|${n}`;
      if (sectionSet.has(key)) refs.push({ law, kind: "section", n: sectionN.get(key)! });
    }
  }
  // Orders and Rules: the CPC's (a law with no Orders names them only as the Code's)
  const cpcNear = (i: number) => /civil procedure|দেওয়ানী কার্যবিধি|দেওয়ানি কার্যবিধি/i.test(text.slice(Math.max(0, i - 200), i + 250));
  const orderLaw = (i: number) => (hasOrders.has(ownLaw) ? ownLaw : cpcNear(i) ? "cpc-1908" : null);
  for (const [re, ruleAt, orderAt] of [[RULE_OF_ORDER, 1, 2], [ORDER_RULE, 2, 1]] as const) {
    for (const m of text.matchAll(re)) {
      const law = orderLaw(m.index!);
      const o = law && orderOf(law, m[orderAt]!);
      if (!law || !o) continue;
      const key = `${law}|${o.n}|${m[ruleAt]!.toUpperCase()}`;
      if (ruleSet.has(key)) refs.push({ law, kind: "rule", n: ruleN.get(key)!, order: o.n });
    }
  }
  for (const m of text.matchAll(ORDER_ALONE)) {
    const law = orderLaw(m.index!);
    const o = law && orderOf(law, m[1]!);
    if (law && o) refs.push({ law, kind: "order", n: o.n });
  }
  return refs;
}

const links = new Map<string, Link>();
const add = (from: Ref, to: Ref, source: Link["source"]) => {
  if (from.law === to.law && from.kind === to.kind && from.n === to.n && from.order === to.order) return;
  // A Rule naming another Rule of its own Order: both are on the same page already
  if (from.kind === "rule" && to.kind === "rule" && from.law === to.law && from.order === to.order) return;
  if (!published.has(from.law) || !published.has(to.law)) return;
  const link: Link = {
    from_law: from.law,
    from_kind: from.kind,
    from_n: from.n,
    from_order: from.order ?? null,
    to_law: to.law,
    to_kind: to.kind,
    to_n: to.n,
    to_order: to.order ?? null,
    source,
  };
  const key = [link.from_law, link.from_kind, link.from_n, link.from_order, link.to_law, link.to_kind, link.to_n, link.to_order].join("|");
  if (!links.has(key) || source === "curated") links.set(key, link);
};

for (const s of sections) {
  const text = blocksText(s.body);
  if (!text) continue;
  for (const r of refsIn(text, s.law_slug)) add({ law: s.law_slug, kind: "section", n: s.n }, r, "auto");
}
for (const r of rules) {
  const o = orderById.get(r.order_id);
  const text = blocksText(r.body);
  if (!o || !text) continue;
  for (const ref of refsIn(text, r.law_slug)) add({ law: r.law_slug, kind: "rule", n: r.n, order: o.n }, ref, "auto");
}
const autoCount = links.size;

/** "302", "o:39", "39.1" → a provision we hold, or null. */
function curatedRef(law: string, key: string): Ref | null {
  if (key.startsWith("o:")) {
    const o = orderOf(law, key.slice(2));
    return o ? { law, kind: "order", n: o.n } : null;
  }
  if (key.includes(".")) {
    const [order, rule] = key.split(".") as [string, string];
    const o = orderOf(law, order);
    const k = o && `${law}|${o.n}|${rule.toUpperCase()}`;
    return o && k && ruleSet.has(k) ? { law, kind: "rule", n: ruleN.get(k)!, order: o.n } : null;
  }
  const k = `${law}|${key.toUpperCase()}`;
  return sectionSet.has(k) ? { law, kind: "section", n: sectionN.get(k)! } : null;
}
let curatedMissing = 0;
for (const [fl, fk, tl, tk] of CURATED) {
  const from = curatedRef(fl, fk);
  const to = curatedRef(tl, tk);
  if (!from || !to) {
    curatedMissing++;
    console.log(`  curated link skipped (not held): ${fl} ${fk} → ${tl} ${tk}`);
    continue;
  }
  add(from, to, "curated");
}

const rows = [...links.values()];
const byKind: Record<string, number> = {};
for (const l of rows) {
  const k = `${l.from_kind}→${l.to_kind}${l.from_law === l.to_law ? "" : " (other law)"}`;
  byKind[k] = (byKind[k] ?? 0) + 1;
}
console.log(`${autoCount} links read from the texts; ${rows.filter((r) => r.source === "curated").length} curated (${curatedMissing} skipped); ${rows.length} in all`);
console.log(byKind);
for (const sample of ["cpc-1908|section|94", "crpc-1898|section|497", "women-and-children-repression-prevention-act-2000|section|20", "cpc-1908|rule|1"]) {
  const [law, kind, n] = sample.split("|");
  console.log(sample, "→", rows.filter((r) => r.from_law === law && r.from_kind === kind && r.from_n === n).slice(0, 8).map((r) => `${r.to_law === law ? "" : r.to_law + " "}${r.to_kind} ${r.to_order ? r.to_order + "." : ""}${r.to_n} [${r.source}]`));
}

if (dry) {
  // A look at the hardest kind, links to another law, with the words they were read from
  if (process.argv.includes("--sample")) {
    const texts = new Map(sections.map((s) => [`${s.law_slug}|${s.n}`, blocksText(s.body)]));
    const other = rows.filter((r) => r.source === "auto" && r.from_law !== r.to_law && r.from_kind === "section");
    for (let i = 0; i < 30; i++) {
      const r = other[Math.floor((i * 7919) % other.length)]!;
      const text = texts.get(`${r.from_law}|${r.from_n}`) ?? "";
      const at = text.search(new RegExp(`(section|ধারা|article)s?\\s*${r.to_n}|${latin(r.to_n)}`, "i"));
      console.log(`${r.from_law} s.${r.from_n} → ${r.to_law} ${r.to_kind} ${r.to_n}\n   …${text.slice(Math.max(0, at - 60), at + 110).replace(/\s+/g, " ")}…`);
    }
  }
  process.exit(0);
}

// Replace everything: the auto links are rebuilt from the texts, the curated ones from the list above
const { error: delError } = await db.from("provision_links").delete().gte("id", 0);
if (delError) throw delError;
for (let i = 0; i < rows.length; i += 1000) {
  const { error } = await db.from("provision_links").insert(rows.slice(i, i + 1000));
  if (error) throw error;
}
console.log(`wrote ${rows.length} links`);
process.exit(0);
