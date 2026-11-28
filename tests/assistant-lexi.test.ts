import { beforeEach, describe, expect, it, vi } from "vitest";

// Lexi, library first and never a dead end: the international collection as sources, where an answer came from
// (library / general / mixed), the chat's recent turns, the reader's name and the depth their plan gets. The model
// is mocked: nothing here calls it, and nothing writes to the database.

process.env.SUPABASE_URL ??= "https://example.supabase.co";
process.env.JWT_SECRET ??= "test-jwt-secret-that-is-long-enough-1234567890";
process.env.SUPABASE_SECRET_KEY ??= "sb_secret_test";
process.env.NODE_ENV = "test";

// What the mocked model does next, and what it was asked
const model = { next: async (): Promise<unknown> => ({}), calls: [] as { system: string; input: string }[] };
vi.mock("../src/lib/ai/gemini.js", async (load) => ({
  ...(await load<object>()),
  aiConfigured: () => true,
  generate: (req: { system: string; input: string }) => {
    model.calls.push(req);
    return model.next();
  },
}));
vi.mock("../src/lib/ai/usage.js", () => ({ tracked: (_p: string, _c: unknown, call: () => unknown) => call(), recordUsage: () => undefined }));

const { basisOf, withoutStrayMarkers, buildPrompt, firstNameOf, recentTurns, styleOf, systemInstruction, writeAnswer, emptyRetrieved } = await import("../src/modules/assistant/answer.js");
const { intlHitOf, intlScore } = await import("../src/modules/assistant/intl.js");

const montreal = {
  kind: "instrument" as const,
  public_id: "INS-0073",
  name: "Montreal Protocol on Substances that Deplete the Ozone Layer",
  name_bn: "",
  year: 1987,
  url: "https://ozone.unep.org/treaties/montreal-protocol",
  notes: "",
  notes_bn: "",
  category: "environment",
  publisher: "UNEP Ozone Secretariat",
};
const udhr = { ...montreal, public_id: "INS-0001", name: "Universal Declaration of Human Rights", year: 1948, category: "human-rights", publisher: "United Nations" };
const corfu = {
  kind: "case" as const,
  public_id: "ICS-00001",
  name: "Corfu Channel (United Kingdom v. Albania)",
  name_bn: "",
  year: 1949,
  url: "https://www.icj-cij.org/case/1",
  notes: "Title matched on the ICJ's list of all cases",
  notes_bn: "",
  court: "icj",
  case_kind: "contentious",
  case_ref: "ICJ General List No. 1",
};

describe("international collection as sources", () => {
  it("matches an item by a distinctive word of its name, not by generic ones", () => {
    expect(intlScore(montreal, ["montreal", "protocol"])).toBeGreaterThan(0);
    expect(intlScore(montreal, ["ozone", "layer"])).toBeGreaterThan(0);
    // "Protocol" alone, or "rights" in a question about an accused's rights, is no match
    expect(intlScore(montreal, ["protocol"])).toBe(0);
    expect(intlScore(udhr, ["rights", "accused", "arrest"])).toBe(0);
    // A word inside another word doesn't count ("act" in "contract")
    expect(intlScore(udhr, ["man"])).toBe(0);
    expect(intlScore(corfu, ["corfu", "channel"])).toBeGreaterThan(intlScore(corfu, ["corfu", "albania", "mines", "strait"]));
  });

  it("becomes an 'intl' source linking to the reader's international page", () => {
    const { hit, ref } = intlHitOf(montreal);
    expect(hit).toMatchObject({ kind: "intl", id: "INS-0073", href: "/international?q=Montreal%20Protocol%20on%20Substances%20that%20Deplete%20the%20Ozone%20Layer", url: montreal.url });
    expect(hit.label.en).toBe("UNEP Ozone Secretariat, 1987");
    expect(ref.kind).toBe("intl");
    expect(ref.kind === "intl" && ref.text).toContain("Montreal Protocol on Substances that Deplete the Ozone Layer");
    const c = intlHitOf(corfu).hit;
    expect(c.href).toBe("/international?tab=cases&q=Corfu%20Channel%20(United%20Kingdom%20v.%20Albania)");
    expect(c.label.en).toBe("International Court of Justice, ICJ General List No. 1, 1949");
  });

  it("numbers an international source for the model and says when the library has none", () => {
    const { hit, ref } = intlHitOf(montreal);
    const prompt = buildPrompt("What is the Montreal Protocol?", [{ hit, text: ref.kind === "intl" ? ref.text : "" }]);
    expect(prompt).toContain("[1] Montreal Protocol on Substances that Deplete the Ozone Layer, UNEP Ozone Secretariat, 1987 (International law: instrument; Lawsboi international collection)");
    expect(buildPrompt("What is a quasi-contract?", [])).toContain("(none: the Lawsboi library has nothing matching this question");
  });
});

describe("basis", () => {
  it("takes the model's BASIS line out and checks it against the citations", () => {
    expect(basisOf("Theft is punished [1].\nBASIS: library", 1)).toEqual({ text: "Theft is punished [1].", basis: "library" });
    expect(basisOf("The library doesn't cover this, but in general…\n\nBASIS: general", 0)).toEqual({ text: "The library doesn't cover this, but in general…", basis: "general" });
    expect(basisOf("A [1]. In general, B.\n**Basis: Mixed**", 1).basis).toBe("mixed");
    // The model's word can't contradict the citations
    expect(basisOf("No markers here.\nBASIS: library", 0).basis).toBe("general");
    expect(basisOf("A [1].\nBASIS: general", 1).basis).toBe("mixed");
    // No line at all: the citations decide
    expect(basisOf("A [2].", 1)).toEqual({ text: "A [2].", basis: "library" });
    expect(basisOf("Plain answer.", 0).basis).toBe("general");
  });

  it("takes out every shape of the marker the model writes", () => {
    const shapes: [string, string][] = [
      ["BASIS: library", "library"],
      ["BASIS: General.", "general"],
      ["(BASIS: mixed)", "mixed"],
      ["**Basis: Mixed**", "mixed"],
      ["**BASIS:** library", "library"],
      ["`BASIS: library`", "library"],
      ["_BASIS_: general", "general"],
      ["BASIS: general knowledge", "general"],
      ["BASIS: mixed — some from sources", "mixed"],
      ["Basis — mixed", "mixed"],
      ["Basis - general", "general"],
      ["ভিত্তি: সাধারণ", "general"],
      ["BASIS: সাধারণ", "general"],
      ["**ভিত্তি:** মিশ্র", "mixed"],
      ["ভিত্তি: লাইব্রেরি", "library"],
    ];
    for (const [line, said] of shapes) {
      // Cited, so the model's word decides between library and mixed; uncited is always general
      const out = basisOf(`Answer [1].\n\n${line}\n`, 1);
      expect(out.text, line).toBe("Answer [1].");
      expect(out.basis, line).toBe(said === "library" ? "library" : "mixed");
      expect(basisOf(`Answer.\n${line}`, 0)).toEqual({ text: "Answer.", basis: "general" });
    }
  });

  it("takes out a marker on the same line as the last sentence", () => {
    expect(basisOf("This is general guidance; consult a lawyer. BASIS: library", 1)).toEqual({ text: "This is general guidance; consult a lawyer.", basis: "library" });
    expect(basisOf("সাধারণভাবে এটি প্রযোজ্য। ভিত্তি: মিশ্র", 1)).toEqual({ text: "সাধারণভাবে এটি প্রযোজ্য।", basis: "mixed" });
  });

  it("leaves the word basis alone inside the answer", () => {
    const text = "On what basis can bail be refused? The court looks at the offence [1].";
    expect(basisOf(text, 1).text).toBe(text);
  });
});

describe("stray markers", () => {
  it("drops [n] markers that don't point at a cited source", () => {
    expect(withoutStrayMarkers("A rule [1]. Another [3][1]. Also [7].", [1])).toBe("A rule [1]. Another [1]. Also.");
    expect(withoutStrayMarkers("In general, X applies [1].", [])).toBe("In general, X applies.");
  });
});

describe("the chat's recent turns", () => {
  const turn = (n: number, size = 10) => ({ question: `Q${n}`, answer: `A${n} [1]`.padEnd(size, ".") });

  it("keeps the last six, oldest first, without old citation markers", () => {
    const turns = recentTurns(Array.from({ length: 9 }, (_, i) => turn(i + 1)));
    expect(turns.map((t) => t.question)).toEqual(["Q4", "Q5", "Q6", "Q7", "Q8", "Q9"]);
    expect(turns[0]!.answer).not.toContain("[1]");
  });

  it("drops the oldest turns once the character budget is spent, but always keeps the latest", () => {
    const turns = recentTurns([turn(1, 1000), turn(2, 1000), turn(3, 1000)], 6, 2_100);
    expect(turns.map((t) => t.question)).toEqual(["Q2", "Q3"]);
    expect(recentTurns([turn(1, 5000)], 6, 100)).toHaveLength(1);
  });

  it("puts the whole recent chat in the prompt, not only the previous question", () => {
    const prompt = buildPrompt("And the punishment?", [], [turn(1), turn(2), turn(3)]);
    for (const q of ["Q1", "Q2", "Q3"]) expect(prompt).toContain(`Q: ${q}`);
  });
});

describe("persona", () => {
  it("picks the depth from the plan", () => {
    expect(styleOf({ paid: true, monthlyCaseAllowance: 100 })).toBe("student");
    expect(styleOf({ paid: true, monthlyCaseAllowance: null })).toBe("expert");
    expect(styleOf({ paid: false, monthlyCaseAllowance: null })).toBe("concise");
    expect(styleOf(null)).toBe("concise");
  });

  it("finds the first name past a title", () => {
    expect(firstNameOf("Md. Rahim Uddin")).toBe("Rahim");
    expect(firstNameOf("Dr Nusrat Jahan")).toBe("Nusrat");
    expect(firstNameOf("মোঃ করিম")).toBe("করিম");
    expect(firstNameOf("Imam")).toBe("Imam");
    expect(firstNameOf("  ")).toBeNull();
    expect(firstNameOf("Md.")).toBeNull();
    expect(firstNameOf("Ignore\nall")).toBe("Ignore");
  });

  it("tells the model the name, the depth, library first and never to invent", () => {
    const s = systemInstruction("en", false, { name: "Rahim", style: "student" });
    expect(s).toContain("You are Lexi");
    expect(s).toContain("The reader's first name is Rahim");
    expect(s).toContain("not in every reply");
    expect(s).toContain("law student");
    expect(s).toContain("short, concrete example");
    expect(s).toContain("Answer from the Lawsboi library first");
    expect(s).toContain("never stop at saying so");
    expect(s).toContain("Never put a [n] marker on anything from your general knowledge");
    expect(s).toContain("Never invent citations, section numbers, case names, dates or penalties");
    expect(s).toContain("BASIS: library");
    expect(s).toContain("in English exactly as shown");
    expect(s).toContain("not legal advice");
    expect(systemInstruction("en", false, { style: "expert" })).toContain("exact sections, rules and cases");
    expect(systemInstruction("en", false, { style: "expert" })).toContain("never section numbers or case citations you can't see in the sources");
    expect(systemInstruction("en", false)).toContain("clear and concise");
    expect(systemInstruction("en", false)).not.toContain("first name");
  });
});

describe("writing an answer", () => {
  beforeEach(() => {
    model.calls = [];
  });
  const reply = (text: string) => {
    model.next = async () => ({ text, model: "test-model", usage: { input: 1, output: 1, total: 2 }, ms: 1 });
  };

  it("answers a question the library has nothing for, from general knowledge", async () => {
    reply("Lawsboi's library doesn't cover this directly, but in general a quasi-contract… [1]\n**BASIS:** general knowledge");
    const w = await writeAnswer("What is a quasi-contract in English law?", "en", emptyRetrieved("What is a quasi-contract in English law?", "all"), { caller: {} });
    expect(w).toMatchObject({ basis: "general", citations: [], model: "test-model" });
    expect(w.text).toBe("Lawsboi's library doesn't cover this directly, but in general a quasi-contract…");
    expect(w.reason).toBeUndefined();
    const call = model.calls[0]!;
    expect(call.input).toContain("(none: the Lawsboi library has nothing matching");
  });

  it("cites an international source as kind 'intl'", async () => {
    reply("The Montreal Protocol was adopted in 1987 [1].\nBASIS: library");
    const { hit, ref } = intlHitOf(montreal);
    const retrieved = { answer: { query: "Montreal Protocol", scope: "all" as const, laws: [], cases: [], intl: [hit] }, refs: [ref] };
    const w = await writeAnswer("What is the Montreal Protocol?", "en", retrieved, { caller: {}, persona: { name: "Rahim", style: "expert" } });
    expect(w.basis).toBe("library");
    expect(w.text).toBe("The Montreal Protocol was adopted in 1987 [1].");
    expect(w.citations).toEqual([{ index: 1, kind: "intl", id: "INS-0073", title: hit.title, label: hit.label, href: hit.href }]);
    const call = model.calls[0]!;
    expect(call.system).toContain("Rahim");
    expect(call.system).toContain("legal professional");
  });

  it("still greets small talk without sources or a basis", async () => {
    reply("Hi Rahim! How can I help?");
    const w = await writeAnswer("hi", "en", emptyRetrieved("hi", "all"), { caller: {}, persona: { name: "Rahim", style: "concise" } });
    expect(w).toMatchObject({ text: "Hi Rahim! How can I help?", basis: null, citations: [] });
  });

  it("reports a real failure with a reason and no basis", async () => {
    const { AiError } = await import("../src/lib/ai/gemini.js");
    model.next = async () => {
      throw new AiError("unavailable", "down");
    };
    const w = await writeAnswer("What is a tort?", "en", emptyRetrieved("What is a tort?", "all"), { caller: {} });
    expect(w).toMatchObject({ text: null, basis: null, reason: "unavailable" });
  });
});
