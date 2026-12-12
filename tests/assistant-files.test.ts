import { describe, expect, it } from "vitest";

process.env.SUPABASE_URL ??= "https://example.supabase.co";
process.env.JWT_SECRET ??= "test-jwt-secret-that-is-long-enough-1234567890";
process.env.SUPABASE_SECRET_KEY ??= "sb_secret_test";
process.env.NODE_ENV = "test";

const { answerDocx, answerPdf, blocksOf, fileRequest, spansOf } = await import("../src/modules/assistant/files.js");
const { systemInstruction } = await import("../src/modules/assistant/answer.js");

describe("asking Lexi for a file", () => {
  it("hears a request for the last answer as a file, in English, Banglish and Bangla", () => {
    expect(fileRequest("word file a deo")).toEqual({ format: "docx", only: true });
    expect(fileRequest("eta pdf kore dao")).toEqual({ format: "pdf", only: true });
    expect(fileRequest("PDF দিন")).toEqual({ format: "pdf", only: true });
    expect(fileRequest("উত্তরটা ওয়ার্ড ফাইলে দাও")).toEqual({ format: "docx", only: true });
    expect(fileRequest("draft ta docx e dao")).toEqual({ format: "docx", only: true });
  });

  it("answers a question asked as a file as a document, not as a file of the last answer", () => {
    expect(fileRequest("একটি জায়গা জমি সংক্রান্ত মামলার ড্রাফট word file এ দাও")).toEqual({ format: "docx", only: false });
    expect(fileRequest("make a legal notice for unpaid rent as a word document")).toEqual({ format: "docx", only: false });
    expect(fileRequest("give me the pdf of section 302")).toEqual({ format: "pdf", only: false });
  });

  it("leaves questions that only mention a word alone", () => {
    expect(fileRequest("What does the word murder mean in section 300?")).toBeNull();
    expect(fileRequest("hello")).toBeNull();
  });

  it("tells the model it can give files", () => {
    expect(systemInstruction("bn", false)).toMatch(/never tell a reader you can't make, send or attach a Word, PDF/);
  });
});

describe("the file's contents", () => {
  const md = [
    "# বিজ্ঞ সিনিয়র সহকারী জজ আদালত, [জেলা]",
    "",
    "বাদী নালিশী জমির **মালিক** [1] ও দখলদার {{case: Abdul Kader v. Rahim, 45 DLR (AD) 12}}।",
    "",
    "> নালিশী তফসিল: দাগ নং [ ]",
    "",
    "| বিষয় | বিবরণ |",
    "|---|---|",
    "| মূল্যমান | [টাকা] |",
    "",
    "১. প্রথম কথা",
    "- দ্বিতীয় কথা",
    "",
    "বাদীর স্বাক্ষর: ____________",
  ].join("\n");

  it("reads headings, paragraphs, quotes, tables and lists, without source markers", () => {
    const blocks = blocksOf(md);
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "paragraph", "quote", "table", "item", "item", "paragraph"]);
    const para = blocks[1]!;
    expect(para.kind === "paragraph" && para.spans).toEqual([
      { text: "বাদী নালিশী জমির " },
      { text: "মালিক", bold: true },
      { text: " ও দখলদার Abdul Kader v. Rahim, 45 DLR (AD) 12।" },
    ]);
    const table = blocks[3]!;
    expect(table.kind === "table" && table.rows.length).toBe(1);
  });

  it("keeps a signature line of underscores", () => {
    expect(spansOf("স্বাক্ষর: ____________")).toEqual([{ text: "স্বাক্ষর: ____________" }]);
  });

  it("sets it as a Word file and a PDF, titled by its own heading", async () => {
    const f = { question: "জমির মামলার ড্রাফট", markdown: md, lang: "bn" as const, at: "2026-12-12T08:00:00Z" };
    const docx = await answerDocx(f);
    expect(docx.name).toBe("বিজ্ঞ সিনিয়র সহকারী জজ আদালত, [জেলা]");
    expect(docx.bytes.subarray(0, 2).toString()).toBe("PK");
    const pdf = await answerPdf(f);
    expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
