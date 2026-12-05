import { describe, expect, it } from "vitest";
import { findSubject } from "../src/modules/catalogue/aliases.js";

describe("findSubject", () => {
  it("reads a whole subject typed on its own, in English, Bangla or Banglish", () => {
    for (const q of ["land law", "Land Laws", "land", "all land laws", "ভূমি আইন", "ভূমি সংক্রান্ত সকল আইন", "জমির আইন", "jomir ain", "bhumi ain", "bangladesh er jomir ain"]) {
      expect(findSubject(q), q).toBe("land");
    }
  });

  it("leaves a law's own name or a narrower question to the usual search", () => {
    for (const q of ["land acquisition", "land reforms ordinance", "land development tax", "ভূমি উন্নয়ন কর", "penal code", "law", "আইন", ""]) {
      expect(findSubject(q), q).toBeNull();
    }
  });
});
