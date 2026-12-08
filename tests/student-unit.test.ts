import { describe, expect, it } from "vitest";
import { isUniversityEmail, nameMatches } from "../src/modules/billing/student.js";

describe("student verification helpers", () => {
  it("tells a university email", () => {
    for (const ok of ["a@du.ac.bd", "b@northsouth.edu", "c@diu.edu.bd", "d@g.bracu.ac.bd", "e@ox.ac.uk"]) expect(isUniversityEmail(ok)).toBe(true);
    for (const no of ["a@gmail.com", "b@education.com", "c@edu.example.com", "d@acme.bd"]) expect(isUniversityEmail(no)).toBe(false);
  });
  it("matches the account name loosely", () => {
    const p = { name: "Md. Rahim  Uddin", name_bn: "রহিম উদ্দিন" };
    expect(nameMatches("md rahim uddin", p)).toBe(true);
    expect(nameMatches("রহিম উদ্দিন", p)).toBe(true);
    expect(nameMatches("Karim Uddin", p)).toBe(false);
    expect(nameMatches("", p)).toBe(false);
  });
});
