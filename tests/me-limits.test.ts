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
  free = await reader(server, "lim-free");
  students = await reader(server, "lim-students", "students");
  pro = await reader(server, "lim-pro", "pro");
  people.push(free, students, pro);
}, 60_000);
afterAll(async () => {
  const { db } = await import("../src/lib/supabase.js");
  for (const p of people) {
    await db.from("pdf_downloads").delete().eq("user_id", p.id);
    await db.from("reading_access").delete().eq("user_id", p.id);
    await p.cleanup();
  }
});

const limits = (p: (typeof people)[number]) => request(server).get("/me/limits").set("Authorization", `Bearer ${p.token}`);

describe("GET /me/limits", () => {
  it("requires sign-in", async () => {
    expect((await request(server).get("/me/limits")).status).toBe(401);
  });

  it("gives students the 20 / 2 / 100 meters", async () => {
    const res = await limits(students);
    expect(res.status).toBe(200);
    expect(res.body.questions).toMatchObject({ used: 0, limit: 20 });
    expect(res.body.pdfs).toMatchObject({ used: 0, limit: 2 });
    expect(res.body.cases).toMatchObject({ used: 0, limit: 100 });
    for (const k of ["questions", "pdfs", "cases"]) expect(new Date(res.body[k].resetsAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("counts distinct PDFs today and national cases this month for students", async () => {
    const { db } = await import("../src/lib/supabase.js");
    await db.from("pdf_downloads").insert([
      { user_id: students.id, kind: "law", slug: "lim-a" },
      { user_id: students.id, kind: "law", slug: "lim-a" },
      { user_id: students.id, kind: "judgment", slug: "lim-b" },
    ]);
    await db.from("reading_access").insert([
      { kind: "judgment", item: "lim-case-1", user_id: students.id },
      { kind: "judgment", item: "lim-case-1", user_id: students.id },
      { kind: "judgment", item: "intl:lim-case-2", user_id: students.id },
    ]);
    const res = await limits(students);
    expect(res.body.pdfs.used).toBe(2);
    expect(res.body.cases.used).toBe(1);
  });

  it("gives pro no case meter and 50 questions", async () => {
    const res = await limits(pro);
    expect(res.body.cases).toBeNull();
    expect(res.body.questions).toMatchObject({ used: 0, limit: 50 });
  });

  it("shows free no cases (they come with a paid plan) and no PDFs", async () => {
    const { db } = await import("../src/lib/supabase.js");
    await db.from("reading_access").insert([
      { kind: "judgment", item: "lim-f1", user_id: free.id },
      { kind: "judgment", item: "intl:lim-f2", user_id: free.id },
    ]);
    const res = await limits(free);
    expect(res.body.pdfs).toMatchObject({ used: 0, limit: 0 });
    expect(res.body.cases).toMatchObject({ used: 2, limit: 0 });
  });
});
