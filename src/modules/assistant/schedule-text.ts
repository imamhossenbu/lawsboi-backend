import { latinDigits } from "../catalogue/shared.js";

// A schedule can run to hundreds of rows (every offence of the Penal Code, every fee), far more than an answer can
// take in. When a provision with a table is too long, the model gets the rows the question is about, under their
// column names and headings, instead of the first pages. "Ditto" is filled in with what it stands for: a row picked
// out of the middle has lost the row above it.

interface Block {
  kind?: string;
  mark?: string;
  text?: string;
  cells?: string[];
  head?: boolean;
}

const DITTO = /^\W*(?:ditto|do\.?|ঐ)\W*$/i;
/** Words that are in every question and every row. */
const COMMON = new Set("the and for are was what which with under from that this act law section code bangladesh how can does not any who when will shall may case punishment offence আইন ধারা কোন কোনো কত কি কী এর এবং জন্য হয় হবে করা করে বা কোম্পানী বাংলাদেশ শাস্তি অপরাধ".split(" "));

const termsOf = (s: string) => new Set((latinDigits(s).toLowerCase().match(/\d+[a-z]*|[a-z]{3,}|[\u0980-\u09ff]{2,}/g) ?? []).filter((w) => !COMMON.has(w)));

/** The question's words and numbers against a block's; a number in the row's first cell is its section or serial. */
function scorer(question: string, blocks: Block[]) {
  const asked = [...termsOf(question)];
  const terms = blocks.map((b) => termsOf(b.text ?? ""));
  const weight = new Map(asked.map((w) => [w, Math.log((blocks.length + 1) / (1 + terms.filter((t) => t.has(w)).length))]));
  return (i: number) => {
    const first = termsOf(blocks[i]!.cells?.[0] ?? blocks[i]!.mark ?? "");
    return asked.reduce((sum, w) => sum + (terms[i]!.has(w) ? weight.get(w)! * (/^\d/.test(w) && first.has(w) ? 4 : 1) : 0), 0);
  };
}

/** The rows with every "Ditto" followed by the entry it repeats. */
function filled(blocks: Block[]): Block[] {
  let above: string[] = [];
  return blocks.map((b) => {
    if (b.kind !== "row" || !b.cells) return b;
    if (b.head || b.cells.length !== above.length) above = b.cells.map(() => "");
    if (b.head) return b;
    const cells = b.cells.map((c, i) => {
      if (DITTO.test(c)) return above[i] ? `${c} (${above[i]})` : c;
      if (c.trim()) above[i] = c.trim();
      return c;
    });
    return { ...b, text: cells.map((c) => c.replace(/\s*\n\s*/g, " ")).filter(Boolean).join(" | ") };
  });
}

const line = (b: Block) => [b.mark, b.text].filter(Boolean).join(" ");

/** The part of a long schedule a question is about, within `max` characters; null when the text is short enough to
 * go in whole, has no table, or nothing in it matches the question. */
export function scheduleExtract(body: unknown, question: string, max: number): string | null {
  if (!Array.isArray(body)) return null;
  const raw = body as Block[];
  if (!raw.some((b) => b.kind === "row") || raw.reduce((n, b) => n + line(b).length + 2, 0) <= max) return null;
  const blocks = filled(raw);
  const score = scorer(question, raw);
  const ranked = blocks
    .map((b, i) => ({ i, s: b.kind === "head" || b.head ? 0 : score(i) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i);
  if (!ranked.length) return null;
  const keep = new Set<number>();
  let used = 0;
  const add = (i: number) => {
    if (i < 0 || keep.has(i)) return;
    keep.add(i);
    used += line(blocks[i]!).length + 8;
  };
  // The schedule's name, then each row that matches with its neighbours, its heading and its column names
  add(0);
  for (const { i } of ranked) {
    if (used + line(blocks[i]!).length > max * 0.6) break;
    let head = i;
    while (head >= 0 && blocks[head]!.kind !== "head") head--;
    let names = i;
    while (names >= 0 && !blocks[names]!.head) names--;
    add(head);
    add(names);
    for (const near of [i, i + 1]) if (near < blocks.length && used + line(blocks[near]!).length < max * 0.9) add(near);
  }
  const order = [...keep].sort((a, b) => a - b);
  return order.map((i, k) => `${k && i !== order[k - 1]! + 1 ? "[…]\n" : ""}${line(blocks[i]!)}`).join("\n\n");
}
