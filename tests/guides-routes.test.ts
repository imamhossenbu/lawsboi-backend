import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";

// Route tests against the database in .env (or in the environment, which wins). Fixtures carry a "zzt-" prefix and are
// removed afterwards.
try {
  process.loadEnvFile(new URL("../.env", import.meta.url).pathname);
} catch {
  // no .env: the settings come from the environment
}
process.env.NODE_ENV = "test";
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
const { createApp } = await import("../src/app.js");
const { db } = await import("../src/lib/supabase.js");

const app = createApp();
const slug = "zzt-guide-one";
let token = "";
let id = "";
const admin = (r: request.Test) => r.set("authorization", `Bearer ${token}`);
const draft = { slug, title: "zzt guide one", titleBn: "গাইড এক", summary: "Sum", body: "## Heading\n\nText", bodyBn: "## শিরোনাম\n\nলেখা", category: "land", order: 9000, checkedOn: "2026-12-26" };
const clear = () => db.from("guides").delete().like("slug", "zzt-guide%");

beforeAll(async () => {
  const res = await request(app).post("/admin/auth/login").send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  if (res.status !== 200) throw new Error(`admin login failed: ${JSON.stringify(res.body)}`);
  token = res.body.tokens.accessToken;
  await clear();
});
afterAll(async () => void (await clear()));

describe("guides", () => {
  it("are the team's to write", async () => {
    expect((await request(app).get("/admin/guides")).status).toBe(401);
    expect((await request(app).post("/admin/guides").send(draft)).status).toBe(401);
  });

  it("start as drafts readers can't open", async () => {
    const res = await admin(request(app).post("/admin/guides")).send(draft);
    expect(res.status).toBe(201);
    id = res.body.guide.id;
    expect(res.body.guide).toMatchObject({ slug, status: "draft", publishedAt: null, reviewer: { name: "", title: "" } });
    expect((await request(app).get(`/guides/${slug}`)).status).toBe(404);
    expect((await admin(request(app).post("/admin/guides")).send(draft)).status).toBe(409);
    expect((await admin(request(app).post("/admin/guides")).send({ ...draft, slug: "Bad Slug" })).status).toBe(400);
  });

  it("need both languages to go out", async () => {
    const refused = await admin(request(app).post(`/admin/guides/${id}/publish`)).send({ published: true });
    expect(refused.status).toBe(400);
    expect(refused.body.error.details).toEqual({ summary_bn: "required" });
    expect((await admin(request(app).patch(`/admin/guides/${id}`)).send({ ...draft, summaryBn: "সারাংশ" })).status).toBe(200);
    expect((await admin(request(app).post(`/admin/guides/${id}/publish`)).send({ published: true })).body.guide.status).toBe("published");
  });

  it("show the reviewer only once a name is given", async () => {
    const before = await request(app).get(`/guides/${slug}`);
    expect(before.body.guide).toMatchObject({ reviewer: null, checkedOn: "2026-12-26", body: { bn: draft.bodyBn } });
    await admin(request(app).patch(`/admin/guides/${id}`)).send({ ...draft, summaryBn: "সারাংশ", slug: "zzt-guide-moved", reviewer: { name: "A. Rahman", nameBn: "", title: "Advocate", titleBn: "অ্যাডভোকেট" } });
    // Published once, so the address stayed
    const after = await request(app).get(`/guides/${slug}`);
    expect(after.body.guide.reviewer).toEqual({ name: { en: "A. Rahman", bn: "A. Rahman" }, title: { en: "Advocate", bn: "অ্যাডভোকেট" } });
  });

  it("count a read without looking edited", async () => {
    const { updatedAt, views } = (await request(app).get(`/guides/${slug}`)).body.guide;
    expect((await request(app).post(`/guides/${slug}/read`)).status).toBe(204);
    expect((await request(app).get(`/guides/${slug}`)).body.guide).toMatchObject({ updatedAt, views: views + 1 });
  });

  it("list by topic, and come down again", async () => {
    const slugs = async (c: string) => (await request(app).get(`/guides?category=${c}&perPage=100`)).body.guides.map((g: { slug: string }) => g.slug);
    expect(await slugs("land")).toContain(slug);
    expect(await slugs("work")).not.toContain(slug);
    await admin(request(app).post(`/admin/guides/${id}/publish`)).send({ published: false });
    expect((await request(app).get(`/guides/${slug}`)).status).toBe(404);
    expect((await admin(request(app).delete(`/admin/guides/${id}`))).status).toBe(204);
  });
});
