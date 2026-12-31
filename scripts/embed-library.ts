import { PHASES, runIndex, type Phase } from "../src/modules/assistant/indexer.js";

// Builds Lexi's semantic index by hand (the cron tick does a day's worth on its own, see indexer.ts): the phases in
// priority order, or the ones named. Safe to run again: unchanged chunks are skipped.
//   npx tsx --env-file=.env scripts/embed-library.ts [core-sections rules judgments other-sections intl-instruments intl-cases]
//   EMBED_LAWS=penal-code-1860,cpc-1908  only those acts' sections;  EMBED_LIMIT=900  stop after that many;
//   EMBED_PACE_MS=61000  wait before each batch (at most 100 texts and 25,000 tokens, what the free tier allows a minute)

const phases = (process.argv.slice(2).length ? process.argv.slice(2) : PHASES) as Phase[];
const onlyLaws = new Set((process.env.EMBED_LAWS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
const result = await runIndex(phases, {
  ...(process.env.EMBED_LIMIT && { limit: Number(process.env.EMBED_LIMIT) }),
  paceMs: Number(process.env.EMBED_PACE_MS ?? 0),
  onlyLaws,
  prune: !process.argv.slice(2).length && !onlyLaws.size,
});
console.log(result);
