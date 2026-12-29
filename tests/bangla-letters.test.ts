import { describe, expect, it } from "vitest";
import { buildPrompt, languageOf } from "../src/modules/assistant/answer.js";
import { tellingWords, wordPairs } from "../src/modules/assistant/rag.js";
import { REPEALED_BY } from "../src/modules/catalogue/repealed-by.js";
import { findLawAlias } from "../src/modules/catalogue/aliases.js";
import { normalize, parseQuery, sourceLawName, presentLaws, schedulesNamed, sectionLabel, toTsQuery } from "../src/modules/catalogue/shared.js";

// "য়" typed as য + dot (phones, some keyboards) looks the same as the single character the library holds
describe("Bangla letters typed in two parts", () => {
  it("are one word, searched in both spellings", () => {
    expect(normalize("\u09AF\u09BC \u09A1\u09BC \u09A2\u09BC")).toBe("\u09DF \u09DC \u09DD");
    expect(normalize("\u09DF")).toBe("\u09DF");
    expect(toTsQuery(parseQuery("স্থানী\u09AF\u09BC সরকার").words)).toBe("(স্থানী\u09DF:* | স্থানী\u09AF\u09BC:*) & সরকার:*");
  });
});

describe("names held in the code", () => {
  it("are found in either spelling", () => {
    for (const q of ["দেও\u09AF\u09BC\u09BEনি কার্যবিধি", "দেও\u09DF\u09BEনি কার্যবিধি"]) expect(findLawAlias(q)?.slug).toBe("cpc-1908");
    for (const q of ["ইউনি\u09AF\u09BCন পরিষদ আইন", "ইউনি\u09DFন পরিষদ আইন"]) expect(findLawAlias(q)?.slug).toBe("local-government-union-parishad-act-2009");
  });
  it("know the police laws by their short names", () => {
    expect(findLawAlias("dmp ordinance 86")?.slug).toBe("dhaka-metropolitan-police-ordinance-1976");
    expect(findLawAlias("ডিএমপি অধ্যাদেশ")?.slug).toBe("dhaka-metropolitan-police-ordinance-1976");
    expect(findLawAlias("gram adalat")?.slug).toBe("village-courts-act-2006");
  });
});

describe("repealed laws", () => {
  it("say so where they are given as a source", () => {
    expect(sourceLawName({ title: "The Income-tax Ordinance, 1984", title_bn: null, status: "repealed" }).en).toBe("The Income-tax Ordinance, 1984 (repealed)");
    expect(sourceLawName({ title: "The Penal Code, 1860", title_bn: "দণ্ডবিধি, ১৮৬০", status: "in_force" })).toEqual({ en: "The Penal Code, 1860", bn: "দণ্ডবিধি, ১৮৬০" });
  });
  it("leave everyday names to the law in force", () => {
    expect(findLawAlias("family court act")?.slug).toBe("family-courts-act-2023");
    expect(findLawAlias("family courts ordinance 5")?.slug).toBe("family-courts-ordinance-1985");
  });
});

describe("the law in a repealed one's place", () => {
  it("is the one in force now, never another repealed law", () => {
    expect(presentLaws(["family-courts-ordinance-1985", "penal-code-1860"])).toEqual(["family-courts-act-2023"]);
    expect(presentLaws(["digital-security-act-2018", "cyber-security-act-2023"])).toEqual(["cyber-protection-act-2026"]);
    expect(presentLaws(["family-courts-act-2023", "penal-code-1860"])).toEqual(["family-courts-act-2023"]);
    for (const next of Object.values(REPEALED_BY)) expect(REPEALED_BY[next]).toBeUndefined();
  });
});

describe("the language of an answer", () => {
  it("is Bangla for a Banglish question and English for an English one", () => {
    expect(languageOf("juya khelar shasti ki?", "en")).toBe("bn");
    expect(languageOf("What is the punishment for gambling?", "bn")).toBe("en");
  });
});

describe("the words that tell an act apart", () => {
  it("leaves out the ones every act has", () => {
    expect(tellingWords("Human Trafficking Prevention and Suppression Act")).toEqual(["Human", "Trafficking", "Prevention", "Suppression"]);
  });
});

describe("an act looked for by a question's own words", () => {
  it("drops the Bangla case endings", () => {
    expect(wordPairs("মানব পাচারের শাস্তি কী?")).toEqual([["মানব", "পাচার"], ["পাচার", "শাস্তি"]]);
  });
});

describe("a long section in the prompt", () => {
  it("keeps the rows at the end of its table, and says when something is left out", () => {
    const hit = { kind: "law", label: { en: "Section 36" }, context: { en: "The Narcotics Control Act, 2018" } } as never;
    expect(buildPrompt("q", [{ hit, text: `${"a".repeat(15_000)}LAST ROW` }])).toContain("LAST ROW");
    expect(buildPrompt("q", [{ hit, text: "a".repeat(30_000) }])).toContain("not shown");
  });
});

describe("an act's schedules", () => {
  it("are named, not numbered like sections", () => {
    expect(sectionLabel("s1")).toEqual({ en: "First Schedule", bn: "প্রথম তপশিল" });
    expect(sectionLabel("36").en).toBe("Section 36");
  });
  it("come with the section that speaks of them", () => {
    expect(schedulesNamed("প্রথম তপশিলের ‘ক’ শ্রেণির ৫ নং ক্রমিকভুক্ত", ["s1", "s2"])).toEqual(["s1"]);
    expect(schedulesNamed("drugs listed in the Second Schedule", ["s1", "s2"])).toEqual(["s2"]);
    expect(schedulesNamed("তপশিলে উল্লিখিত মাদকদ্রব্য", ["s1", "s2"])).toEqual(["s1", "s2"]);
    expect(schedulesNamed("Whoever commits theft", ["s1"])).toEqual([]);
  });
});
