import { loadEnv } from "./billing.helpers.js";

// The team plan's live state is an operational setting in the shared database. Once per run, before any test file (files run
// in parallel workers, so they must not toggle it themselves): remember it, switch the plan on for checkout tests, and put
// the remembered value back when the run ends. Touches only plans.team.active.
let restore: (() => Promise<void>) | undefined;

export async function setup() {
  loadEnv();
  const { db } = await import("../src/lib/supabase.js");
  const saved = !!(await db.from("plans").select("active").eq("id", "team").single()).data?.active;
  if (saved) return;
  restore = async () => {
    await db.from("plans").update({ active: saved }).eq("id", "team");
  };
  await db.from("plans").update({ active: true }).eq("id", "team");
}

export async function teardown() {
  try {
    await restore?.();
  } catch (err) {
    console.error("could not restore plans.team.active", err);
  }
}
