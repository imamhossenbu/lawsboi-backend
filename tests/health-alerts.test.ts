import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Unit-level: when the team's chat hears about a failure, without touching the database or Telegram.

process.env.NODE_ENV = "test";
process.env.SUPABASE_URL ??= "https://example.supabase.co";
process.env.SUPABASE_SECRET_KEY ??= "sb_secret_test";
process.env.JWT_SECRET ??= "test-jwt-secret-that-is-long-enough-1234567890";

const store = vi.hoisted(() => ({ row: null as { value: unknown } | null, readError: null as { message: string } | null, writes: [] as unknown[] }));
vi.mock("../src/lib/supabase.js", () => ({
  db: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: store.readError ? null : store.row, error: store.readError }) }) }),
      upsert: async (row: unknown) => {
        store.writes.push(row);
        return { error: null };
      },
    }),
  },
}));

const T0 = Date.parse("2026-12-15T06:00:00Z");
const ok = { database: { down: false }, storage: { down: false }, mail: { down: false }, site: { down: false }, disk: { down: false } };
const siteDown = { ...ok, site: { down: true, detail: "HTTP 502" } };

beforeEach(() => {
  vi.resetModules();
  Object.assign(store, { row: null, readError: null, writes: [] });
});
afterEach(() => vi.useRealTimers());

describe("health alerts", () => {
  const load = () => import("../src/modules/admin/health/alerts.js");

  it("waits for a second failed check, then tells the team once", async () => {
    const { reportHealth, confirming } = await load();
    const send = vi.fn(async (_text: string) => true);
    await reportHealth(siteDown, send, T0);
    expect(send).not.toHaveBeenCalled();
    expect(confirming()).toBe(true);
    await reportHealth(siteDown, send, T0 + 60_000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toContain("HTTP 502");
    expect(confirming()).toBe(false);
    await reportHealth(siteDown, send, T0 + 360_000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("stays quiet about a blip", async () => {
    const { reportHealth, confirming } = await load();
    const send = vi.fn(async (_text: string) => true);
    await reportHealth(siteDown, send, T0);
    await reportHealth(ok, send, T0 + 60_000);
    expect(send).not.toHaveBeenCalled();
    expect(confirming()).toBe(false);
  });

  it("says when it is working again, and for how long it was not", async () => {
    const { reportHealth } = await load();
    const send = vi.fn(async (_text: string) => true);
    await reportHealth(siteDown, send, T0);
    await reportHealth(siteDown, send, T0 + 60_000);
    await reportHealth(ok, send, T0 + 12 * 60_000);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0]).toMatch(/working again.*12 min/s);
  });

  it("tries again when Telegram didn't take the message", async () => {
    const { reportHealth } = await load();
    const send = vi.fn(async (_text: string) => true).mockResolvedValueOnce(false);
    await reportHealth(siteDown, send, T0);
    await reportHealth(siteDown, send, T0 + 60_000);
    await reportHealth(siteDown, send, T0 + 120_000);
    await reportHealth(siteDown, send, T0 + 180_000);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("remembers an announced failure across a restart", async () => {
    store.row = { value: { site: { fails: 2, since: new Date(T0).toISOString(), told: true } } };
    const { reportHealth } = await load();
    const send = vi.fn(async (_text: string) => true);
    await reportHealth(siteDown, send, T0 + 60_000);
    expect(send).not.toHaveBeenCalled();
    await reportHealth(ok, send, T0 + 120_000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("calls the disk full at 80% and clear only under 75%", async () => {
    const { reportHealth, diskProblem } = await load();
    const send = vi.fn(async (_text: string) => true);
    expect(diskProblem(79).down).toBe(false);
    expect(diskProblem(null).down).toBe(false);
    await reportHealth({ ...ok, disk: diskProblem(81) }, send, T0);
    await reportHealth({ ...ok, disk: diskProblem(81) }, send, T0 + 60_000);
    expect(diskProblem(77).down).toBe(true);
    expect(diskProblem(74).down).toBe(false);
  });
});

describe("the bot's settings when the database doesn't answer", () => {
  it("never replaces the saved bot and secrets with fresh ones", async () => {
    vi.useFakeTimers({ now: T0 });
    store.row = { value: { webhookSecret: "kept", telegram: { botToken: "123:abc", chatId: "-100" } } };
    const { smsSettings } = await import("../src/lib/telegram.js");
    expect((await smsSettings()).webhookSecret).toBe("kept");
    store.readError = { message: "fetch failed" };
    vi.setSystemTime(T0 + 60_000);
    const s = await smsSettings();
    expect(s.webhookSecret).toBe("kept");
    expect(s.telegram.botToken).toBe("123:abc");
    expect(store.writes).toHaveLength(0);
  });

  it("fails rather than making a new set-up when nothing was read yet", async () => {
    store.readError = { message: "fetch failed" };
    const { smsSettings } = await import("../src/lib/telegram.js");
    await expect(smsSettings()).rejects.toThrow();
    expect(store.writes).toHaveLength(0);
  });
});
