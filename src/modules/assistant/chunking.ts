// How the library is cut into chunks for Lexi's semantic search, and how a chunk's text is read back from its
// source. The same rules build the index (scripts/embed-library.ts) and serve the answers (rag.ts), so a chunk's
// span always points at the text that was embedded.

export type ChunkKind = "section" | "rule" | "judgment" | "intl_instrument" | "intl_case";

export interface Chunk {
  part: number;
  /** Character offsets into the source text (paragraph indexes for a judgment). */
  from: number;
  to: number;
  text: string;
}

/** About this many characters per chunk; a paragraph longer than the ceiling is cut at a sentence end. */
export const CHUNK_TARGET = 1_500;
export const CHUNK_CEILING = 2_200;
/** An international case's judgment runs to megabytes; only its opening is embedded (the facts, the law, the holding
 * are usually there) so the index stays small. */
export const INTL_CASE_CHARS = 24_000;

const blocksText = (body: unknown) =>
  Array.isArray(body) ? (body as { mark?: string; text?: string }[]).map((b) => [b.mark, b.text].filter(Boolean).join(" ")).join("\n\n") : typeof body === "string" ? body : "";

/** A provision's text as embedded and as shown to the model: its heading line, then the body blocks. */
export const provisionText = (body: unknown) => blocksText(body);

/** Splits a text into chunks of about CHUNK_TARGET characters at paragraph breaks, with character spans. */
export function chunkText(text: string): Chunk[] {
  const out: Chunk[] = [];
  if (!text.trim()) return out;
  // Paragraph boundaries, with their offsets in the original text
  const paras: { from: number; to: number }[] = [];
  const re = /\n\s*\n/g;
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > at) paras.push({ from: at, to: m.index! });
    at = m.index! + m[0].length;
  }
  if (at < text.length) paras.push({ from: at, to: text.length });
  // A paragraph past the ceiling is cut at sentence ends
  const pieces: { from: number; to: number }[] = [];
  for (const p of paras) {
    if (p.to - p.from <= CHUNK_CEILING) {
      pieces.push(p);
      continue;
    }
    let start = p.from;
    while (start < p.to) {
      let end = Math.min(p.to, start + CHUNK_TARGET);
      if (end < p.to) {
        const slice = text.slice(start, end);
        const cut = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("।"), slice.lastIndexOf("; "));
        if (cut > CHUNK_TARGET * 0.4) end = start + cut + 1;
      }
      pieces.push({ from: start, to: end });
      start = end;
    }
  }
  // Pieces are packed into chunks up to the target size
  let cur: { from: number; to: number } | null = null;
  const flush = () => {
    if (cur && text.slice(cur.from, cur.to).trim()) out.push({ part: out.length, from: cur.from, to: cur.to, text: text.slice(cur.from, cur.to).trim() });
    cur = null;
  };
  for (const p of pieces) {
    if (!cur) cur = { ...p };
    else if (p.to - cur.from <= CHUNK_TARGET) cur.to = p.to;
    else {
      flush();
      cur = { ...p };
    }
  }
  flush();
  return out;
}

/** A judgment's paragraphs packed into chunks of about CHUNK_TARGET characters; spans are paragraph indexes. */
export function chunkParagraphs(paragraphs: string[]): Chunk[] {
  const out: Chunk[] = [];
  let from = 0;
  let size = 0;
  for (let i = 0; i < paragraphs.length; i++) {
    const len = paragraphs[i]!.length + 2;
    if (size && size + len > CHUNK_TARGET) {
      out.push({ part: out.length, from, to: i, text: paragraphs.slice(from, i).join("\n\n") });
      from = i;
      size = 0;
    }
    size += len;
  }
  if (from < paragraphs.length) out.push({ part: out.length, from, to: paragraphs.length, text: paragraphs.slice(from).join("\n\n") });
  // A single paragraph longer than the ceiling (a long quotation) still becomes one chunk; the embedder cuts it
  return out.filter((c) => c.text.trim());
}

/** The text that is embedded for a chunk: its source's title line, then the chunk. */
export const embeddedText = (title: string, text: string) => `${title}\n\n${text}`;

/** A chunk's reference string: "law|n" for a section, "law|order|n" for a rule, a slug or public id otherwise. */
export const sectionRef = (lawSlug: string, n: string) => `${lawSlug}|${n}`;
export const ruleRef = (lawSlug: string, orderN: string, n: string) => `${lawSlug}|${orderN}|${n}`;
