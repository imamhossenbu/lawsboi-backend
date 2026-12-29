import { describe, expect, it } from "vitest";
import { draftFile, fillDraft } from "../src/modules/drafts/service.js";
import { DRAFTS, draftOf, fieldsOf } from "../src/modules/drafts/templates.js";

describe("the templates", () => {
  it.each(DRAFTS.map((d) => [d.id, d] as const))("%s uses every field it asks for, and asks for every field it uses", (_, d) => {
    const asked = fieldsOf(d).map((f) => f.id);
    const used = new Set([...d.body.matchAll(/\{\{\??(\w+)\}\}/g)].map((m) => m[1]!));
    expect(new Set(asked).size).toBe(asked.length);
    expect([...used].sort()).toEqual([...asked].sort());
    // An optional field may only stand in a line that goes with it
    for (const f of fieldsOf(d).filter((x) => x.optional)) for (const part of d.body.split("\n\n")) if (part.includes(`{{${f.id}}}`)) expect(part.startsWith(`{{?${f.id}}}`), f.id).toBe(true);
    expect(d.notes.length).toBeGreaterThan(0);
  });
});

describe("fillDraft", () => {
  const d = draftOf("money-demand-notice")!;
  it("puts the values in, brackets what is missing and drops empty optional lines", () => {
    const text = fillDraft(d, { from_name: "মোঃ করিম", amount: "৫০,০০০ টাকা" });
    expect(text).toContain("**মোঃ করিম**");
    expect(text).toContain("আমার ৫০,০০০ টাকা পাওনা");
    expect(text).toContain("[ঠিকানা]");
    expect(text).not.toContain("পিতা/স্বামী");
    expect(text).not.toContain("{{");
  });
  it("keeps a value on its line and to one full stop", () => {
    const text = fillDraft(d, { proof: "রসিদ।\n\n# শিরোনাম | **x**।" });
    expect(text).toContain("রসিদ। # শিরোনাম / x।\n\n");
    expect(text).not.toContain("।।");
  });
});

describe("draftFile", () => {
  it.each(["docx", "pdf"] as const)("makes a %s of every template", async (format) => {
    for (const d of DRAFTS) {
      const { bytes } = await draftFile(d, {}, format);
      expect(bytes.subarray(0, 2).toString(), d.id).toBe(format === "pdf" ? "%P" : "PK");
    }
  });
});
