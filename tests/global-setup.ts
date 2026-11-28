import { loadEnv } from "./billing.helpers.js";

// The team plan's live state is an operational setting in the shared database. Once per run, before any test file (files run
// in parallel workers, so they must not toggle it themselves): remember it, switch the plan on for checkout tests, and put
// the remembered value back when the run ends. Touches only plans.team.active, and only after reading it successfully: a
// failed read aborts the run rather than guess a value to "restore" (guessing false would take the live plan off sale).
let restore: (() => Promise<void>) | undefined;

export async function setup() {
  loadEnv();
  const { db } = await import("../src/lib/supabase.js");
  const { data, error } = await db.from("plans").select("active").eq("id", "team").maybeSingle();
  if (error) throw new Error(`global-setup: could not read plans.team.active (${error.message}); aborting so it is never overwritten`);
  if (!data || typeof data.active !== "boolean") throw new Error("global-setup: plans has no team row with a boolean active; aborting");
  const saved = data.active;
  if (saved) return;
  restore = async () => {
    const { error: e } = await db.from("plans").update({ active: saved }).eq("id", "team");
    if (e) console.error(`global-setup: could not restore plans.team.active to ${saved}; set it by hand`, e);
  };
  const { error: e } = await db.from("plans").update({ active: true }).eq("id", "team");
  if (e) console.error("global-setup: could not switch the team plan on for this run", e);
}

export async function teardown() {
  try {
    await restore?.();
  } catch (err) {
    console.error("could not restore plans.team.active", err);
  }
}
