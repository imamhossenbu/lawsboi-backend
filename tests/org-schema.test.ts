import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEnv } from "./billing.helpers.js";

// Runs against the live database; only TEST-NET ranges are used and the organization is deleted afterwards.
loadEnv();
const { db } = await import("../src/lib/supabase.js");

const DAY = 86_400_000;
let orgId = "";

const lookup = async (ip: string) => {
  const { data, error } = await db.rpc("org_for_ip", { ip });
  expect(error).toBeNull();
  return data;
};

describe("organizations schema", () => {
  beforeAll(async () => {
    const { data, error } = await db
      .from("organizations")
      .insert({ name: "apitest campus", ip_ranges: ["203.0.113.0/24", "2001:db8::/32"], active_until: new Date(Date.now() + DAY).toISOString() })
      .select("id, public_id")
      .single();
    if (error) throw error;
    orgId = data.id;
    expect(data.public_id).toMatch(/^ORG-\d{4,}$/);
  });

  afterAll(async () => {
    try {
      if (orgId) await db.from("organizations").delete().eq("id", orgId);
    } finally {
      await db.from("organizations").delete().like("name", "apitest campus%");
    }
  });

  it("matches an address inside a range and not one outside", async () => {
    expect(await lookup("203.0.113.7")).toBe(orgId);
    expect(await lookup("198.51.100.7")).toBeNull();
  });

  it("matches IPv6 ranges", async () => {
    expect(await lookup("2001:db8::5")).toBe(orgId);
  });

  it("ignores suspended and expired organizations", async () => {
    await db.from("organizations").update({ status: "suspended" }).eq("id", orgId);
    expect(await lookup("203.0.113.7")).toBeNull();
    await db.from("organizations").update({ status: "active", active_until: new Date(Date.now() - DAY).toISOString() }).eq("id", orgId);
    expect(await lookup("203.0.113.7")).toBeNull();
  });
});
