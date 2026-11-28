import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { app, reader } from "./billing.helpers.js";

vi.setConfig({ testTimeout: 90_000 });

let server: Express;
const people: Awaited<ReturnType<typeof reader>>[] = [];
let free: (typeof people)[number], students: (typeof people)[number], pro: (typeof people)[number];

beforeAll(async () => {
  server = await app();
  free = await reader(server, "pdf-free");
  students = await reader(server, "pdf-students", "students");
  pro = await reader(server, "pdf-pro", "pro");
  people.push(free, students, pro);
}, 60_000);
afterAll(async () => {
  for (const p of people) await p.cleanup();
});

describe("checkPdfAllowance", () => {
  it("lets students download 2 distinct documents a day, then refuses the 3rd", async () => {
    const { checkPdfAllowance } = await import("../src/modules/catalogue/pdf-allowance.js");
    expect(await checkPdfAllowance(students.id, "law", "doc-a")).toEqual({ allowed: true, used: 1, limit: 2, orgId: null });
    expect(await checkPdfAllowance(students.id, "judgment", "doc-b")).toEqual({ allowed: true, used: 2, limit: 2, orgId: null });
    expect(await checkPdfAllowance(students.id, "law", "doc-c")).toEqual({ allowed: false, used: 2, limit: 2, orgId: null });
  });

  it("counts the same document once, even past the limit", async () => {
    const { checkPdfAllowance } = await import("../src/modules/catalogue/pdf-allowance.js");
    expect(await checkPdfAllowance(students.id, "law", "doc-a")).toEqual({ allowed: true, used: 2, limit: 2, orgId: null });
    const { db } = await import("../src/lib/supabase.js");
    const { count } = await db.from("pdf_downloads").select("id", { count: "exact", head: true }).eq("user_id", students.id).eq("slug", "doc-a");
    expect(count).toBe(1);
  });

  it("refuses a free reader at 0", async () => {
    const { checkPdfAllowance } = await import("../src/modules/catalogue/pdf-allowance.js");
    expect(await checkPdfAllowance(free.id, "law", "doc-a")).toEqual({ allowed: false, used: 0, limit: 0, orgId: null });
  });
});

describe("GET /catalogue/laws/:slug/pdf", () => {
  it("answers 401 without a sign-in", async () => {
    const res = await request(server).get("/catalogue/laws/cpc-1908/pdf");
    expect(res.status).toBe(401);
  });

  it("answers a free reader 403 JSON, not PDF bytes", async () => {
    const res = await request(server).get("/catalogue/laws/cpc-1908/pdf").set("Authorization", `Bearer ${free.token}`);
    expect(res.status).toBe(403);
    expect(res.headers["content-type"]).toMatch(/json/);
    expect(res.body.error.details).toEqual({ used: "0", limit: "0" });
    expect(res.body.error.message).toMatch(/[ঀ-৿]/);
  });

  it("serves a paid reader the PDF", async () => {
    const res = await request(server).get("/catalogue/laws/cpc-1908/pdf?sections=1").set("Authorization", `Bearer ${pro.token}`);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/pdf/);
  });

  it("answers 403 to everyone, pro included, while the pdfDownload switch is off", async () => {
    const { db } = await import("../src/lib/supabase.js");
    await db.from("feature_flags").update({ enabled: false }).eq("id", "pdfDownload");
    try {
      const res = await request(server).get("/catalogue/laws/cpc-1908/pdf?sections=1").set("Authorization", `Bearer ${pro.token}`);
      expect(res.status).toBe(403);
      expect(res.headers["content-type"]).toMatch(/json/);
      expect(res.body.error.message).toMatch(/[ঀ-৿]/);
    } finally {
      await db.from("feature_flags").update({ enabled: true }).eq("id", "pdfDownload");
    }
  });
});
