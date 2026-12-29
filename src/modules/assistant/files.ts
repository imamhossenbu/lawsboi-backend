import { AlignmentType, BorderStyle, Document, Footer, Header, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import type { Response } from "express";
import { aiConfigured, generate } from "../../lib/ai/gemini.js";
import { tracked, type Caller } from "../../lib/ai/usage.js";
import { colors, Pdf, type Lang } from "../../lib/pdf/document.js";

// Lexi's answers as files. A reader who asks for a Word file or a PDF ("word file a dao", "PDF দিন") gets the document
// the model writes for it: the draft, letter or note itself, laid out as a document, not the chat around it. The
// model writes it in markdown; this file reads that markdown and sets it in Word (docx) or PDF with the site's fonts,
// colours and logo, so Bangla always comes out right whichever model wrote it.

export type FileFormat = "docx" | "pdf";

/* -------------------------------------------------------------- the asking */

// "word file", "docx", "MS Word", "word e dao", "in word", "ওয়ার্ড"
const WORD = /\bdocx?\b|\bms[\s-]*word\b|\bword\s*(?:file|format|document|doc|copy|version|e|a|ey|te|ta|kore)\b|\bin(?:to)?\s+(?:a\s+)?word\b|ওয়ার্ড|ওয়াড|ওর্য়াড/i;
const PDF = /\bpdf\b|পিডিএফ/i;
const FILE = /\bfiles?\b|ফাইল/i;
// Asking for it: give, make, send, download… in English, Banglish and Bangla
const ASK =
  /\b(?:dao|deo|dau|daw|dio|din|den|dite|diba|diben|chai|lagbe|banai|banao|banaw|banie|baniye|banay|make|give|send|create|generate|download|convert|export|need|want|prepare)\b|দাও|দিন|দেন|দেও|দিবে|দিবেন|দেবেন|চাই|লাগবে|বানা|তৈরি|ডাউনলোড|পাঠা|কর(?:ে|ো|ুন)/i;

// What's left of "eta word file a deo" once the asking is taken out: nothing, so it is about the last answer
const FILLER =
  /\b(?:the|a|an|this|that|it|its|me|my|please|pls|plz|of|to|in|into|as|for|answer|reply|above|previous|last|ta|eta|ota|ei|oi|ai|e|a|er|amake|amar|akta|ekta|uttor|uttorta|answerta|draft|draftta|ke|ki|ki?\s*bhai|vai|bhai|format|version|copy|kore|file|files|word|docx?|ms|pdf)\b|টা|টি|এটা|ওটা|এই|ওই|আমাকে|আমার|একটা|একটি|এর|উত্তর|উত্তরটা|ফরম্যাটে|ফরম্যাট|কপি|করে|ফাইল|ফাইলে|ওয়ার্ড|পিডিএফ|প্লিজ|দয়া করে/gi;

/** Whether the message asks for the answer as a file, which format, and whether that is all it asks (`only`: make
 * a file of the last answer) or it asks a question too (answer it as a document). Null when it asks for no file. */
export function fileRequest(question: string): { format: FileFormat; only: boolean } | null {
  const word = WORD.test(question);
  const pdf = PDF.test(question);
  if (!word && !pdf && !(FILE.test(question) && ASK.test(question))) return null;
  // A bare "word" or "PDF" in a long question about something else isn't a request for a file
  if (!ASK.test(question) && !FILE.test(question) && question.length > 60) return null;
  const format: FileFormat = pdf && !word ? "pdf" : "docx";
  const rest = question.replace(ASK, " ").replace(FILLER, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  // "section 302 er pdf" names something else: answer it as a document instead
  const left = rest.split(/\s+/).filter((w) => w.length > 1);
  return { format, only: left.length <= 1 && !/\p{N}/u.test(rest) };
}

const FORMAT_NAME: Record<FileFormat, string> = { docx: "Word", pdf: "PDF" };

/** What the model is told when the reader wants the answer as a file. */
export const documentNote = (format: FileFormat) =>
  [
    `The reader wants this as a ${FORMAT_NAME[format]} file they can download, print and use: Lawsboi turns your reply into that file, with a download button under it.`,
    "So write the document itself, complete and ready to use, not an answer about it: for a draft (a plaint, petition, application, legal notice, agreement, affidavit, deed, letter) the whole draft as it would be filed or sent, laid out the way lawyers in Bangladesh write it: the court or addressee at the top, the parties, the numbered facts, the grounds, the prayer, the verification and the signature lines. For notes, summaries or comparisons, a clean study note with headings.",
    "Leave blanks in square brackets for what you don't know, such as [বাদীর নাম], [ঠিকানা], [তারিখ], [দাগ নং], and never invent names, numbers or dates.",
    "Don't put [n] source markers inside a draft: name the act and section in words where the draft relies on it. Don't open with a greeting or close with chat; at most one short line at the very end on what to check before using it.",
    "Use markdown the file can carry: # for the document's title, ### for its parts, **bold**, numbered and bulleted lists, and tables only where a table belongs.",
    "Never say you can't make or send a file: the file is made from what you write.",
  ].join(" ");

/** A line for the normal answer's instructions: Lexi can give files, so it should never say otherwise. */
export const FILES_ABILITY =
  "Readers can download any of your answers as a Word or PDF file (buttons under each answer); never tell a reader you can't make, send or attach a Word, PDF or other file.";

/** The reply shown in the chat when the reader asked for the last answer as a file. */
export const fileReady = (format: FileFormat, lang: Lang) =>
  lang === "bn"
    ? `আপনার ${format === "pdf" ? "PDF" : "Word"} ফাইল তৈরি হয়েছে। নিচের বোতাম থেকে ডাউনলোড করুন।`
    : `Your ${FORMAT_NAME[format]} file is ready. Download it with the button below.`;

/** The reply when the reader asked for a file but there is nothing yet to put in it. */
export const fileOfWhat = (format: FileFormat, lang: Lang) =>
  lang === "bn"
    ? `কোন বিষয়ের ${format === "pdf" ? "PDF" : "Word"} ফাইল চান, লিখে দিন। যেমন: "জমি দখলের মামলার আরজির ড্রাফট Word ফাইলে দাও"।`
    : `Tell me what the ${FORMAT_NAME[format]} file should hold, for example: "a draft legal notice for unpaid rent as a Word file".`;

/** The document the model makes from an answer already given: the draft or note in it, without the chat. Falls
 * back to the answer itself when the model can't be reached. */
export async function documentFromAnswer(question: string, answer: string, format: FileFormat, lang: Lang, caller: Caller): Promise<string> {
  if (!aiConfigured()) return answer;
  try {
    const out = await tracked("assistant.document", caller, () =>
      generate({
        purpose: "assistant.document",
        system: [
          "You are Lexi, Lawsboi's AI legal assistant for the law of Bangladesh.",
          documentNote(format),
          "You are given a question the reader asked and the answer they got. Turn that answer into the document they want. If the answer contains a draft (a plaint, petition, application, notice, letter, agreement, deed or affidavit), the file is that draft alone, complete and cleaned up, starting with its own title: leave out everything around it, such as the introduction, the table of provisions, the explanations, the summary and the tips. If it holds no draft, the whole answer as a tidy note with a title. Keep its substance, language and details; don't add new law. Drop [n] markers.",
          `Write in ${lang === "bn" ? "Bangla (Bengali script); act names, section numbers and citations may stay in Latin letters" : "English"}.`,
        ].join("\n"),
        input: `Question: ${question}\n\nAnswer:\n${answer}`,
        maxOutputTokens: 9_000,
        thinking: "minimal",
        budgetMs: 40_000,
      }),
    );
    return out.text.trim() || answer;
  } catch {
    return answer;
  }
}

/* -------------------------------------------------------------- markdown */

export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export type Block =
  | { kind: "heading"; level: 1 | 2 | 3; spans: Span[] }
  | { kind: "paragraph"; spans: Span[] }
  | { kind: "quote"; spans: Span[] }
  | { kind: "item"; ordered: boolean; mark: string; depth: number; spans: Span[] }
  | { kind: "table"; header: Span[][]; rows: Span[][][] }
  | { kind: "rule" };

/** Text the file shouldn't carry: source markers, "{{case: …}}" wrappers, links' addresses. */
export function cleanInline(text: string) {
  return text
    .replace(/\{\{\s*case\s*:\s*([^}]+)\}\}/gi, "$1")
    .replace(/\s*\[[0-9০-৯]{1,2}\](?!\()/g, "")
    .replace(/!?\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/`([^`]+)`/g, "$1");
}

/** "**bold** and *italic*" as styled pieces. */
export function spansOf(raw: string): Span[] {
  const text = cleanInline(raw);
  const out: Span[] = [];
  // Asterisks, or a pair of underscores around a word; a blank line to sign on ("________") stays as it is
  const re = /(\*\*\*)(.+?)\1|(\*\*|(?<![_\w])__(?=[^_\s]))(.+?)(?:\*\*|(?<=[^_\s])__(?![_\w]))|(\*)(?=\S)(.+?)(?<=\S)\5/g;
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > at) out.push({ text: text.slice(at, m.index) });
    if (m[2]) out.push({ text: m[2], bold: true, italic: true });
    else if (m[4]) out.push({ text: m[4], bold: true });
    else out.push({ text: m[6]!, italic: true });
    at = m.index! + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out.filter((s) => s.text);
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => spansOf(c.trim()));

/** The model's markdown as blocks: headings, paragraphs, quotes, list items, tables and rules. */
export function blocksOf(markdown: string): Block[] {
  const lines = markdown.replace(/\r/g, "").split("\n");
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: "paragraph", spans: spansOf(para.join(" ")) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flush();
      const level = Math.min(heading[1]!.length, 3) as 1 | 2 | 3;
      out.push({ kind: "heading", level, spans: spansOf(heading[2]!.replace(/[*_]{2}/g, "")) });
      continue;
    }
    if (/^([-*_])(\s*\1){2,}$/.test(trimmed)) {
      flush();
      out.push({ kind: "rule" });
      continue;
    }
    if (trimmed.startsWith("|") && /^\|?\s*:?-{2,}/.test(lines[i + 1]?.trim() ?? "")) {
      flush();
      const header = cells(trimmed);
      const rows: Span[][][] = [];
      i += 2;
      while (i < lines.length && lines[i]!.trim().startsWith("|")) rows.push(cells(lines[i++]!));
      i--;
      out.push({ kind: "table", header, rows });
      continue;
    }
    if (trimmed.startsWith(">")) {
      flush();
      out.push({ kind: "quote", spans: spansOf(trimmed.replace(/^>+\s?/, "")) });
      continue;
    }
    const item = /^(\s*)([-*+]|\d{1,3}[.)]|[০-৯]{1,3}[.)])\s+(.*)$/.exec(line);
    if (item) {
      flush();
      const ordered = /\d|[০-৯]/.test(item[2]!);
      out.push({ kind: "item", ordered, mark: ordered ? item[2]!.replace(")", ".") : "•", depth: Math.min(Math.floor(item[1]!.length / 2), 3), spans: spansOf(item[3]!) });
      continue;
    }
    para.push(trimmed);
  }
  flush();
  return out;
}

/** The document's title: the heading it opens with, else the question. */
function titleOf(blocks: Block[], question: string) {
  const first = blocks[0];
  return (first?.kind === "heading" ? first.spans.map((s) => s.text).join("") : question).trim().slice(0, 140) || "Lawsboi";
}

export interface AnswerFile {
  question: string;
  markdown: string;
  lang: Lang;
  /** When it was answered. */
  at: string;
  /** A document to sign and send, not one of Lexi's answers: no logo, no "prepared with" line, black headings. */
  plain?: boolean;
}

const words = {
  en: {
    tagline: "Bare Act · Case Laws · Bangladesh",
    by: "Prepared with Lexi, Lawsboi's AI legal assistant",
    footer: "Lawsboi · AI-generated general guidance, not legal advice. Check the law and have a lawyer review before you use it.",
    asked: "Question",
  },
  bn: {
    tagline: "বেয়ার অ্যাক্ট · মামলার রায় · বাংলাদেশ",
    by: "Lawsboi-এর এআই আইনি সহকারী Lexi-র সাহায্যে তৈরি",
    footer: "Lawsboi · এআই-তৈরি সাধারণ নির্দেশনা, আইনি পরামর্শ নয়। ব্যবহারের আগে আইন যাচাই করুন ও আইনজীবীকে দেখিয়ে নিন।",
    asked: "প্রশ্ন",
  },
} as const;

const dateOf = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" }).format(new Date(iso));

/* -------------------------------------------------------------- Word */

// Word picks the complex-script font for Bangla: Nirmala UI ships with Windows and Microsoft Office on Mac; Times New
// Roman for Latin text, as the site's laws and judgments use
const FONT = { ascii: "Times New Roman", hAnsi: "Times New Roman", cs: "Nirmala UI", eastAsia: "Times New Roman" };
const hex = (c: string) => c.replace("#", "").toUpperCase();

const runsOf = (spans: Span[], o: { size?: number; color?: string; bold?: boolean } = {}) =>
  spans.map(
    (s) =>
      new TextRun({
        text: s.text,
        bold: o.bold || s.bold,
        boldComplexScript: o.bold || s.bold,
        italics: s.italic,
        italicsComplexScript: s.italic,
        font: FONT,
        ...(o.size && { size: o.size, sizeComplexScript: o.size }),
        ...(o.color && { color: hex(o.color) }),
      }),
  );

const thin = { style: BorderStyle.SINGLE, size: 4, color: hex(colors.line) };

function docxBlocks(blocks: Block[], ink: string = colors.primary): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  for (const b of blocks) {
    if (b.kind === "heading") {
      const size = b.level === 1 ? 34 : b.level === 2 ? 28 : 25;
      out.push(new Paragraph({ children: runsOf(b.spans, { size, color: ink, bold: true }), spacing: { before: b.level === 1 ? 120 : 280, after: 120 }, keepNext: true, ...(b.level === 1 && { alignment: AlignmentType.CENTER }) }));
    } else if (b.kind === "paragraph") {
      out.push(new Paragraph({ children: runsOf(b.spans), spacing: { after: 140, line: 300 }, alignment: AlignmentType.JUSTIFIED }));
    } else if (b.kind === "quote") {
      out.push(
        new Paragraph({
          children: runsOf(b.spans, { color: colors.ink }),
          indent: { left: 360 },
          spacing: { after: 140, line: 300 },
          border: { left: { style: BorderStyle.SINGLE, size: 18, color: hex(colors.gold), space: 8 } },
          shading: { type: ShadingType.CLEAR, color: "auto", fill: hex(colors.goldSoft) },
        }),
      );
    } else if (b.kind === "item") {
      const indent = 360 + b.depth * 360;
      out.push(new Paragraph({ children: [new TextRun({ text: `${b.mark}\t`, font: FONT, bold: b.ordered }), ...runsOf(b.spans)], indent: { left: indent, hanging: 300 }, tabStops: [{ type: "left", position: indent }], spacing: { after: 80, line: 290 } }));
    } else if (b.kind === "rule") {
      out.push(new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: hex(colors.line), space: 1 } }, spacing: { after: 160 } }));
    } else {
      const width = Math.max(b.header.length, ...b.rows.map((r) => r.length));
      const row = (cellsOf: Span[][], head: boolean) =>
        new TableRow({
          tableHeader: head,
          children: Array.from({ length: width }, (_, i) =>
            new TableCell({
              children: [new Paragraph({ children: runsOf(cellsOf[i] ?? [], { size: 21, bold: head, ...(head && { color: ink }) }), spacing: { before: 40, after: 40 } })],
              ...(head && { shading: { type: ShadingType.CLEAR, color: "auto", fill: hex(colors.primarySoft) } }),
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
            }),
          ),
        });
      out.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: { top: thin, bottom: thin, left: thin, right: thin, insideHorizontal: thin, insideVertical: thin },
          rows: [row(b.header, true), ...b.rows.map((r) => row(r, false))],
        }),
        new Paragraph({ children: [], spacing: { after: 120 } }),
      );
    }
  }
  return out;
}

export async function answerDocx(f: AnswerFile): Promise<{ bytes: Buffer; name: string }> {
  const w = words[f.lang];
  const blocks = blocksOf(f.markdown);
  const title = titleOf(blocks, f.question);
  // No title of its own: the question leads the document
  const lead = blocks[0]?.kind === "heading" ? [] : [new Paragraph({ children: runsOf([{ text: title }], { size: 32, bold: true, color: colors.primary }), spacing: { after: 160 } })];
  const doc = new Document({
    creator: "Lawsboi",
    title,
    description: f.plain ? title : w.by,
    styles: { default: { document: { run: { font: FONT, size: 23, sizeComplexScript: 23, color: hex(colors.ink) } } } },
    sections: [
      {
        properties: { page: { margin: { top: 1300, bottom: 1200, left: 1250, right: 1250 } } },
        ...(!f.plain && { headers: {
          default: new Header({
            children: [
              new Paragraph({
                children: [
                  new TextRun({ text: "laws", bold: true, color: hex(colors.primary), size: 26, font: FONT }),
                  new TextRun({ text: "boi", bold: true, color: hex(colors.gold), size: 26, font: FONT }),
                  new TextRun({ text: `   ${w.tagline}`, color: hex(colors.subtle), size: 16, sizeComplexScript: 16, font: FONT }),
                ],
                border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: hex(colors.line), space: 4 } },
              }),
            ],
          }),
        } }),
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  ...(f.plain ? [] : [new TextRun({ text: `${w.footer}  ·  `, color: hex(colors.subtle), size: 15, sizeComplexScript: 15, font: FONT })]),
                  new TextRun({ children: [PageNumber.CURRENT], color: hex(colors.subtle), size: 15, font: FONT }),
                ],
              }),
            ],
          }),
        },
        // The title (its own, or the question), the "prepared with Lexi" line, then the rest
        children: f.plain ? docxBlocks(blocks, colors.ink) : [
          ...(lead.length ? lead : docxBlocks(blocks.slice(0, 1))),
          new Paragraph({ children: runsOf([{ text: `${w.by} · ${dateOf(f.at, f.lang)}` }], { size: 17, color: colors.muted }), spacing: { after: 240 }, ...(!lead.length && blocks[0]?.kind === "heading" && blocks[0].level === 1 && { alignment: AlignmentType.CENTER }) }),
          ...docxBlocks(lead.length ? blocks : blocks.slice(1)),
        ],
      },
    ],
  });
  return { bytes: Buffer.from(await Packer.toBuffer(doc)), name: title };
}

/* -------------------------------------------------------------- PDF */

export async function answerPdf(f: AnswerFile): Promise<{ bytes: Buffer; name: string }> {
  const w = words[f.lang];
  const blocks = blocksOf(f.markdown);
  const title = titleOf(blocks, f.question);
  const pdf = new Pdf({ lang: f.lang, title, head: f.plain ? title : `Lawsboi · ${title}` });
  const strong = f.plain ? colors.ink : colors.primary;
  if (!f.plain) pdf.brand(w.tagline);
  const own = blocks[0]?.kind === "heading" ? blocks[0] : null;
  if (own) pdf.rich(own.spans, { size: own.level === 1 ? 16 : 14, bold: true, color: strong, align: own.level === 1 ? "center" : "left", after: 3 });
  else pdf.write(title, { size: 17, bold: true, color: strong, after: 4 });
  if (f.plain) pdf.space(10);
  else pdf.write(`${w.by} · ${dateOf(f.at, f.lang)}`, { size: 8.5, color: colors.muted, align: own?.level === 1 ? "center" : "left", after: 14 });

  for (const b of own ? blocks.slice(1) : blocks) {
    if (b.kind === "heading") {
      pdf.ensure(48);
      if (b.level === 1) pdf.rich(b.spans, { size: 16, bold: true, color: strong, align: "center", after: 8 });
      else pdf.space(6).rich(b.spans, { size: b.level === 2 ? 13.5 : 12, bold: true, color: strong, after: 5 });
    } else if (b.kind === "paragraph") {
      // A paragraph opening with a Latin "(" or "1." would leave that alone at the foot of a page
      pdf.ensure(30).rich(b.spans, { size: 10.5, align: "justify", after: 7 });
    } else if (b.kind === "quote") {
      pdf.ensure(30);
      const top = pdf.doc.y;
      pdf.rich(b.spans, { size: 10.5, x: pdf.left + 14, after: 0 });
      pdf.doc.moveTo(pdf.left + 3, top).lineTo(pdf.left + 3, pdf.doc.y).lineWidth(2).strokeColor(colors.gold).stroke();
      pdf.space(8);
    } else if (b.kind === "item") {
      const x = pdf.left + 6 + b.depth * 16;
      pdf.ensure(22);
      const y = pdf.doc.y;
      pdf.write(b.mark, { x, y, size: 10.5, bold: b.ordered, width: 22 });
      pdf.doc.y = y;
      pdf.rich(b.spans, { size: 10.5, x: x + 20, y, after: 4 });
    } else if (b.kind === "rule") {
      pdf.rule();
    } else {
      tablePdf(pdf, b);
    }
  }
  return { bytes: await pdf.finish(f.plain ? "" : w.footer), name: title };
}

/** A table as ruled rows, the columns sharing the width, the header shaded. */
function tablePdf(pdf: Pdf, t: Extract<Block, { kind: "table" }>) {
  const n = Math.max(t.header.length, ...t.rows.map((r) => r.length), 1);
  const colW = pdf.width / n;
  const pad = 5;
  const drawRow = (row: Span[][], head: boolean) => {
    pdf.ensure(40);
    const top = pdf.doc.y;
    // Measure first: the row is as tall as its tallest cell
    let bottom = top;
    for (let i = 0; i < n; i++) {
      pdf.doc.y = top + pad;
      pdf.rich(row[i] ?? [], { size: 9.5, bold: head, x: pdf.left + i * colW + pad, width: colW - pad * 2, color: head ? colors.primary : colors.ink, measureOnly: true });
      bottom = Math.max(bottom, pdf.doc.y + pad);
    }
    if (bottom > pdf.bottom) {
      pdf.doc.addPage();
      return drawRow(row, head);
    }
    const y0 = top;
    if (head) pdf.doc.rect(pdf.left, y0, pdf.width, bottom - y0).fill(colors.primarySoft);
    for (let i = 0; i < n; i++) {
      pdf.doc.y = y0 + pad;
      pdf.rich(row[i] ?? [], { size: 9.5, bold: head, x: pdf.left + i * colW + pad, y: y0 + pad, width: colW - pad * 2, color: head ? colors.primary : colors.ink });
    }
    pdf.doc.rect(pdf.left, y0, pdf.width, bottom - y0).lineWidth(0.6).strokeColor(colors.line).stroke();
    for (let i = 1; i < n; i++) pdf.doc.moveTo(pdf.left + i * colW, y0).lineTo(pdf.left + i * colW, bottom).lineWidth(0.6).strokeColor(colors.line).stroke();
    pdf.doc.y = bottom;
    pdf.doc.x = pdf.left;
  };
  drawRow(t.header, true);
  for (const r of t.rows) drawRow(r, false);
  pdf.space(10);
}

/* -------------------------------------------------------------- sending */

export const MIME: Record<FileFormat, string> = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", pdf: "application/pdf" };

/** Sends a made file as a download, its name in ASCII for old browsers and in full for the rest. */
export function sendFile(res: Response, made: { bytes: Buffer; name: string }, format: FileFormat) {
  const base = made.name.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Lawsboi";
  const ascii = base.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, "-").replace(/^-+|-+$/g, "") || "Lawsboi-Lexi";
  res.setHeader("Content-Type", MIME[format]);
  res.setHeader("Content-Length", String(made.bytes.length));
  res.setHeader("Content-Disposition", `attachment; filename="${ascii}.${format}"; filename*=UTF-8''${encodeURIComponent(`${base}.${format}`)}`);
  res.setHeader("Cache-Control", "private, no-store");
  res.end(made.bytes);
}
