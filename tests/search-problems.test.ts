import { describe, expect, it } from "vitest";
import { findProblem, PROBLEMS } from "../src/modules/search/problems.js";
import { takeModelCall } from "../src/lib/ai/allowance.js";
import { draftOf } from "../src/modules/drafts/templates.js";
import { isProblemLike } from "../src/modules/search/understand.js";

const id = (q: string) => findProblem(q)?.id ?? null;

describe("findProblem", () => {
  it.each([
    ["ভাড়াটিয়াকে উঠিয়ে দিতে কত দিনের নোটিশ লাগে", "eviction"],
    ["bariwala amake ber kore dite chay", "eviction"],
    ["my landlord is throwing me out", "eviction"],
    ["vara dey na ki korbo", "rent-unpaid"],
    ["jomi dokhol hole ki korbo", "land-grabbed"],
    ["জমি দখল করে নিয়েছে কী করব", "land-grabbed"],
    ["denmohor mamla koto diner moddhe", "dower"],
    ["my husband left me and does not pay maintenance", "maintenance"],
    ["cheque bounce hoyeche", "cheque"],
    ["চেক ডিজঅনার হলে মামলা", "cheque"],
    ["my boss fired me without notice", "fired"],
    ["chakri theke ber kore diyeche", "fired"],
    ["jamin er abedon high court", "bail"],
    ["police warrant chara dhore niye geche", "arrest"],
    ["thana gd nicche na", "police-refuse"],
    ["fb te chobi charar humki dicche", "blackmail"],
    ["dhar deya taka ferot dey na", "money-owed"],
    ["doctor er vul chikitsay amar baba mara gese", "medical"],
    ["beton dey na 3 mash", "wages"],
    ["স্বামী মারধর করে কী করব", "domestic-violence"],
  ])("reads %s as %s", (q, want) => expect(id(q)).toBe(want));

  it("reads ড় and য় the same however they are typed", () => {
    const q = "ভাড়া দেয় না";
    expect(id(q.normalize("NFD"))).toBe("rent-unpaid");
    expect(id(q.replace(/\u09a1\u09bc/g, "\u09dc").replace(/\u09af\u09bc/g, "\u09df"))).toBe("rent-unpaid");
  });

  it.each(["section 302 penal code", "abdul karim vs the state", "constitution of bangladesh", "res judicata", "company registration rules", "land law", "bariwala current line kete dise"])("leaves %s to the ordinary search", (q) =>
    expect(id(q)).toBeNull(),
  );

  it("has unique ids and something to show for each", () => {
    expect(new Set(PROBLEMS.map((p) => p.id)).size).toBe(PROBLEMS.length);
    for (const p of PROBLEMS) expect(p.provisions.length && p.terms.length && p.label.bn, p.id).toBeTruthy();
    for (const p of PROBLEMS) if (p.draft) expect(draftOf(p.draft), p.id).not.toBeNull();
  });
});

describe("isProblemLike", () => {
  it("is for sentences, not names, citations or provisions", () => {
    expect(isProblemLike("bariwala current line kete dise")).toBe(true);
    expect(isProblemLike("প্রতিবেশী দেয়াল তুলে রাস্তা বন্ধ করেছে")).toBe(true);
    for (const q of ["murder", "land law", "the penal code 1860", "section 302 of the penal code", "Abdul Karim vs The State", "44 DLR (AD) 219"]) expect(isProblemLike(q), q).toBe(false);
  });
});

describe("takeModelCall", () => {
  it("stops one visitor without stopping the next, and forgets after the window", () => {
    const now = 1_000_000_000_000;
    let n = 0;
    while (takeModelCall("a", now)) n += 1;
    expect(n).toBe(15);
    expect(takeModelCall("b", now)).toBe(true);
    expect(takeModelCall("a", now + 11 * 60_000)).toBe(true);
  });
});
