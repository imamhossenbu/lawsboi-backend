import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Express } from "express";
import { app, reader } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

let server: Express;
const people: Awaited<ReturnType<typeof reader>>[] = [];

beforeAll(async () => {
  server = await app();
  people.push(await reader(server, "ent-free"), await reader(server, "ent-students", "students"), await reader(server, "ent-pro", "pro"));
}, 60_000);
afterAll(async () => {
  for (const p of people) await p.cleanup();
});

describe("entitlementsOf", () => {
  it("gives each plan its limits", async () => {
    const { entitlementsOf } = await import("../src/lib/entitlements.js");
    const [free, students, pro] = await Promise.all(people.map((p) => entitlementsOf(p.id)));
    expect(free).toMatchObject({ planId: "free", kind: "personal", dailyQuestions: 5, paid: false });
    expect(students).toMatchObject({ planId: "students", dailyQuestions: 20, paid: true });
    expect(pro).toMatchObject({ planId: "pro", dailyQuestions: 50, paid: true });
  });

  it("gives site staff the pro plan's limits, as paid", async () => {
    const { db } = await import("../src/lib/supabase.js");
    const { entitlementsOf } = await import("../src/lib/entitlements.js");
    const { data: member } = await db.from("team_members").select("id").limit(1).maybeSingle();
    if (!member) return;
    expect(await entitlementsOf(member.id)).toMatchObject({ planId: "pro", dailyQuestions: 50, paid: true });
  });
});

describe("dayStart", () => {
  it("rolls over at midnight in Dhaka (18:00 UTC)", async () => {
    const { dayStart } = await import("../src/lib/entitlements.js");
    const before = dayStart(new Date("2026-11-28T17:59:00Z"));
    const after = dayStart(new Date("2026-11-28T18:01:00Z"));
    expect(before.toISOString()).toBe("2026-11-27T18:00:00.000Z");
    expect(after.toISOString()).toBe("2026-11-28T18:00:00.000Z");
    expect(after.getTime() - before.getTime()).toBe(86_400_000);
  });
});

describe("admin assistant stats", () => {
  it("counts questions by the plans that exist", async () => {
    const request = (await import("supertest")).default;
    const { adminToken } = await import("./billing.helpers.js");
    const res = await request(server).get("/admin/assistant/stats").set("Authorization", `Bearer ${await adminToken(server)}`);
    expect(res.status).toBe(200);
    for (const key of ["free", "students", "pro"]) {
      expect(res.body.months[0].byPlan).toHaveProperty(key);
      expect(res.body.weeks[0].byPlan).toHaveProperty(key);
    }
    expect(res.body.months[0].byPlan).not.toHaveProperty("researcher");
  });
});
