import { describe, expect, it } from "vitest";
import { callUsd, costOf, groupBy } from "../src/lib/ai/cost.js";

const row = (o: Partial<Parameters<typeof callUsd>[0]> = {}) => ({ at: "2026-12-20T00:00:00Z", model: "gemini-3.6-flash", input_tokens: 1_000_000, output_tokens: 1_000_000, total_tokens: 2_000_000, ...o });

describe("what an AI call costs", () => {
  it("uses the price of the day", () => {
    expect(callUsd(row())).toBeCloseTo(4.5);
    expect(callUsd(row({ at: "2027-01-02T00:00:00Z" }))).toBeCloseTo(9);
    expect(callUsd(row({ model: "gemini-3.5-flash-lite" }))).toBeCloseTo(2.8);
  });

  it("bills thinking tokens as output", () => {
    expect(callUsd(row({ output_tokens: 500_000 }))).toBeCloseTo(4.5);
  });

  it("counts a failed call as free and an unknown model as unpriced", () => {
    const failed = row({ model: null, input_tokens: 0, output_tokens: 0, total_tokens: 0 });
    expect(callUsd(failed)).toBe(0);
    expect(callUsd(row({ model: "other" }))).toBeNull();
    expect(costOf([row(), failed, row({ model: "other" })])).toMatchObject({ usd: 4.5, calls: 3, unpriced: 1 });
  });

  it("leaves rows without a key out of the groups", () => {
    expect([...groupBy([{ k: "a" }, { k: null }, { k: "a" }], (r) => r.k)]).toEqual([["a", [{ k: "a" }, { k: "a" }]]]);
  });
});
