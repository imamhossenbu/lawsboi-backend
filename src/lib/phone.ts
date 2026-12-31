import { z } from "zod";

// Readers give a phone number so the team can reach them. It isn't verified by a code, so this only refuses what
// can't be a real number: the wrong length, an operator code that doesn't exist, or a run like 00000000 or 12345678.
// The reader site keeps the same rule (lawsboi/src/lib/phone.ts), so its forms say so before sending.

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const MADE_UP = /^(\d)\1+$/;
const RUNS = "01234567890 09876543210";

const latin = (value: string) => value.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

/** What a search for a phone number looks for in the kept form ("০১৭১২-৩৪" → "171234"); null when the words
 * searched aren't a number. */
export function phoneDigits(query: string): string | null {
  const typed = latin(query).replace(/[\s().-]/g, "");
  if (!/^\+?\d{4,15}$/.test(typed)) return null;
  return typed.replace(/^\+/, "").replace(/^(88)?0/, "");
}

/** The number as it is kept: "+8801712345670", or null when it can't be a real one. Bangladeshi mobiles may be typed
 * as 01…, 8801… or +8801…, in either digit set; a number from elsewhere needs its + and country code. */
export function normalizePhone(value: string): string | null {
  const typed = latin(value).replace(/[\s().-]/g, "").replace(/^00/, "+");
  if (!/^\+?\d+$/.test(typed)) return null;
  const local = typed.replace(/^\+?880?(?=1)/, "0");
  const bangladeshi = /^01[3-9]\d{8}$/.test(local);
  if (!bangladeshi && (!/^\+[1-9]\d{7,14}$/.test(typed) || typed.startsWith("+880"))) return null;
  const last = (bangladeshi ? local : typed).slice(-8);
  if (MADE_UP.test(last) || RUNS.includes(last)) return null;
  return bangladeshi ? `+88${local}` : typed;
}

/** A required phone number, kept in one form. */
export const phoneSchema = z
  .string({ error: "Enter your mobile number." })
  .max(30, "Enter a real mobile number.")
  .transform((v, ctx) => {
    const phone = normalizePhone(v);
    if (phone) return phone;
    ctx.addIssue({ code: "custom", message: "Enter a real mobile number, e.g. 01XXXXXXXXX." });
    return z.NEVER;
  });
