import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authenticate } from "../../middleware/auth.js";
import { requireCaptcha } from "../../middleware/captcha.js";
import { validate } from "../../middleware/validate.js";
import { profileOf } from "../me/service.js";
import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import * as auth from "./service.js";
import { signInWithGoogle } from "./google.js";
import { forgotSchema, googleSchema, loginSchema, refreshSchema, resendSchema, resetSchema, signupSchema, verifySchema } from "./schemas.js";

export const authRouter = Router();

// Codes and passwords are guessable only slowly
const strict = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });
authRouter.use(strict);

authRouter.post("/signup", requireCaptcha, validate("body", signupSchema), async (req, res) => {
  const { mail } = await auth.signup(req.body);
  res.status(202).json({ next: "verify", mail });
});

authRouter.post("/verify", validate("body", verifySchema), async (req, res) => {
  const { email, code, purpose } = req.body;
  if (purpose === "signup") await auth.verifySignup(email, code);
  // A reset code is only looked at here; /reset checks it again and uses it up with the new password
  else await auth.peekCode(email, "reset", code);
  res.json({ ok: true });
});

authRouter.post("/resend", validate("body", resendSchema), async (req, res) => {
  const { email, purpose, lang } = req.body;
  const mail = purpose === "signup" ? await auth.issueCode(email, "signup", lang) : await auth.forgotPassword(email, lang);
  res.json({ mail: mail === "unknown" ? "sent" : mail });
});

authRouter.post("/login", requireCaptcha, validate("body", loginSchema), async (req, res) => {
  const { tokens, userId } = await auth.login(req.body.email, req.body.password);
  const profile = unwrap(await db.from("profiles").select("*").eq("id", userId).single(), "Your profile");
  res.json({ tokens, user: profileOf(profile) });
});

/** The code Google gave the reader site, and the redirect URI it used: signs the reader in (or up). */
authRouter.post("/google", validate("body", googleSchema), async (req, res) => {
  const { tokens, userId, created } = await signInWithGoogle(req.body);
  const profile = unwrap(await db.from("profiles").select("*").eq("id", userId).single(), "Your profile");
  res.status(created ? 201 : 200).json({ tokens, user: profileOf(profile), created });
});

authRouter.post("/refresh", validate("body", refreshSchema), async (req, res) => {
  res.json({ tokens: await auth.refresh(req.body.refreshToken) });
});

authRouter.post("/logout", authenticate, async (req, res) => {
  await auth.logout(req.authUser!.id);
  res.status(204).end();
});

authRouter.post("/forgot", requireCaptcha, validate("body", forgotSchema), async (req, res) => {
  const result = await auth.forgotPassword(req.body.email, req.body.lang);
  // Same answer for unknown addresses
  res.status(202).json({ next: "verify", mail: result === "unknown" ? "sent" : result });
});

authRouter.post("/reset", validate("body", resetSchema), async (req, res) => {
  await auth.resetPassword(req.body.email, req.body.code, req.body.password);
  res.json({ ok: true });
});
