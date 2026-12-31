import { env } from "../../config/env.js";

// What the model calls in ai_usage cost, at Google's paid price per million tokens (ai.google.dev/gemini-api/docs/pricing,
// read 2026-12-31). On the free tier Google bills nothing, so this is what the same use costs on a paid key. Embeddings
// aren't in ai_usage and aren't counted.

interface Price {
  input: number;
  /** Thinking tokens are billed as output. */
  output: number;
  /** The price holds for calls before this moment; the last one has none. */
  until?: string;
}

const PRICES: Record<string, Price[]> = {
  "gemini-3.6-flash": [
    { input: 0.75, output: 3.75, until: "2027-01-01T00:00:00Z" },
    { input: 1.5, output: 7.5 },
  ],
  "gemini-3.5-flash-lite": [{ input: 0.3, output: 2.5 }],
};

export interface UsageTokens {
  at: string;
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
}

/** One call in US dollars: 0 for a call that used nothing, null when the model's price isn't known. */
export function callUsd(row: UsageTokens): number | null {
  if (!row.total_tokens && !row.input_tokens && !row.output_tokens) return 0;
  const prices = row.model ? PRICES[row.model] : undefined;
  if (!prices) return null;
  const at = Date.parse(row.at);
  const price = prices.find((p) => !p.until || at < Date.parse(p.until))!;
  // The total holds the thinking tokens the output count leaves out
  const output = Math.max(row.output_tokens, row.total_tokens - row.input_tokens);
  return (row.input_tokens * price.input + output * price.output) / 1_000_000;
}

export interface Cost {
  /** Taka, to four decimals: one answer costs a fraction of a taka. */
  taka: number;
  usd: number;
  calls: number;
  tokens: number;
  /** Calls whose model has no known price; they aren't in the money. */
  unpriced: number;
}

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

export function costOf(rows: UsageTokens[]): Cost {
  let usd = 0;
  let tokens = 0;
  let unpriced = 0;
  for (const r of rows) {
    const c = callUsd(r);
    if (c === null) unpriced++;
    else usd += c;
    tokens += r.total_tokens;
  }
  return { taka: round(usd * env.USD_BDT_RATE, 4), usd: round(usd, 6), calls: rows.length, tokens, unpriced };
}

/** Rows gathered under a key ("2026-12", a purpose, a user id). */
export function groupBy<T>(rows: T[], key: (row: T) => string | null): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    if (k === null) continue;
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }
  return groups;
}
