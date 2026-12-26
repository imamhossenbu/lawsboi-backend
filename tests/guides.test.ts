import { describe, expect, it } from "vitest";
import { guideOf, guideSlug, reviewerOf, SLUG, type GuideRow } from "../src/modules/guides/shared.js";

const none = { reviewer_name: "", reviewer_name_bn: "", reviewer_title: "", reviewer_title_bn: "" };

describe("reviewerOf", () => {
  it("is nothing without a name, even when a designation was typed", () => {
    expect(reviewerOf(none)).toBeNull();
    expect(reviewerOf({ ...none, reviewer_title: "Advocate" })).toBeNull();
  });
  it("shows a name alone", () => {
    expect(reviewerOf({ ...none, reviewer_name: "A. Rahman" })).toEqual({ name: { en: "A. Rahman", bn: "A. Rahman" }, title: null });
  });
  it("shows both, and falls back to whichever language was filled in", () => {
    expect(reviewerOf({ ...none, reviewer_name_bn: "আ. রহমান", reviewer_title: "Advocate", reviewer_title_bn: "অ্যাডভোকেট" })).toEqual({
      name: { en: "আ. রহমান", bn: "আ. রহমান" },
      title: { en: "Advocate", bn: "অ্যাডভোকেট" },
    });
  });
});

describe("guide addresses", () => {
  it("come from the English title", () => {
    expect(guideSlug("Bail in Bangladesh: how to apply?")).toBe("bail-in-bangladesh-how-to-apply");
    expect(guideSlug("জামিন")).toBe("guide");
    expect(guideSlug(`${"a".repeat(79)} b`)).toMatch(SLUG);
  });
});

describe("guideOf", () => {
  const row = { ...none, public_id: "GDE-00001", slug: "x", title: "T", title_bn: "", summary: "", summary_bn: "", body: "B", body_bn: "ব", category: "land" } as GuideRow;
  it("leaves the body out of lists", () => {
    expect(guideOf(row)).not.toHaveProperty("body");
    expect(guideOf(row, true).body).toEqual({ en: "B", bn: "ব" });
  });
});
