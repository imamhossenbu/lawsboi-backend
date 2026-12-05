import { afterEach, describe, expect, it, vi } from "vitest";
import { loadEnv } from "./billing.helpers.js";

// The suite runs against the live database, whose settings name the team's real Telegram chat: a test-made payment
// must never reach it.
describe("Telegram while testing", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends nothing to the team's chat", async () => {
    loadEnv();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { notifyTeam, sendTelegram } = await import("../src/lib/telegram.js");
    await notifyTeam("test notice", "payments");
    expect(await sendTelegram("token", 1, "test message")).toBeNull();
    expect(fetchSpy.mock.calls.filter(([url]) => String(url).includes("api.telegram.org"))).toHaveLength(0);
  });
});
