import { describe, expect, it } from "vitest";
import { findLawAlias } from "../src/modules/catalogue/aliases.js";
import { normalize, parseQuery, toTsQuery } from "../src/modules/catalogue/shared.js";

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
