import { describe, expect, it } from "vitest";

process.env.SUPABASE_URL ??= "https://example.supabase.co";
process.env.JWT_SECRET ??= "test-jwt-secret-that-is-long-enough-1234567890";
process.env.SUPABASE_SECRET_KEY ??= "sb_secret_test";
process.env.NODE_ENV = "test";

const { buildPrompt, citedIndexes, isAboutLawsboi, isSmallTalk, languageOf, normaliseMarkers, systemInstruction } = await import("../src/modules/assistant/answer.js");
const { anyWordsQuery } = await import("../src/modules/assistant/service.js");

const hit = (kind: "law" | "case", label: string) => ({
  kind,
  id: label,
  title: { en: "Theft", bn: "চুরি" },
  label: { en: label, bn: label },
  context: { en: "The Penal Code, 1860", bn: "দণ্ডবিধি, ১৮৬০" },
  snippet: { en: "…", bn: "…" },
  href: "/bd/laws/penal-code-1860/section-379",
});

describe("assistant answers", () => {
  it("answers in the language the question is written in, whatever the site's", () => {
    expect(languageOf("চুরির শাস্তি কী?", "en")).toBe("bn");
    expect(languageOf("What is theft?", "bn")).toBe("en");
    expect(languageOf("What is theft?", "en")).toBe("en");
  });

  it("numbers the sources with where they come from", () => {
    const prompt = buildPrompt("What is theft?", [
      { hit: hit("law", "Section 379"), text: "Whoever commits theft shall be punished…" },
      { hit: hit("case", "19 SCOB [2024] AD 1"), text: "The appellant…" },
    ]);
    expect(prompt).toContain("Question: What is theft?");
    expect(prompt).toContain("[1] Section 379, The Penal Code, 1860\nWhoever commits theft");
    expect(prompt).toContain("[2] Theft, 19 SCOB [2024] AD 1");
  });

  it("keeps only real citation markers, Bangla digits included, in first-use order", () => {
    expect(citedIndexes("A [2]. B [1][2]. C [৩]. D [9].", 3)).toEqual([2, 1, 3]);
    expect(normaliseMarkers("দেখুন [১] ও [২]")).toBe("দেখুন [1] ও [2]");
  });

  it("tells the model to answer from the library first and in the reader's language", () => {
    const s = systemInstruction("bn", false);
    expect(s).toContain("Answer from the Lawsboi library first");
    expect(s).toContain("Bangla");
    expect(s).toContain("not legal advice");
    expect(systemInstruction("en", true)).toContain("two or three sentences");
  });

  it("joins model search terms with OR", () => {
    expect(anyWordsQuery(["dower", "divorce", "wife"])).toBe("dower:* | divorce:* | wife:*");
  });

  it("writes listed and Bangla markers as separate Latin ones", () => {
    expect(normaliseMarkers("দেখুন [১, ৩]")).toBe("দেখুন [1][3]");
    expect(normaliseMarkers("see [2, 4] and [Act]")).toBe("see [2][4] and [Act]");
  });

  it("tells small talk from a question", () => {
    for (const q of ["hi", "Hello!", "thanks", "ধন্যবাদ", "কেমন আছেন?", "who are you?"]) expect(isSmallTalk(q)).toBe(true);
    for (const q of ["hi, what is section 9 of the CPC?", "bail for theft", "চুরির শাস্তি কী?"]) expect(isSmallTalk(q)).toBe(false);
  });

  it("tells questions about Lawsboi's plans from legal ones", () => {
    expect(isAboutLawsboi("What plans does Lawsboi offer?")).toBe(true);
    expect(isAboutLawsboi("রিসার্চার প্ল্যানে কী কী পাওয়া যায়?")).toBe(true);
    expect(isAboutLawsboi("What is the court fee for a suit under the Court-fees Act?")).toBe(false);
    expect(isAboutLawsboi("What is the punishment for theft?")).toBe(false);
  });
});

describe("the answer's language", () => {
  it("follows the question, not the site", () => {
    expect(languageOf("What is the punishment for theft?", "bn")).toBe("en");
    expect(languageOf("চুরির শাস্তি কী?", "en")).toBe("bn");
    expect(languageOf("amar nam e mamla hoyeche, ki korbo", "en")).toBe("bn");
  });
  it("obeys an outright request and keeps the chat's language for a wordless follow-up", () => {
    expect(languageOf("give me in english", "bn")).toBe("en");
    expect(languageOf("বাংলায় বলো", "en")).toBe("bn");
    expect(languageOf("explain the same in bangla please", "en")).toBe("bn");
    expect(languageOf("?", "en", [{ lang: "bn" }])).toBe("bn");
    expect(languageOf("???", "bn", [])).toBe("bn");
  });
});

describe("provisions the reader names", async () => {
  const { numbersIn, ordersIn } = await import("../src/modules/assistant/rag.js");
  it("tells an Order from a section", () => {
    expect(ordersIn("give a summary of order 21 of the CPC")).toEqual(["XXI"]);
    expect(numbersIn("give a summary of order 21 of the CPC")).toEqual([]);
    expect(ordersIn("What does Order XXXIX rule 1 say?")).toEqual(["XXXIX"]);
    expect(numbersIn("What does Order XXXIX rule 1 say?")).toEqual([]);
    expect(numbersIn("Summaries section 375 of the crpc")).toEqual(["375"]);
    expect(ordersIn("আদেশ ৩৯ এর বিধি ১")).toEqual(["XXXIX"]);
  });
});
