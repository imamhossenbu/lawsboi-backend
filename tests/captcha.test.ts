import { describe, expect, it } from "vitest";
import { verifyTurnstile } from "../src/middleware/captcha.js";

// Cloudflare's published test keys: one secret always passes, one always fails, whatever the token
// (https://developers.cloudflare.com/turnstile/troubleshooting/testing/)
const PASS = "1x0000000000000000000000000000000AA";
const FAIL = "2x0000000000000000000000000000000AA";

describe("turnstile", () => {
  it("passes and fails with Cloudflare's test secrets", async () => {
    expect(await verifyTurnstile("XXXX.DUMMY.TOKEN.XXXX", PASS)).toBe("ok");
    expect(await verifyTurnstile("XXXX.DUMMY.TOKEN.XXXX", FAIL)).toBe("failed");
  });
});
