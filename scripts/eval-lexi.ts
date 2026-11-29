import { retrieveWithRag } from "../src/modules/assistant/rag.js";

// Lexi's retrieval check: questions the way readers really write them (English, Bangla, Banglish, shorthand,
// everyday words), each with the provisions or entries a good answer must stand on. Run it after any change to the
// search or its prompts; it calls the model and the embedding API, so it costs a little of the day's quota.
//   npx tsx --env-file=.env scripts/eval-lexi.ts [filter]

interface Case {
  q: string;
  /** No source of these kinds may appear (a Bangladeshi question shouldn't bring international cases). */
  noIntl?: boolean;
  /** Every one of these must be among the sources (a label or title fragment, matched without case). */
  must: string[];
  /** None of these may be among the first three sources. */
  not?: string[];
}

const CASES: Case[] = [
  { q: "Hei, can you give a summary of order 21 of the CPC", must: ["Order XXI, Rule 1"], not: ["Section 21 ·"] },
  { q: "o. 39 r. 1 cpc temporary injunction", must: ["Order XXXIX, Rule 1"] },
  { q: "What does Order XXXIX rule 2 say?", must: ["Order XXXIX, Rule 2"] },
  { q: "section 21 of the CPC", must: ["Section 21 · The Code of Civil Procedure"] },
  { q: "Summaries section 375 of the crpc", must: ["Section 375 · The Code of Criminal Procedure"] },
  { q: "s.302 PC punishment", must: ["Section 302 · The Penal Code"] },
  { q: "Difference between murder & homicide and also refer the section numbers & related case", must: ["Section 299 · The Penal Code", "Section 300 · The Penal Code"] },
  { q: "ডিক্রি জারি কীভাবে হয়", must: ["Order XXI"] },
  { q: "jamin na pele ki korbo", must: ["The Code of Criminal Procedure"], noIntl: true },
  { q: "chori korle ki shasti", must: ["Section 379 · The Penal Code"], noIntl: true },
  { q: "Is torture by police punishable under international law and in Bangladesh?", must: ["Convention against Torture"] },
  { q: "চুরির শাস্তি কী?", must: ["Section 379 · The Penal Code"] },
  { q: "my landlord is throwing me out without notice what can I do", must: [] },
  { q: "injunction kokhon pawa jay", must: ["Order XXXIX"] },
  { q: "art 102 writ jurisdiction high court", must: ["Article 102"] },
  { q: "Hey, give me a summary on VCLT", must: ["Vienna Convention on the Law of Treaties"] },
  { q: "what is res judicata", must: ["Section 11 · The Code of Civil Procedure"] },
  { q: "anticipatory bail in Bangladesh", must: ["Section 498 · The Code of Criminal Procedure"] },
  { q: "dowry demand punishment", must: ["যৌতুক নিরোধ আইন"] },
  { q: "যৌতুকের জন্য নির্যাতন করলে কী শাস্তি", must: ["যৌতুক"] },
  { q: "worker fired without notice compensation", must: ["Labour Act"] },
  { q: "নারী ও শিশু নির্যাতন মামলায় জামিন", must: ["নারী ও শিশু নির্যাতন দমন আইন"] },
];

const filter = process.argv[2]?.toLowerCase();
let passed = 0;
let run = 0;
for (const c of CASES.filter((x) => !filter || x.q.toLowerCase().includes(filter))) {
  run++;
  const t = Date.now();
  const r = await retrieveWithRag(c.q, "all", "en", {});
  const hits = [...r.answer.laws, ...r.answer.cases, ...r.answer.intl].map((h) => (h.kind === "law" ? `${h.label.en} · ${h.context.en}` : `${h.title.en} · ${h.label.en}`));
  const lower = hits.map((h) => h.toLowerCase());
  const missing = c.must.filter((m) => !lower.some((h) => h.includes(m.toLowerCase())));
  const wrong = (c.not ?? []).filter((m) => lower.slice(0, 3).some((h) => h.includes(m.toLowerCase())));
  if (c.noIntl && r.answer.intl.length) wrong.push(`${r.answer.intl.length} international sources`);
  const ok = !missing.length && !wrong.length && hits.length > 0;
  if (ok) passed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${c.q}  (${Date.now() - t} ms)`);
  if (!ok) console.log(`      missing: ${missing.join(", ") || "-"}; wrongly first: ${wrong.join(", ") || "-"}\n      got: ${hits.slice(0, 6).join(" | ") || "(nothing)"}`);
}
console.log(`\n${passed} of ${run} passed`);
