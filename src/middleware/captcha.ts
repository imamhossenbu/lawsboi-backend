import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { badRequest } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

// Cloudflare Turnstile: the reader's form sends the widget's token as `captcha`, and it is checked with Cloudflare
// before the route runs. Off while TURNSTILE_SECRET_KEY is empty. If Cloudflare can't be reached, the request goes
// through (logged): an outage there must not lock every reader out.

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstile(token: string, secret: string, ip?: string): Promise<"ok" | "failed" | "unreachable"> {
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const res = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(5_000) });
    if (!res.ok) return "unreachable";
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    if (!data.success) logger.info({ codes: data["error-codes"] }, "turnstile refused");
    return data.success ? "ok" : "failed";
  } catch (err) {
    logger.warn({ err }, "turnstile unreachable");
    return "unreachable";
  }
}

export const requireCaptcha: RequestHandler = async (req, _res, next) => {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret) return next();
  const token = typeof req.body?.captcha === "string" ? req.body.captcha.trim() : "";
  if (!token || token.length > 2048) return next(badRequest("Confirm you're human, then try again.", { captcha: "required" }));
  const result = await verifyTurnstile(token, secret);
  if (result === "failed") return next(badRequest("The human check failed or expired. Try it again.", { captcha: "failed" }));
  next();
};
