import { readFileSync } from "node:fs";
import type { Express } from "express";
import request from "supertest";

// Route tests run against the live Supabase database in .env, with fixtures named after a prefix and deleted after.

export function loadEnv() {
  // Whether or not the variables are loaded already (a worker inherits them): no real mail, test mode
  process.env.NODE_ENV = "test";
  delete process.env.SMTP_HOST;
  if (process.env.SUPABASE_URL) return;
  const text = readFileSync(new URL("../.env", import.meta.url), "utf8");
  for (const line of text.split("\n")) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (!m) continue;
    const value = m[2]!.replace(/^"(.*)"$/, "$1");
    process.env[m[1]!] ??= value;
  }
  process.env.NODE_ENV = "test";
  // Emails go to the log, not to anyone's inbox
  delete process.env.SMTP_HOST;
}

export const PREFIX = "apitest";
export const testEmail = (tag: string) => `${PREFIX}+${tag}-${Date.now().toString(36)}@example.com`;

export async function app(): Promise<Express> {
  loadEnv();
  const { createApp } = await import("../src/app.js");
  return createApp();
}

export async function adminToken(server: Express) {
  const res = await request(server).post("/admin/auth/login").send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  if (res.status !== 200) throw new Error(`admin login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.tokens.accessToken as string;
}

/** A confirmed reader with a known password, signed in. Returns the token, the auth id and a cleanup. */
export async function reader(server: Express, tag: string, plan = "free") {
  const { db } = await import("../src/lib/supabase.js");
  const { createAccount, deleteAccountRow } = await import("../src/lib/accounts.js");
  const email = testEmail(tag);
  const password = "reader-pass-123";
  const { id } = await createAccount({ email, password, confirmed: true, meta: { kind: "reader", name: `Test ${tag}`, lang: "en" } });
  if (plan !== "free") await db.from("profiles").update({ plan_id: plan, cycle: "monthly" }).eq("id", id);
  const login = await request(server).post("/auth/login").send({ email, password });
  if (login.status !== 200) throw new Error(`reader login failed: ${login.status} ${JSON.stringify(login.body)}`);
  return {
    id,
    email,
    token: login.body.tokens.accessToken as string,
    publicId: login.body.user.id as string,
    cleanup: async () => {
      await deleteAccountRow(id);
    },
  };
}

/** How old a test reader must be before sweep() takes it for a leftover. Test files run in parallel workers against
 * the same database, so a younger one may belong to a file that is running right now. */
const LEFTOVER_AFTER_MS = 60 * 60_000;

/** When testEmail() made the address ("apitest+tag-<base36 time>@example.com"); null when it can't tell. */
export function testEmailTime(email: string) {
  const m = /-([0-9a-z]+)@example\.com$/.exec(email);
  const at = m ? parseInt(m[1]!, 36) : NaN;
  return Number.isFinite(at) ? at : null;
}

/** Removes the test readers an interrupted run left behind (older than an hour), never another file's live ones. */
export async function sweep() {
  const { db } = await import("../src/lib/supabase.js");
  const { deleteAccountRow } = await import("../src/lib/accounts.js");
  const { data } = await db.from("profiles").select("id, email").like("email", `${PREFIX}+%`);
  const cutoff = Date.now() - LEFTOVER_AFTER_MS;
  for (const p of data ?? []) {
    const at = testEmailTime(p.email ?? "");
    if (at === null || at < cutoff) await deleteAccountRow(p.id);
  }
}
