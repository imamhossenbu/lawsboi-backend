import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEnv, reader, app } from "./billing.helpers.js";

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
      .insert({ name: "apitest campus", ip_ranges: ["203.0.113.64/28", "2001:db8:64::/48"], active_until: new Date(Date.now() + DAY).toISOString() })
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
      // Exact names: the other org test files own "apitest campus ent…" and "apitest campus meter…"
      await db.from("organizations").delete().in("name", ["apitest campus", "apitest campus fk"]);
    }
  });

  it("matches an address inside a range and not one outside", async () => {
    expect(await lookup("203.0.113.71")).toBe(orgId);
    expect(await lookup("198.51.100.7")).toBeNull();
  });

  it("matches IPv6 ranges", async () => {
    expect(await lookup("2001:db8:64::5")).toBe(orgId);
  });

  it("ignores suspended and expired organizations", async () => {
    await db.from("organizations").update({ status: "suspended" }).eq("id", orgId);
    expect(await lookup("203.0.113.71")).toBeNull();
    await db.from("organizations").update({ status: "active", active_until: new Date(Date.now() - DAY).toISOString() }).eq("id", orgId);
    expect(await lookup("203.0.113.71")).toBeNull();
  });

  it("sets pdf_downloads.org_id to null when the organization is deleted", async () => {
    const r = await reader(await app(), "orgfk");
    const { data: org, error } = await db
      .from("organizations")
      .insert({ name: "apitest campus fk", ip_ranges: ["198.51.100.64/28"], active_until: new Date(Date.now() + DAY).toISOString() })
      .select("id")
      .single();
    if (error) throw error;
    try {
      const { error: e2 } = await db.from("pdf_downloads").insert({ user_id: r.id, kind: "law", slug: "apitest-orgfk", org_id: org.id });
      expect(e2).toBeNull();
      await db.from("organizations").delete().eq("id", org.id);
      const { data } = await db.from("pdf_downloads").select("org_id").eq("user_id", r.id).eq("slug", "apitest-orgfk").single();
      expect(data?.org_id).toBeNull();
    } finally {
      await db.from("pdf_downloads").delete().eq("user_id", r.id);
      await db.from("organizations").delete().eq("id", org.id);
      await r.cleanup();
    }
  });
});
