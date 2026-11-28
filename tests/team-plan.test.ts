import { beforeAll, describe, expect, it } from "vitest";
import { loadEnv } from "./billing.helpers.js";

// The team plan is inactive until rollout, so the public listing hides it: read the rows straight from the db.
describe("team plan migration", () => {
  let db: typeof import("../src/lib/supabase.js").db;
  beforeAll(async () => {
    loadEnv();
    ({ db } = await import("../src/lib/supabase.js"));
  });

  it("has the team plan row, hidden until rollout", async () => {
    const { data, error } = await db.from("plans").select("*").eq("id", "team").single();
    expect(error).toBeNull();
    expect(data).toMatchObject({
      kind: "team",
      price_monthly: 249,
      price_yearly: null,
      daily_questions: 50,
      daily_pdfs: 5,
      monthly_case_allowance: null,
      active: false,
    });
    expect((data!.features as unknown[]).length).toBeGreaterThan(0);
    for (const f of data!.features as { en: string; bn: string }[]) {
      expect(f.en).toBeTruthy();
      expect(f.bn).toBeTruthy();
    }
  });

  it("has richer feature lines on pro", async () => {
    const { data } = await db.from("plans").select("features").eq("id", "pro").single();
    expect((data!.features as unknown[]).length).toBeGreaterThanOrEqual(6);
  });

  it("has the seat columns and group tables", async () => {
    for (const t of ["payments", "subscriptions"] as const) {
      const { error } = await db.from(t).select("seats").limit(1);
      expect(error).toBeNull();
    }
    for (const t of ["team_groups", "team_group_members"] as const) {
      const { error } = await db.from(t).select("id").limit(1);
      expect(error).toBeNull();
    }
  });
});
