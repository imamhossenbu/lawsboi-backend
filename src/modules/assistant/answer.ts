import { z } from "zod";
import { aiConfigured, AiError, generate, generateJson, type AiPart, type AiUsage } from "../../lib/ai/gemini.js";
import { tracked, type Caller } from "../../lib/ai/usage.js";
import { logger } from "../../lib/logger.js";
import { db } from "../../lib/supabase.js";
import { REPEALED_BY } from "../catalogue/repealed-by.js";
import { latinDigits, type Text } from "../catalogue/shared.js";
import { pinnedSource, retrieve, type Answer, type Lang, type Retrieved, type Scope, type SourceHit, type SourceRef } from "./service.js";
import { MAX_LAW_CHARS, MAX_SOURCE_CHARS, retrieveWithRag, sourceText } from "./rag.js";
import { documentNote, FILES_ABILITY, type FileFormat } from "./files.js";

// Writes the assistant's answer, library first: each source the search found (laws, judgments, the international
// collection) goes to the model numbered, with its full text (not just the snippet); the model cites them as [1],
// [2]… and those markers become the answer's citations. When the library has nothing, or nothing that answers it,
// the model says so in a clause and answers from general legal knowledge, never cited; `basis` tells which it was.
// Without the model, or when it fails, the reader still gets the sources.

export interface Citation {
  index: number;
  /** "intl": an item of the international law collection (href: the reader's international page); "web": a web
   * page from the last-resort search (href: its address). */
  kind: "law" | "case" | "intl" | "web";
  id: string;
  title: Text;
  label: Text;
  href: string;
}

/** Where an answer came from: the Lawsboi library's sources, the model's general legal knowledge, or both. */
export type Basis = "library" | "general" | "mixed";

export interface Written {
  /** The answer in the question's language, plain paragraphs, citing sources as [n]; null when it couldn't be written. */
  text: string | null;
  /** The sources the text cites, by their [n]. */
  citations: Citation[];
  lang: Lang;
  model: string | null;
  /** Where a legal answer came from; null when there is no text or it isn't a legal answer (a greeting, a plans question). */
  basis: Basis | null;
  /** Why there is no text: "not_configured", "unavailable", "invalid", "blocked". */
  reason?: string;
  usage?: AiUsage;
}

// Bangla written in Latin letters ("amar nam e mamla hoyeche"): a few very common words give it away
const BANGLISH = /\b(?:ami|amar|amake|apni|apnar|tumi|tomar|ki|kivabe|kemne|kno|keno|hobe|hoyeche|hoise|korbo|korte|korle|parbo|jabe|dise|dise|nam|mamla|mamlay|thana|jamin|daray|dhara|ain|bhai|vai|ekta|kono|naki|tahole|ekhon|kon|hoy|hole|gele|ache|nai|nei|koto|kothay|jonno|theke|sathe|kore|korar|shasti|sasti|saja|niyom|jomi|talak|biye)\b/gi;

// "in English", "ইংরেজিতে", "bangla te", "in bengali"…: the reader asking for a language outright
const WANTS_EN = /\b(?:in|into|to)\s+english\b|\benglish\s*(?:e|te|version|please)\b|ইংরেজিতে|ইংরেজি(?:\s*ভাষায়)?/i;
const WANTS_BN = /\b(?:in|into|to)\s+(?:bangla|bengali)\b|\b(?:bangla|bengali)\s*(?:te|y|version|please)\b|বাংলায়|বাংলাতে|বাংলা\s*ভাষায়/i;

/** The language the answer is written in: what the reader asked for outright, else the language they wrote in
 * (Bangla script or plain Banglish means Bangla; Latin letters mean English, whatever the site's language); the
 * site's language only when the question has no letters at all. A follow-up with no words of its own ("ok?") keeps
 * the chat's last language. */
export function languageOf(question: string, fallback: Lang, earlier: { lang?: Lang | null }[] = []): Lang {
  if (WANTS_EN.test(question) && !WANTS_BN.test(question)) return "en";
  if (WANTS_BN.test(question)) return "bn";
  if (/[ঀ-৿]/.test(question) || (question.match(BANGLISH)?.length ?? 0) >= 2) return "bn";
  if (/[A-Za-z]{2,}/.test(question)) return "en";
  return earlier.at(-1)?.lang ?? fallback;
}

/* -------------------------------------------------------------- retrieval */

const termsSchema = z.object({
  terms: z.string().max(300),
  // The provisions that most likely answer it, by the act's short name and section number ("Penal Code", "379")
  provisions: z.array(z.object({ act: z.string().max(120), section: z.string().max(12) })).max(4).optional(),
});

/** English search words for a question, from the model: most of the catalogue (and every SCOB judgment) is in
 * English, so a Bangla question, or one in everyday words, finds nothing until it is put in the law's own terms. */
async function searchTerms(question: string, caller: Caller): Promise<{ terms: string; provisions: { act: string; section: string }[] }> {
  const out = await tracked("assistant.terms", caller, () =>
    generateJson(
      {
        purpose: "assistant.terms", fast: true,
        system:
          "Turn the reader's question about Bangladeshi law (in English, Bangla, or Bangla written in Latin letters) into English full-text search terms: the legal concepts, the key words of the act's name, and synonyms the statute itself would use (e.g. dower, maintenance, bail, theft). Put 4 to 12 space-separated words in `terms`: no numbers, no years, no punctuation. In `provisions`, name up to four sections of Bangladeshi statutes that most directly answer it, by the act's usual short name and the section number (e.g. a theft case: Penal Code 378 and 379; bail in a non-bailable offence: Code of Criminal Procedure 497). Leave `provisions` empty when unsure.",
        input: question,
        maxOutputTokens: 1_000,
        thinking: "minimal",
        budgetMs: 12_000,
      },
      termsSchema,
    ),
  );
  // Numbers would match every "section 9" in the catalogue, so only words go to the search
  return { terms: out.value.terms.replace(/[\d০-৯]+/g, " ").replace(/\s+/g, " ").trim(), provisions: out.value.provisions ?? [] };
}

/** The sections the model named, found in the catalogue (the act by its title, the section by number), as sources.
 * They only lead the search: the answer is still written from, and cites, the sources. */
async function namedSources(provisions: { act: string; section: string }[]) {
  const found = await Promise.all(
    provisions.map(async ({ act, section }) => {
      const n = section.replace(/^(?:s(?:ection)?\.?\s*)/i, "").trim().toLowerCase();
      const name = act.replace(/^the\s+/i, "").replace(/,?\s*\d{4}$/, "").trim();
      if (!n || name.length < 3) return null;
      const { data: laws } = await db.from("laws").select("slug").eq("published", true).ilike("title", `%${name}%`).order("views", { ascending: false }).limit(1);
      const slug = laws?.[0]?.slug;
      return slug ? pinnedSource({ kind: "law", slug, n }).catch(() => null) : null;
    }),
  );
  return found.filter((x): x is NonNullable<typeof x> => !!x);
}

/** Puts the named sections first, dropping their repeats, keeping five laws at most. */
function leadWith(r: Retrieved, named: { hit: SourceHit; ref: SourceRef }[]): Retrieved {
  if (!named.length) return r;
  const { laws, cases, intl } = split(r);
  const ids = new Set(named.map((x) => x.hit.id));
  const keep = laws.hits.map((h, i) => ({ h, ref: laws.refs[i]! })).filter((x) => !ids.has(x.h.id));
  const lawHits = [...named.map((x) => x.hit), ...keep.map((x) => x.h)].slice(0, 5);
  const lawRefs = [...named.map((x) => x.ref), ...keep.map((x) => x.ref)].slice(0, 5);
  return { answer: { ...r.answer, laws: lawHits }, refs: [...lawRefs, ...cases.refs, ...intl.refs] };
}

const hitCount = (r: Retrieved) => r.answer.laws.length + r.answer.cases.length + (r.answer.intl?.length ?? 0);
/** Bangladeshi laws and judgments only: loose international hits mustn't stop the English re-search. */
const bdCount = (r: Retrieved) => r.answer.laws.length + r.answer.cases.length;

/** Takes turns from two ranked lists (with their refs), skipping repeats, up to `max`. */
export function interleave<T extends { id: string }, R>(a: { hits: T[]; refs: R[] }, b: { hits: T[]; refs: R[] }, max: number) {
  const hits: T[] = [];
  const refs: R[] = [];
  for (let i = 0; hits.length < max && (i < a.hits.length || i < b.hits.length); i++) {
    for (const side of [a, b]) {
      const hit = side.hits[i];
      if (hit && hits.length < max && !hits.some((h) => h.id === hit.id)) {
        hits.push(hit);
        refs.push(side.refs[i]!);
      }
    }
  }
  return { hits, refs };
}

/** A retrieval's three lists, each with its refs (refs run laws, cases, then international items). */
export const split = (r: Retrieved) => {
  const nl = r.answer.laws.length;
  const nc = r.answer.cases.length;
  return {
    laws: { hits: r.answer.laws, refs: r.refs.slice(0, nl) },
    cases: { hits: r.answer.cases, refs: r.refs.slice(nl, nl + nc) },
    intl: { hits: r.answer.intl ?? [], refs: r.refs.slice(nl + nc, nl + nc + (r.answer.intl?.length ?? 0)) },
  };
};

/** Two retrievals' sources taking turns list by list (`a`'s first), on `base`'s query and scope. */
export function merged(base: Answer, a: Retrieved, b: Retrieved): Retrieved {
  const [x, y] = [split(a), split(b)];
  const laws = interleave(x.laws, y.laws, 5);
  const cases = interleave(x.cases, y.cases, 3);
  const intl = interleave(x.intl, y.intl, 3);
  return { answer: { ...base, laws: laws.hits, cases: cases.hits, intl: intl.hits }, refs: [...laws.refs, ...cases.refs, ...intl.refs] };
}

/** The search, and a second one in the law's English terms when the question is in Bangla (most of the catalogue,
 * and every judgment, is English, but 750 laws are Bangla) or an English question found little. A Bangla question
 * gets both searches' sources, taking turns; otherwise the search that found more wins. The answer keeps the
 * reader's own question. */
export async function retrieveForAnswer(question: string, scope: Scope, lang: Lang, caller: Caller, earlier: Turn[] = []): Promise<Retrieved> {
  // With a model: the semantic search, planned and reranked (rag.ts); the keyword search alone otherwise
  if (aiConfigured()) {
    try {
      return await retrieveWithRag(question, scope, lang, caller, earlier);
    } catch (err) {
      logger.warn({ err: (err as Error).message }, "rag retrieval failed; keyword search only");
    }
  }
  const first = await retrieve(question, scope);
  const bangla = languageOf(question, lang) === "bn";
  if (!aiConfigured() || (!bangla && bdCount(first) >= 3)) return first;
  try {
    const { terms, provisions } = await searchTerms(question, caller);
    const named = scope === "cases" ? [] : await namedSources(provisions);
    if (!terms) return leadWith(first, named);
    const second = await retrieve(terms, scope, { anyWords: true });
    if (bangla) return leadWith(merged({ query: question, scope, laws: [], cases: [], intl: [] }, second, first), named);
    if (bdCount(second) <= bdCount(first)) return leadWith(first, named);
    return leadWith({ answer: { ...second.answer, query: question }, refs: second.refs }, named);
  } catch {
    return first;
  }
}

/** A follow-up ("and in a dwelling house?") means little on its own words, which often match something unrelated.
 * The model turns it into search terms with the chat's earlier questions as context (oldest first, the last one
 * nearest), and those hits come first, taking turns with what the follow-up's own words found. Without a model, the
 * last earlier question and the follow-up are searched together. */
export async function retrieveForFollowUp(question: string, previous: string | string[], scope: Scope, lang: Lang, caller: Caller, turns: Turn[] = []): Promise<Retrieved> {
  const earlier = (Array.isArray(previous) ? previous : [previous]).filter(Boolean);
  // The semantic search plans the follow-up in the light of the chat itself
  if (aiConfigured()) return retrieveForAnswer(question, scope, lang, caller, turns.length ? turns : earlier.map((q) => ({ question: q, answer: null })));
  const own = await retrieveForAnswer(question, scope, lang, caller);
  try {
    const terms = aiConfigured()
      ? (await searchTerms(`${earlier.map((q) => `Earlier question: ${q}`).join("\n")}\nFollow-up question: ${question}`, caller)).terms
      : `${earlier.at(-1) ?? ""} ${question}`;
    if (!terms.trim()) return own;
    const context = await retrieve(terms, scope, { anyWords: !aiConfigured() });
    if (hitCount(context) === 0) return own;
    return merged({ query: question, scope, laws: [], cases: [], intl: [] }, context, own);
  } catch {
    return own;
  }
}

/** Adds what an image's own search terms find, taking turns with the question's sources (image first). */
export async function withImageTerms(found: Retrieved, terms: string | undefined, scope: Scope): Promise<Retrieved> {
  if (!terms) return found;
  try {
    const seen = await retrieve(terms, scope, { anyWords: true });
    if (hitCount(seen) === 0) return found;
    return merged(found.answer, seen, found);
  } catch {
    return found;
  }
}

export interface Grounding {
  hit: SourceHit;
  text: string;
}

/* ---------------------------------------------------------------- persona */

/** How deep an answer goes, by plan: Students get plain language and an example, paid plans without a case allowance
 * (Pro, Team, a campus licence) precise references, free readers (and visitors) a clear, concise answer. */
export type Style = "student" | "expert" | "concise";

export const styleOf = (e: { paid: boolean; monthlyCaseAllowance: number | null } | null | undefined): Style =>
  !e?.paid ? "concise" : e.monthlyCaseAllowance !== null ? "student" : "expert";

/** Who Lexi is talking to: their first name (when known) and the depth their plan gets. */
export interface Persona {
  name?: string | null;
  style: Style;
}

// Titles and honorifics a Bangladeshi name often starts with: the reader is addressed by the name after them
const TITLES = new Set(["md", "mohd", "mst", "mosammat", "dr", "mr", "mrs", "ms", "miss", "adv", "advocate", "barrister", "prof", "engr", "sk", "late", "মোঃ", "মো", "মোছাঃ", "ডঃ", "ড"]);

/** The reader's first name from their profile name, without a title ("Md. Rahim Uddin" → "Rahim"); null when there
 * is no usable one. Only letters (and a hyphen or apostrophe) reach the prompt. */
export function firstNameOf(name: string | null | undefined): string | null {
  const words = (name ?? "")
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{M}'’-]/gu, ""))
    .filter(Boolean);
  const first = words.find((w) => !TITLES.has(w.toLowerCase().replace(/[.:ঃ]+$/u, "")));
  return first ? first.slice(0, 30) : null;
}

/** What the reader's plan changes: only the register. Every plan gets the same depth and the same sources. */
const STYLE: Record<Style, string> = {
  student: "The reader is a law student: say what a legal term means the first time you use it, and where it helps add one short, concrete example of how the rule works in practice.",
  expert: "The reader is a legal professional: be precise and technical, and note the conditions and exceptions that matter.",
  concise: "",
};

export function systemInstruction(lang: Lang, short: boolean, persona: Persona = { style: "concise" }) {
  const language = lang === "bn" ? "Bangla (Bengali script), in a clear, natural register; keep act names, section numbers and case citations as they appear in the sources (Latin letters and digits are fine inside Bangla text)" : "English";
  return [
    "You are Lexi, Lawsboi's AI legal assistant for the laws and court judgments of Bangladesh and for international law (use the name Lexi in Latin letters, in Bangla text too, if you name yourself). You write like an excellent law teacher: exact, organised, and easy to revise from.",
    ...(persona.name
      ? [`The reader's first name is ${persona.name}. You may use it once, in the first line (a greeting) or the closing line, never in the middle of an answer and not in every reply; don't greet them again in the middle of a conversation.`]
      : []),
    STYLE[persona.style],
    "Read what the reader actually asked and answer that. Fit the shape to the question: a narrow or simple question gets a short, direct answer (a few sentences, maybe a short list); a question that asks to explain, compare, summarise or analyse (\"difference between…\", \"explain…\", \"summary of…\", \"elements of…\", \"when can…\") gets a complete, structured answer.",
    "A complete answer is organised, in this order where it applies: the direct answer or definition first (one short paragraph); the governing provisions in a markdown table (provision | what it says, with the act and section); then the test, elements or conditions; then the exceptions; then the punishment, remedy or procedure; then the leading cases (name, citation, and the point each decided, one line each); and a closing summary of a few lines that someone could memorise (a rule of thumb, a mnemonic, the key distinction). Use ### headings for these parts, **bold** for the key terms, a markdown table where things are compared side by side, and short lists for elements and steps. Quote the decisive words of a provision or a judgment in a > blockquote when they settle the point. Never pad: leave out a part that doesn't apply.",
    "Answer from the Lawsboi library first: the numbered sources you are given (Bangladeshi acts and sections, the Code of Civil Procedure's Orders and Rules, Supreme Court judgments, and the texts of Lawsboi's international law collection). Read them closely and rely on them; they carry the exact wording, numbers and exceptions.",
    "Cite the source behind every statement you take from it with its number in square brackets using Latin digits, like [1] or [2][3], right after the statement (in a table, at the end of the cell).",
    "A source whose act is marked (repealed) is no longer the law: state the present law from the acts in force, and use a repealed one only for what the law was (an older case, a question about that act itself), saying in the answer that it is repealed.",
    "When a source's table or list ties a punishment, amount or rule to a class or serial number of a schedule (\"any drug in serial 5 of class A\"), apply a row to a named thing only if a source says which class or serial it falls in. If none does, never pick a row: say that it depends on the schedule, give the range the table covers, and tell the reader to check the schedule or ask a lawyer.",
    "A source marked as a web page is not part of the Lawsboi library: use it only for what the library lacks (a recent amendment, a new law, current figures), cite it like the others, and prefer the library wherever both say the same.",
    "Where the sources don't cover something the answer needs, fill it from your own legal knowledge of Bangladeshi and international law, without a [n] marker, and say so lightly only when it matters (\"the library doesn't hold the judgment, but…\"); never answer with only a disclaimer, and never let a gap in the sources stop you from giving the full picture.",
    "Leading cases from your own knowledge are welcome when they are well known and you are sure of them: write each one as {{case: Name v. Name, citation}} (the citation as courts write it, e.g. 46 DLR (AD) 241, AIR 1977 SC 45), so the reader sees it is not from the library and should verify it. Never invent a case, citation, section number, date or penalty: if you aren't sure of one, explain the rule without it.",
    "If the message isn't really a legal question, reply naturally and briefly without forcing the sources in.",
    FILES_ABILITY,
    `Write in ${language}. Write the whole answer in that one language (section numbers, act names and citations stay as they are).`,
    "When the reader describes their own situation (a case filed in their name, an arrest, a notice, a dispute), help them understand it before they see a lawyer: the provisions that likely apply and what they say, what that usually means for them (bailable or not, what the court can do, what the other side must show), and practical next steps (what to ask a lawyer, which papers and dates to gather: FIR or GD number, case number, notices, receipts). Practical steps that aren't rules of law need no citation. Be calm and kind; don't predict the outcome.",
    short ? "Keep it to two or three sentences, no headings or tables." : "",
    "Only when the reader seems to face a real legal matter, end with one short line that this is general guidance, not legal advice, and they should consult a lawyer about their case. Don't add it to study or general questions.",
    "Then, on a line of its own at the very end, write exactly one of BASIS: library (everything you said came from the numbered sources), BASIS: general (none of it did), or BASIS: mixed (both). Write that line in English exactly as shown, even when the answer is in Bangla. It is removed before the reader sees the answer.",
  ]
    .filter(Boolean)
    .join("\n");
}

// The closing marker: "BASIS: library", "**BASIS:** general knowledge", "(Basis — mixed)", "ভিত্তি: সাধারণ"… on the
// last line, alone or after its last sentence, with anything after the value
const BASIS_MARK = /(?<![\p{L}\p{M}])[([]?[*_`]*\s*(?:basis|ভিত্তি)\s*[*_`]*\s*[:：=—–-]+\s*[*_`]*\s*(library|general|mixed|লাইব্রেরি|সাধারণ|মিশ্র)[^\n]*$/iu;
const BASIS_WORD: Record<string, Basis> = { library: "library", general: "general", mixed: "mixed", "লাইব্রেরি": "library", "সাধারণ": "general", "মিশ্র": "mixed" };

/** The model's closing "BASIS: …" marker, taken out of the text (it is looked for on the last non-empty line only),
 * and where the answer came from: what the model says, checked against the citations (cited sources can't be
 * "general", no citations can't be "library"). A missing marker falls back to the citations alone. */
export function basisOf(raw: string, cited: number): { text: string; basis: Basis } {
  const lines = raw.split("\n");
  let last = lines.length - 1;
  while (last >= 0 && !lines[last]!.trim()) last--;
  let said: Basis | undefined;
  if (last >= 0) {
    const m = lines[last]!.match(BASIS_MARK);
    if (m) {
      said = BASIS_WORD[m[1]!.toLowerCase()];
      lines[last] = lines[last]!.slice(0, m.index).trimEnd();
    }
  }
  const text = lines.slice(0, last + 1).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!cited) return { text, basis: "general" };
  return { text, basis: said === "general" || said === "mixed" ? "mixed" : "library" };
}

/** Drops every [n] marker that doesn't point at a real source (a general-knowledge answer must carry none). */
export const withoutStrayMarkers = (text: string, valid: number[]) =>
  text.replace(/([ \t]*)((?:\[\d{1,2}\])+)/g, (_, space: string, run: string) => {
    const kept = [...run.matchAll(/\[(\d{1,2})\]/g)].filter((m) => valid.includes(Number(m[1]))).map((m) => m[0]).join("");
    return kept ? space + kept : "";
  });

/* ------------------------------------------------------------- small talk */

// Greetings, thanks and questions about the assistant itself need a friendly line, not a search of the statute book
const SMALL_TALK =
  /^(?:hi+|hey+|hello+|hola|yo|salam|salaam|assalamu?\s*alaikum|as-?salamu?\s*alaikum|good\s*(?:morning|afternoon|evening|night)|thanks?(?:\s*you)?|thank\s*you(?:\s*so\s*much)?|thx|ty|ok(?:ay)?|cool|nice|great|bye|goodbye|see\s*you|how\s*are\s*you|who\s*are\s*you|what\s*(?:can|do)\s*you\s*do|what\s*is\s*your\s*name|হাই|হ্যালো|হেলো|সালাম|আসসালামু\s*আলাইকুম|আস্সালামু\s*আলাইকুম|ধন্যবাদ|শুভ\s*(?:সকাল|সন্ধ্যা|রাত্রি)|কেমন\s*আছ(?:েন|ো)?|তুমি\s*কে|আপনি\s*কে|বিদায়|ঠিক\s*আছে|আচ্ছা)$/i;

/** A message that is only a greeting, thanks or a question about the assistant ("hi", "thanks!", "কেমন আছেন?"). */
export function isSmallTalk(question: string) {
  const bare = question
    .trim()
    .toLowerCase()
    .replace(/[!?.,।🙂😊👋🙏\s]+$/u, "")
    .replace(/^[!?.,\s]+/, "");
  return bare.length > 0 && bare.length <= 40 && SMALL_TALK.test(bare);
}

// Questions about Lawsboi itself (its plans, prices, paying): answered from the plans, not the statute book
const ABOUT_LAWSBOI =
  /\b(?:price|prices|pricing|plan|plans|subscription|subscribe|premium|cost|costs|fee|fees|pay|payment|bkash|nagad|researcher\s+plan|professional\s+plan|free\s+plan|upgrade|refund)\b|দাম|মূল্য|প্ল্যান|সাবস্ক্রিপশন|খরচ|ফি\b|পেমেন্ট|বিকাশ|নগদ|আপগ্রেড|রিসার্চার|প্রফেশনাল/i;
const LAW_WORDS = /\b(?:section|act|ordinance|order|rule|article|court|judgment|case|law|penal|crpc|cpc|bail|suit|evidence)\b|ধারা|আইন|আদেশ|বিধি|অনুচ্ছেদ|আদালত|রায়|মামলা|জামিন/i;

/** A question about Lawsboi's plans or prices rather than the law ("What plans does Lawsboi offer?"). A question
 * that also names the law ("court fees under the Court-fees Act") stays a legal one. */
export function isAboutLawsboi(question: string) {
  return ABOUT_LAWSBOI.test(question) && (!LAW_WORDS.test(question) || /lawsboi|plan|প্ল্যান/i.test(question));
}

/** The plans as the model is told them: name, price per month and year, and what each includes. */
async function plansNote(lang: Lang) {
  const { listPlans } = await import("../billing/service.js");
  const plans = await listPlans(true).catch(() => []);
  return plans
    .map((p) => {
      const name = p.name[lang] || p.name.en;
      const price = p.price.monthly ? `৳${p.price.monthly} a month${p.price.yearly ? `, or ৳${p.price.yearly} a year` : ""}` : "free";
      return `- ${name}: ${price}. Includes: ${p.features.map((f) => f[lang] || f.en).join("; ")}.`;
    })
    .join("\n");
}

/** What retrieval would answer when nothing is searched (small talk). */
export const emptyRetrieved = (question: string, scope: Scope): Retrieved => ({ answer: { query: question, scope, laws: [], cases: [], intl: [] }, refs: [] });

const chatInstruction = (lang: Lang, name?: string | null) =>
  [
    "You are Lexi, Lawsboi's friendly AI legal assistant (write the name Lexi in Latin letters, in Bangla text too). Lawsboi is a research site for the laws, sections and Supreme Court judgments of Bangladesh, and the core instruments and cases of international law.",
    ...(name ? [`The reader's first name is ${name}; you may use it when it feels natural, for example in a greeting.`] : []),
    "The reader sent a short message rather than a legal question (a greeting, thanks, or asking who you are). Reply naturally and warmly in one or two short sentences, the way a person would, and if it fits, offer to help with a question about the law.",
    `Write in ${lang === "bn" ? "Bangla (Bengali script)" : "English"}. No citations, no disclaimers, no lists.`,
  ].join("\n");

/** A short, natural reply with no sources: small talk or a question about Lawsboi's plans. */
async function chatReply(question: string, lang: Lang, caller: Caller, earlier: Turn[] = [], name?: string | null): Promise<Written> {
  const plans = isAboutLawsboi(question) ? await plansNote(lang) : "";
  const canned =
    lang === "bn"
      ? "হ্যালো! আমি Lexi, Lawsboi-এর এআই আইনি সহকারী। বাংলাদেশের কোনো আইন, ধারা বা রায় নিয়ে প্রশ্ন থাকলে জিজ্ঞাসা করুন।"
      : "Hi! I'm Lexi, Lawsboi's AI legal assistant. Ask me anything about the laws, sections or court judgments of Bangladesh.";
  if (!aiConfigured()) return { text: canned, citations: [], lang, model: null, basis: null };
  try {
    const chat = earlier.length ? `Earlier in this conversation:\n${historyText(recentTurns(earlier), 600)}\n\n` : "";
    const out = await tracked("assistant.chat", caller, () =>
      generate({
        purpose: "assistant.chat",
        system: plans
          ? `${chatInstruction(lang, name)}\nThe reader is asking about Lawsboi's plans. Answer from these plans only (prices in Bangladeshi taka), briefly and plainly; mention the pricing page for details. Don't mention how many AI questions a plan allows.\nPlans:\n${plans}`
          : chatInstruction(lang, name),
        input: `${chat}Message: ${question}`,
        maxOutputTokens: 800,
        thinking: "minimal",
        budgetMs: 15_000,
      }),
    );
    return { text: out.text.trim() || canned, citations: [], lang, model: out.model, basis: null, usage: out.usage };
  } catch {
    return { text: canned, citations: [], lang, model: null, basis: null };
  }
}

/** An earlier question in the same chat and what was answered, so a follow-up can lean on it. */
export interface Turn {
  question: string;
  answer: string | null;
  /** The language that turn was answered in. */
  lang?: Lang | null;
  /** The stored question's id. */
  id?: string;
}

/** How many earlier turns of the chat the model sees, and how many characters of them at most. */
export const HISTORY_TURNS = 6;
const HISTORY_CHARS = 6_000;
const ANSWER_CHARS = 1_200;

/** The chat's recent turns for the model, oldest first: at most `max` of them, the newest kept whole first, older ones
 * dropped once the character budget is spent. Earlier answers lose their [n] markers (those numbered other sources). */
export function recentTurns(earlier: Turn[], max = HISTORY_TURNS, budget = HISTORY_CHARS): Turn[] {
  const kept: Turn[] = [];
  let used = 0;
  for (const t of earlier.slice(-max).reverse()) {
    const answer = t.answer ? t.answer.replace(/\s*\[[0-9০-৯]{1,2}\]/g, "").slice(0, ANSWER_CHARS) : null;
    const question = t.question.slice(0, 500);
    const size = question.length + (answer?.length ?? 0);
    if (kept.length && used + size > budget) break;
    kept.unshift({ question, answer });
    used += size;
  }
  return kept;
}

const historyText = (turns: Turn[], answerChars = ANSWER_CHARS) => turns.map((t) => `Q: ${t.question}\nA: ${(t.answer ?? "(no answer)").slice(0, answerChars)}`).join("\n\n");

/** Where a source is from, as its numbered heading tells the model. */
const whereOf = (hit: SourceHit) =>
  hit.kind === "web"
    ? `${hit.title.en} (web page: ${hit.href}; not part of the Lawsboi library)`
    : hit.kind === "law"
    ? `${hit.label.en}, ${hit.context.en}`
    : hit.kind === "intl"
      ? `${hit.title.en}, ${hit.label.en} (${hit.context.en}; Lawsboi international collection)`
      : `${hit.title.en}, ${hit.label.en} (${hit.context.en})`;

/** The model's input: the chat so far (when there is one), the question, then each source numbered with where
 * it's from and its text, or a line saying the library has none. */
export function buildPrompt(question: string, sources: Grounding[], earlier: Turn[] = []) {
  const blocks = sources.map((s, i) => {
    const max = s.hit.kind === "law" ? MAX_LAW_CHARS : MAX_SOURCE_CHARS;
    return `[${i + 1}] ${whereOf(s.hit)}\n${s.text.slice(0, max)}${s.text.length > max ? "\n[the rest of this source is not shown]" : ""}`;
  });
  const turns = recentTurns(earlier);
  const chat = turns.length ? `Earlier in this conversation (for context only; cite only the numbered sources below):\n${historyText(turns)}\n\n` : "";
  const list = blocks.length ? blocks.join("\n\n") : "(none: the Lawsboi library has nothing matching this question, so answer from general legal knowledge as instructed, with no [n] markers)";
  return `${chat}Question: ${question}\n\nSources:\n\n${list}`;
}

/** Which act in force stands in the place of each repealed one among the sources, for the model: what it remembers may
 * itself be repealed by now (the Digital Security Act → the Cyber Security Act → the Cyber Protection Act). */
async function replacedNote(refs: SourceRef[]) {
  const old = [...new Set(refs.flatMap((r) => (r.kind === "section" && REPEALED_BY[r.lawSlug] ? [r.lawSlug] : [])))];
  if (!old.length) return "";
  const { data } = await db.from("laws").select("slug,title,title_bn").in("slug", [...old, ...old.map((s) => REPEALED_BY[s]!)]);
  const name = (slug: string) => {
    const law = data?.find((l) => l.slug === slug);
    return law && (law.title_bn ? `${law.title} (${law.title_bn})` : law.title);
  };
  const lines = old.flatMap((s) => (name(s) && name(REPEALED_BY[s]!) ? [`- ${name(s)}: repealed; the act in force in its place today is ${name(REPEALED_BY[s]!)}.`] : []));
  return lines.length ? `\n\nFrom Lawsboi's records (surer than your memory; name the act in force):\n${lines.join("\n")}` : "";
}

/** The [n] markers in the text that point at real sources, in order of first use. Bangla digits count too. */
export function citedIndexes(text: string, count: number) {
  const seen: number[] = [];
  for (const m of latinDigits(text).matchAll(/\[(\d{1,2})\]/g)) {
    const n = Number(m[1]);
    if (n >= 1 && n <= count && !seen.includes(n)) seen.push(n);
  }
  return seen;
}

/** Markers become plain [n] with Latin digits, so the reader site can link every one the same way: Bangla digits,
 * and lists like [1, 3] or [১, ৩], are written as [1][3]. */
export const normaliseMarkers = (text: string) =>
  text.replace(/\[((?:[0-9০-৯]{1,2})(?:\s*[,،]\s*[0-9০-৯]{1,2})+|[০-৯]{1,2})\]/g, (_, list: string) =>
    list
      .split(/\s*[,،]\s*/)
      .map((d) => `[${latinDigits(d)}]`)
      .join(""),
  );

/** Each source's text for the model: the whole provision, a judgment's or international item's found passages. */
export async function groundingOf(retrieved: Retrieved): Promise<Grounding[]> {
  const hits = [...retrieved.answer.laws, ...retrieved.answer.cases, ...(retrieved.answer.intl ?? []), ...(retrieved.answer.web ?? [])];
  const texts = await Promise.all(retrieved.refs.map((ref, i) => sourceText(ref, hits[i]!.snippet.en, retrieved.answer.query).catch(() => hits[i]!.snippet.en)));
  return hits.map((hit, i) => ({ hit, text: texts[i] ?? hit.snippet.en }));
}

const citationOf = (hit: SourceHit, index: number): Citation => ({ index, kind: hit.kind, id: hit.id, title: hit.title, label: hit.label, href: hit.href });

/** The written answer for a question and its sources. Never throws: a failure comes back as text: null + reason. */
export async function writeAnswer(
  question: string,
  siteLang: Lang,
  retrieved: Retrieved,
  options: { short?: boolean; caller: Caller; earlier?: Turn[]; images?: AiPart[]; pinned?: string; persona?: Persona; document?: FileFormat },
): Promise<Written> {
  const lang = languageOf(question, siteLang, options.earlier ?? []);
  const persona = options.persona ?? { style: "concise" };
  // Small talk or a question about Lawsboi's plans: a short natural reply, no sources
  const chatty = !retrieved.refs.length && !options.images?.length && (isSmallTalk(question) || isAboutLawsboi(question));
  if (chatty) return chatReply(question, lang, options.caller, options.earlier, persona.name);
  // A legal question the library has nothing for is still answered, from general knowledge (never a dead end)
  const sources = retrieved.refs.length ? await groundingOf(retrieved).catch(() => [] as Grounding[]) : [];
  if (!aiConfigured()) return { text: null, citations: [], lang, model: null, basis: null, reason: "not_configured" };
  const replaced = sources.length ? await replacedNote(retrieved.refs).catch(() => "") : "";
  const prompt = `${buildPrompt(question, sources, options.earlier)}${replaced}`;
  try {
    const out = await tracked(options.short ? "assistant.preview" : "assistant.answer", options.caller, () =>
      generate({
        purpose: options.short ? "assistant.preview" : "assistant.answer",
        system: options.document ? `${systemInstruction(lang, false, persona)}\n${documentNote(options.document)}` : systemInstruction(lang, !!options.short, persona),
        input: options.images?.length
          ? [{ type: "text", text: `${prompt}\n\n${IMAGE_NOTE}${pinnedNote(options.pinned)}` }, ...options.images]
          : `${prompt}${pinnedNote(options.pinned)}`,
        // Thinking tokens count against the cap, so it is set well above the answer's own length
        maxOutputTokens: options.short ? 2_000 : 9_000,
        thinking: options.short ? "minimal" : "low",
        // The live API runs in a serverless function stopped at 60 s: the search takes up to ~15 s, so the writing
        // gets about 40 (the main model most of it, then the lighter one)
        budgetMs: options.short ? 25_000 : 40_000,
      }),
    );
    const marked = normaliseMarkers(out.text.trim());
    const indexes = citedIndexes(marked, sources.length);
    const { text: unmarked, basis } = basisOf(marked, indexes.length);
    const text = withoutStrayMarkers(unmarked, indexes);
    // The closing BASIS line was the whole reply: nothing to show
    if (!text) return { text: null, citations: [], lang, model: out.model, basis: null, reason: "invalid", usage: out.usage };
    const citations = indexes.map((n) => citationOf(sources[n - 1]!.hit, n));
    // A web page isn't the library: an answer citing only web pages is "general", one citing both is "mixed"
    const webCited = citations.filter((c) => c.kind === "web").length;
    const where: Basis = !webCited ? basis : webCited === citations.length ? "general" : "mixed";
    return { text, citations, lang, model: out.model, basis: where, usage: out.usage };
  } catch (err) {
    return { text: null, citations: [], lang, model: null, basis: null, reason: err instanceof AiError ? err.code : "unavailable" };
  }
}

const IMAGE_NOTE =
  "The reader attached the image(s) below (a document, notice, photo or screenshot). Read them and use what they show to understand the question; you may describe or quote them, but every statement taken from a numbered source must still cite it.";
const pinnedNote = (pinned?: string) => (pinned ? `\n\nThe reader asked this while reading source [1] (${pinned}); answer with that source in mind first.` : "");

const imageReadSchema = z.object({ gist: z.string().max(1500), terms: z.string().max(300) });

/** What the reader's images show, in a few lines, and English search terms for the legal points they raise, so the
 * search can find the provisions an image is about even when the question is only "what does this mean?". */
export async function readImages(images: AiPart[], question: string, caller: Caller) {
  if (!aiConfigured() || !images.length) return null;
  try {
    const out = await tracked("assistant.image", caller, () =>
      generateJson(
        {
          purpose: "assistant.image", fast: true,
          system:
            "The reader of a Bangladeshi law library attached image(s) to a question. Return `gist`: two to five plain sentences on what the image shows and any legal points it raises (quote key lines, names of acts, section numbers). Return `terms`: 4 to 12 English full-text search words for those legal points (no numbers).",
          input: [{ type: "text", text: `Question: ${question}` }, ...images],
          maxOutputTokens: 2_000,
          thinking: "minimal",
          budgetMs: 20_000,
        },
        imageReadSchema,
      ),
    );
    return { gist: out.value.gist, terms: out.value.terms.replace(/[\d০-৯]+/g, " ").replace(/\s+/g, " ").trim() };
  } catch {
    return null;
  }
}

/** What the API answers with: the sources as before, plus the written answer. */
export type WrittenAnswer = Answer & Omit<Written, "usage">;

export const withWriting = (answer: Answer, written: Written): WrittenAnswer => {
  const { usage: _usage, ...rest } = written;
  return { ...answer, ...rest };
};
