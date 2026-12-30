import { describe, expect, it } from "vitest";
import { cite, listMarkdown, plain, unstopped, type CaseSource, type LawSource } from "../src/modules/citations/format.js";
import { refOf } from "../src/modules/citations/service.js";

const site = "https://lawsboi.com";
const scob: CaseSource = { kind: "case", title: "Dr. Zubaida Rahman v. The State & anr", citation: "17 SCOB [2023] AD 54", caseNo: "Criminal Petition for Leave to Appeal No. 516 of 2017", court: "AD", date: "2022-04-13", author: "Md. Nuruzzaman, J", path: "/bd/cases/17-scob-2023-ad-54" };
const site1: CaseSource = { kind: "case", title: "Md. Hosen v. The State", citation: "Criminal Appeal No. 4823 of 2018 (HCD)", caseNo: "Criminal Appeal No. 4823 of 2018", court: "HCD", date: "2024-06-10", author: null, path: "/bd/cases/x" };
const penal = (n?: string): LawSource => ({
  kind: "law",
  title: { en: "The Penal Code, 1860", bn: "দণ্ডবিধি, ১৮৬০" },
  actNo: { en: "Act No. XLV of 1860", bn: "১৮৬০ সনের ৪৫ নং আইন" },
  provision: n ? { kind: "section", n, label: { en: `Section ${n}`, bn: "ধারা ৩০২" }, title: { en: "Punishment for murder", bn: "খুনের শাস্তি" } } : null,
  path: `/bd/laws/penal-code-1860${n ? `/section-${n}` : ""}`,
});

describe("a judgment's citation", () => {
  it("goes by the bulletin when it is reported there", () => {
    expect(cite(scob, "court", "en", site)).toBe("Dr. Zubaida Rahman v. The State & anr, 17 SCOB [2023] AD 54");
    expect(cite(scob, "academic", "bn", site)).toBe("*Dr Zubaida Rahman v The State & anr* 17 SCOB [2023] AD 54");
  });
  it("goes by its number, court and date when it isn't", () => {
    expect(cite(site1, "court", "en", site)).toBe("Md. Hosen v. The State, Criminal Appeal No. 4823 of 2018 (High Court Division), judgment dated 10.06.2024");
    expect(cite(site1, "court", "bn", site)).toBe("Md. Hosen v. The State, Criminal Appeal No. 4823 of 2018 (হাইকোর্ট বিভাগ), রায়ের তারিখ ১০.০৬.২০২৪");
    expect(cite(site1, "academic", "en", site)).toBe("*Md Hosen v The State*, Criminal Appeal No 4823 of 2018 (High Court Division, 10 June 2024)");
  });
  it("never invents a date or the parties", () => {
    expect(cite({ ...site1, date: null }, "court", "en", site)).toBe("Md. Hosen v. The State, Criminal Appeal No. 4823 of 2018 (High Court Division)");
    expect(cite({ ...site1, date: null }, "academic", "en", site)).toMatch(/\(High Court Division\)$/);
    expect(cite({ ...scob, title: "" }, "court", "en", site)).toBe("Criminal Petition for Leave to Appeal No. 516 of 2017, 17 SCOB [2023] AD 54");
    expect(cite({ ...scob, title: "", caseNo: "" }, "court", "en", site)).toBe("17 SCOB [2023] AD 54");
    expect(cite({ ...scob, title: "", caseNo: "" }, "academic", "en", site)).toBe("17 SCOB [2023] AD 54");
  });
  it("tidies a judge's name as some reports print it", () => {
    expect(cite({ ...scob, author: "Md. Rezaul Hasan,, J." }, "full", "en", site)).toContain("per Md. Rezaul Hasan, J. https");
    expect(cite({ ...scob, title: "" }, "academic", "en", site)).toBe("Criminal Petition for Leave to Appeal No 516 of 2017, 17 SCOB [2023] AD 54");
  });
  it("gives everything on record in the full form", () => {
    expect(cite(scob, "full", "en", site)).toBe(
      "Dr. Zubaida Rahman v. The State & anr, 17 SCOB [2023] AD 54, Criminal Petition for Leave to Appeal No. 516 of 2017, Supreme Court of Bangladesh, Appellate Division, judgment dated 13 April 2022, per Md. Nuruzzaman, J. https://lawsboi.com/bd/cases/17-scob-2023-ad-54",
    );
    expect(cite(scob, "full", "bn", site)).toContain("https://lawsboi.com/bn/bd/cases/");
  });
});

describe("a law's citation", () => {
  it("names the law and the section", () => {
    expect(cite(penal("302"), "court", "en", site)).toBe("The Penal Code, 1860, section 302");
    expect(cite(penal("302"), "court", "bn", site)).toBe("দণ্ডবিধি, ১৮৬০, ধারা ৩০২");
    expect(cite(penal("302"), "academic", "bn", site)).toBe("Penal Code 1860, s 302");
    expect(cite(penal(), "academic", "en", site)).toBe("Penal Code 1860");
    expect(cite(penal("302"), "full", "en", site)).toBe("The Penal Code, 1860 (Act No. XLV of 1860), section 302 (Punishment for murder). https://lawsboi.com/bd/laws/penal-code-1860/section-302");
    expect(cite(penal("302"), "full", "bn", site)).toBe("দণ্ডবিধি, ১৮৬০ (১৮৬০ সনের ৪৫ নং আইন), ধারা ৩০২ (খুনের শাস্তি). https://lawsboi.com/bn/bd/laws/penal-code-1860/section-302");
  });
});

it("drops the full stops of abbreviations without joining words", () => {
  expect(unstopped("Md.Anarul Islam v. The State")).toBe("Md Anarul Islam v The State");
  expect(unstopped("S.M. Emdadul Hoque & A.K.M. Ali v. X Ltd.")).toBe("SM Emdadul Hoque & AKM Ali v X Ltd");
  expect(unstopped("Vessel M.V. S. Atlantic")).toBe("Vessel MV S Atlantic");
});

it("lists judgments and laws under their own headings, numbered in the reader's language", () => {
  const md = listMarkdown([scob, penal("302"), site1], "academic", "en", site);
  expect(md).toContain("# Table of citations\n\n## Cases\n\n1. *Dr");
  expect(md).toContain("\n2. *Md Hosen");
  expect(md).toContain("## Legislation\n\n1. Penal Code 1860, s 302");
  expect(listMarkdown([scob], "court", "bn", site)).toBe("# উদ্ধৃতি তালিকা\n\n১. Dr. Zubaida Rahman v. The State & anr, 17 SCOB [2023] AD 54");
  expect(plain("*A v B* 1")).toBe("A v B 1");
});

describe("refOf", () => {
  it("reads public and dashboard pages", () => {
    expect(refOf("/bd/cases/14-scob-2020-hcd-222")).toEqual({ kind: "case", slug: "14-scob-2020-hcd-222" });
    expect(refOf("/dashboard/laws/cpc-1908")).toEqual({ kind: "law", slug: "cpc-1908" });
    expect(refOf("/bd/laws/cpc-1908/text")).toEqual({ kind: "law", slug: "cpc-1908" });
    expect(refOf("/dashboard/laws/cpc-1908/section-10A")).toEqual({ kind: "law", slug: "cpc-1908", part: { kind: "section", n: "10A" } });
    expect(refOf("/dashboard/acts/cpc-1908/sections/10")).toEqual({ kind: "law", slug: "cpc-1908", part: { kind: "section", n: "10" } });
    expect(refOf("/bd/laws/cpc-1908/order-39")).toEqual({ kind: "law", slug: "cpc-1908", part: { kind: "order", n: "39" } });
  });
  it("refuses anything else", () => {
    for (const p of ["/dashboard/assistant", "https://x.com/bd/cases/a", "/bd/cases/../x", "/bd/cases/a/b", ""]) expect(refOf(p), p).toBeNull();
  });
});
