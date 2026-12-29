import { describe, expect, it } from "vitest";
import { lawPdf } from "../src/lib/pdf/law.js";
import { scheduleExtract } from "../src/modules/assistant/schedule-text.js";

const row = (...cells: string[]) => ({ kind: "row", cells, text: cells.filter(Boolean).join(" | ") });
const filler = Array.from({ length: 300 }, (_, i) => row(`${600 + i}.`, `Some other offence of number ${i}`, "Ditto", "Ditto"));
const schedule = [
  { kind: "head", text: "SCHEDULE II" },
  { ...row("Section", "Offence", "Bail", "Court"), head: true },
  ...filler.slice(0, 150),
  { kind: "head", text: "Of Hurt" },
  row("323.", "Voluntarily causing hurt.", "Bailable", "Any Magistrate"),
  row("324.", "Voluntarily causing hurt by dangerous weapons.", "Ditto", "Ditto"),
  ...filler.slice(150),
];

describe("a long schedule for Lexi", () => {
  it("picks the row the question names, with its heading, column names and what Ditto stands for", () => {
    const text = scheduleExtract(schedule, "Is section 324 of the Penal Code bailable?", 6_000)!;
    expect(text).toContain("Voluntarily causing hurt by dangerous weapons. | Ditto (Bailable) | Ditto (Any Magistrate)");
    expect(text).toContain("Of Hurt");
    expect(text).toContain("Section | Offence | Bail | Court");
    expect(text.length).toBeLessThan(6_000);
  });

  it("reads Bangla digits in the question", () => {
    expect(scheduleExtract(schedule, "৩২৪ ধারা কি জামিনযোগ্য?", 6_000)).toContain("324.");
  });

  it("leaves a short text, a text without a table and a question with no match alone", () => {
    expect(scheduleExtract(schedule.slice(0, 5), "324", 6_000)).toBeNull();
    expect(scheduleExtract([{ kind: "para", text: "x".repeat(9_000) }], "324", 6_000)).toBeNull();
    expect(scheduleExtract(schedule, "zebra crossing", 6_000)).toBeNull();
  });
});

describe("a schedule in the PDF", () => {
  it("draws headings and tables, a row taller than a page included", async () => {
    const t = (s: string) => ({ en: s, bn: s });
    const law = { slug: "x", title: t("The Test Act, 1990"), actNo: t("Act I of 1990"), year: 1990, status: "in-force", unit: "sections" } as never;
    const body = [...schedule.slice(0, 40), row("1.", "শব্দ ".repeat(4_000), "Bailable", "Court")];
    const text = { longTitle: "", preamble: "", date: "", parts: [{ id: "schedules", title: t("Schedules"), sections: [{ n: "s1", title: t("Schedule"), body, footnotes: [] }] }] } as never;
    const { bytes } = await lawPdf(law, text, "en");
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(5_000);
  });
});
