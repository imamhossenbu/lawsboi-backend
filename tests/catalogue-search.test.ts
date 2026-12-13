import { describe, expect, it } from "vitest";
import { orderIdOf } from "../src/modules/catalogue/editorial.js";
import { editDistance, findIntlAlias, findLawAlias, findTopic } from "../src/modules/catalogue/aliases.js";
import { clip, latinDigits, parseQuery, sectionLabel, toTsQuery } from "../src/modules/catalogue/shared.js";
import { slugify } from "../src/modules/admin/catalogue/schemas.js";

describe("query parsing", () => {
  it("names a section in English and Bangla", () => {
    expect(parseQuery("section 151").numbers).toEqual(["151"]);
    expect(parseQuery("ধারা ১৫১ কী বলে").numbers).toEqual(["151"]);
    expect(parseQuery("ধারা ১৫১ কী বলে").words).toEqual(["কী", "বলে"]);
  });

  it("names an Order and a Rule", () => {
    expect(parseQuery("order 39 rule 1").numbers).toEqual(["39.1"]);
    expect(parseQuery("o.39 r.1 injunction").numbers).toEqual(["39.1"]);
    expect(parseQuery("Order XXXIX").numbers).toEqual(["o:xxxix"]);
    expect(parseQuery("order 39").numbers).toEqual(["o:39"]);
    expect(parseQuery("o 39 r 1").numbers).toEqual(["39.1"]);
    expect(parseQuery("o39r1").numbers).toEqual(["39.1"]);
    expect(parseQuery("আদেশ ৩৯ বিধি ১").numbers).toEqual(["39.1"]);
  });

  it("takes a short number beside a law's name for a section, and leaves a year alone", () => {
    expect(parseQuery("299 penal code")).toEqual({ numbers: ["299"], words: ["penal", "code"] });
    expect(parseQuery("limitation act 5")).toEqual({ numbers: ["5"], words: ["limitation", "act"] });
    expect(parseQuery("evidence act 1872")).toEqual({ numbers: [], words: ["evidence", "act", "1872"] });
    expect(parseQuery("561a crpc").numbers).toEqual(["561a"]);
  });

  it("treats a bare number as a provision, not a word", () => {
    expect(parseQuery("144")).toEqual({ numbers: ["144"], words: [] });
    expect(parseQuery("১৪৪")).toEqual({ numbers: ["144"], words: [] });
  });

  it("keeps the words around a named provision", () => {
    const { numbers, words } = parseQuery("section 9 civil suits barred");
    expect(numbers).toEqual(["9"]);
    expect(words).toEqual(["civil", "suits", "barred"]);
  });
});

describe("law names readers use", () => {
  it("finds a law by abbreviation, Bangla name or Banglish, and keeps the rest", () => {
    expect(findLawAlias("302 pc")).toMatchObject({ slug: "penal-code-1860", rest: "302" });
    expect(findLawAlias("Cr.P.C. 144")).toMatchObject({ slug: "crpc-1898", rest: "144" });
    expect(findLawAlias("ফৌজদারি কার্যবিধি ৪৯৮")).toMatchObject({ slug: "crpc-1898", rest: "498" });
    expect(findLawAlias("দণ্ডবিধির ৩০২ ধারা")).toMatchObject({ slug: "penal-code-1860", rest: "302 ধারা" });
    expect(findLawAlias("সংবিধানের অনুচ্ছেদ ২৭")?.slug).toBe("constitution-1972");
    expect(findLawAlias("nari o shishu 9")).toMatchObject({ slug: "women-and-children-repression-prevention-act-2000", rest: "9" });
    expect(findLawAlias("evidence act 45")).toMatchObject({ slug: "evidence-act-1872", rest: "45" });
  });
  it("matches abbreviations only as whole words", () => {
    expect(findLawAlias("pcr test")).toBeNull();
    expect(findLawAlias("bail")).toBeNull();
  });
  it("forgives a slip only in a word the laws don't use", () => {
    expect(findLawAlias("pennal code 302", new Set(["pennal"]))).toMatchObject({ slug: "penal-code-1860", rest: "302", corrected: true });
    expect(findLawAlias("pennal code 302")).toBeNull();
    expect(findLawAlias("panel of arbitrators")).toBeNull();
    expect(editDistance("contrcat", "contract")).toBe(1);
    expect(editDistance("power", "dower")).toBe(1);
  });
  it("reads a subject as the provisions a lawyer would open", () => {
    expect(findTopic("murder")?.[0]).toEqual({ slug: "penal-code-1860", n: "302" });
    expect(findTopic("আগাম জামিন")?.[0]).toEqual({ slug: "crpc-1898", n: "498" });
    expect(findTopic("rejection of plaint")?.[0]).toEqual({ slug: "cpc-1908", n: "7.11" });
    expect(findTopic("power of attorney")).toBeNull();
    expect(findTopic("murdar")).toBeNull();
    expect(findTopic("murdar", new Set(["murdar"]))?.[0]).toEqual({ slug: "penal-code-1860", n: "302" });
    expect(findTopic("what is the punishment for murder under the penal code")).toBeNull();
  });
  it("knows the short names of treaties", () => {
    expect(findIntlAlias("udhr")).toContain("universal");
    expect(findIntlAlias("iccpr article 14")).toContain("political");
    expect(findIntlAlias("penal code")).toBeNull();
  });
});

describe("tsquery", () => {
  it("ANDs the words and prefixes the longer ones", () => {
    expect(toTsQuery(["temporary", "injunction", "of"])).toBe("temporary:* & injunction:* & of");
  });
  it("drops symbols and gives null for nothing", () => {
    expect(toTsQuery(["(a)", "!"])).toBeNull();
    expect(toTsQuery(["সাক্ষ্য"])).toBe("সাক্ষ্য:*");
  });
});

describe("helpers", () => {
  it("converts Bangla digits", () => expect(latinDigits("১৯০৮ ধারা ৩")).toBe("1908 ধারা 3"));
  it("labels provisions in both languages", () => {
    expect(sectionLabel("151")).toEqual({ en: "Section 151", bn: "ধারা ১৫১" });
    expect(sectionLabel("102", "articles")).toEqual({ en: "Article 102", bn: "অনুচ্ছেদ ১০২" });
  });
  it("clips on a word boundary", () => expect(clip("one two three four", 9)).toBe("one two…"));
  it("turns romans into order ids", () => {
    expect(orderIdOf("XXXIX")).toBe("39");
    expect(orderIdOf("XXVIIA")).toBe("27A");
    expect(orderIdOf("LI")).toBe("51");
  });
  it("makes slugs the way the catalogue names laws", () => {
    expect(slugify("The Evidence Act, 1872", 1872)).toBe("evidence-act-1872");
    expect(slugify("Digital Security Act", 2018)).toBe("digital-security-act-2018");
  });
});
