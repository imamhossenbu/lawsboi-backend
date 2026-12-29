import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Bulk publishing and "needs checking" (/admin/catalogue/cases). Works only on judgments it creates itself, under a
// distinctive slug and title, and removes them.

let live = true;
try {
  process.loadEnvFile(new URL("../.env", import.meta.url).pathname);
} catch {
  live = false;
}
process.env.NODE_ENV = "test";
const { createApp } = await import("../src/app.js");
const { db } = await import("../src/lib/supabase.js");
const app = createApp();

(live ? describe : describe.skip)("judgments: check and bulk publish", () => {
  const key = `zzreview${Date.now().toString(36)}`;
  const slug = (n: string) => `${key}-${n}`;
  let auth: { Authorization: string } | null = null;
  const post = (path: string, body: object) => request(app).post(`/admin/catalogue/cases${path}`).set(auth!).send(body);
  const published = async () => (await db.from("judgments").select("slug").like("slug", `${key}-%`).eq("published", true).order("slug")).data!.map((r) => r.slug);

  beforeAll(async () => {
    const { data } = await db.from("team_members").select("email").eq("role", "admin").limit(1).single();
    const res = await request(app).post("/admin/auth/login").send({ email: data?.email, password: process.env.ADMIN_PASSWORD ?? "" });
    if (res.body.tokens?.accessToken) auth = { Authorization: `Bearer ${res.body.tokens.accessToken}` };
    const row = (n: string, review_notes: string[]) => ({ slug: slug(n), title: `${key} ${n}`, citation: `${key} ${n}`, court: "AD", published: false, review_notes });
    const { error } = await db.from("judgments").insert([row("a", []), row("b", []), row("flagged", ["sensitive"])]);
    if (error) throw new Error(error.message);
  });
  afterAll(async () => {
    await db.from("judgments").delete().like("slug", `${key}-%`);
    await db.from("catalogue_revisions").delete().like("target_slug", `${key}-%`);
  });

  it("refuses without a team token, and refuses a filter-wide unpublish", async () => {
    await request(app).post("/admin/catalogue/cases/publish").send({ published: true, slugs: [slug("a")] }).expect(401);
    if (!auth) return;
    expect((await post("/publish", { published: false, filter: { q: key } })).status).toBeGreaterThanOrEqual(400);
    expect((await post("/publish", { published: true })).status).toBeGreaterThanOrEqual(400);
    expect(await published()).toEqual([]);
  });

  it("filters by what needs checking", async () => {
    if (!auth) return;
    const list = async (review: string) => (await request(app).get("/admin/catalogue/cases").query({ q: key, review }).set(auth!).expect(200)).body.cases as { slug: string; review: string[] }[];
    expect((await list("needed")).map((c) => [c.slug, c.review])).toEqual([[slug("flagged"), ["sensitive"]]]);
    expect((await list("clear")).map((c) => c.slug).sort()).toEqual([slug("a"), slug("b")]);
  });

  it("publishes the drafts a filter matches, leaves the flagged one, and takes picked ones back", async () => {
    if (!auth) return;
    expect((await post("/publish", { published: true, filter: { q: key }, dryRun: true }).expect(200)).body).toEqual({ count: 2, skipped: 1 });
    expect(await published()).toEqual([]);
    expect((await post("/publish", { published: true, filter: { q: key } }).expect(200)).body).toMatchObject({ count: 2, skipped: 1 });
    expect(await published()).toEqual([slug("a"), slug("b")]);
    expect((await post("/publish", { published: false, slugs: [slug("a")] }).expect(200)).body).toMatchObject({ count: 1, slugs: [slug("a")] });
    const { count } = await db.from("catalogue_revisions").select("*", { count: "exact", head: true }).like("target_slug", `${key}-%`);
    expect(count).toBe(3);
  });

  it("lets a flagged judgment through once someone has checked it", async () => {
    if (!auth) return;
    expect((await post("/publish", { published: true, slugs: [slug("flagged")] }).expect(200)).body).toMatchObject({ count: 0, skipped: 1 });
    await post(`/${slug("flagged")}/checked`, {}).expect(200);
    expect((await request(app).get(`/admin/catalogue/cases/${slug("flagged")}`).set(auth!).expect(200)).body.case.review).toEqual([]);
    expect((await post("/publish", { published: true, slugs: [slug("flagged")] }).expect(200)).body).toMatchObject({ count: 1, skipped: 0 });
    // The public answer doesn't carry the team's notes
    const res = await request(app).get("/catalogue/cases").query({ q: key }).expect(200);
    expect(res.body.cases).toHaveLength(2);
    for (const c of res.body.cases) expect(Object.keys(c).filter((k) => k.startsWith("review"))).toEqual([]);
  });
});
