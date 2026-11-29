import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { adminToken, app } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 60_000 });

let server: Express;
let admin: string;
let key = "";
const as = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  server = await app();
  admin = await adminToken(server);
}, 60_000);

afterAll(async () => {
  if (key) {
    const { db } = await import("../src/lib/supabase.js");
    await db.from("team_roles").delete().eq("key", key);
  }
});

describe("team roles", () => {
  it("lists the built-in roles with their presets", async () => {
    const res = await request(server).get("/admin/team").set(as(admin));
    expect(res.status).toBe(200);
    const keys = res.body.roles.map((r: { key: string }) => r.key);
    expect(keys).toEqual(expect.arrayContaining(["admin", "editor", "support"]));
    expect(res.body.presets.support).toContain("support.reply");
    expect(res.body.members[0].roleName.en).toBeTruthy();
  });

  it("adds, renames and deletes a role", async () => {
    const created = await request(server)
      .post("/admin/team/roles")
      .set(as(admin))
      .send({ name: `Test researcher ${Date.now()}`, nameBn: "গবেষক", permissions: ["laws.view", "laws.edit", "news.write"] });
    expect(created.status).toBe(201);
    key = created.body.role.key;
    expect(key).toMatch(/^test-researcher-/);
    // news.write without news.view is dropped
    expect(created.body.role.permissions).toEqual(["laws.view", "laws.edit"]);

    const edited = await request(server).patch(`/admin/team/roles/${key}`).set(as(admin)).send({ name: "Renamed", permissions: ["news.view", "news.write"] });
    expect(edited.status).toBe(200);
    expect(edited.body.role.name.en).toBe("Renamed");
    expect(edited.body.role.permissions).toEqual(["news.view", "news.write"]);

    const gone = await request(server).delete(`/admin/team/roles/${key}`).set(as(admin));
    expect(gone.status).toBe(200);
    key = "";
  });

  it("keeps the built-in roles and the administrator's full access", async () => {
    expect((await request(server).delete("/admin/team/roles/editor").set(as(admin))).status).toBe(409);
    const res = await request(server).patch("/admin/team/roles/admin").set(as(admin)).send({ permissions: ["news.view"] });
    expect(res.status).toBe(200);
    expect(res.body.role.permissions.length).toBeGreaterThan(50);
  });

  it("rejects a member role that doesn't exist", async () => {
    const res = await request(server).post("/admin/team").set(as(admin)).send({ name: "X", email: "nobody-role@example.com", role: "no-such-role", lang: "en" });
    expect(res.status).toBe(400);
  });
});
