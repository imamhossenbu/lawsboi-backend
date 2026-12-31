import { describe, expect, it } from "vitest";
import { normalizePhone, phoneDigits } from "../src/lib/phone.js";
import { signupSchema } from "../src/modules/auth/schemas.js";

describe("normalizePhone", () => {
  it("keeps every way of writing a Bangladeshi mobile in one form", () => {
    for (const typed of ["01712908070", "01712-908070", "+880 1712-908070", "8801712908070", "008801712908070", "০১৭১২ ৯০৮০৭০", "+8801712908070"]) {
      expect(normalizePhone(typed), typed).toBe("+8801712908070");
    }
  });

  it("takes a number from abroad with its country code", () => {
    expect(normalizePhone("+44 7911 203456")).toBe("+447911203456");
    expect(normalizePhone("7911203456")).toBeNull();
  });

  it("refuses what can't be a real number", () => {
    for (const typed of ["", "abc", "0171290807", "017129080701", "01212908070", "01700000000", "01711111111", "01712345678", "01787654321", "+8801212908070", "+88021234567", "01712908070x"]) {
      expect(normalizePhone(typed), typed).toBeNull();
    }
  });
});

it("finds the kept form from what the team types in the search box", () => {
  expect(phoneDigits("01712-90")).toBe("171290");
  expect(phoneDigits("+8801712")).toBe("1712");
  expect(phoneDigits("০১৭১২")).toBe("1712");
  expect(phoneDigits("USR-10047")).toBeNull();
  expect(phoneDigits("Rahim")).toBeNull();
});

it("needs a phone number to sign up", () => {
  const form = { name: "Rahim", email: "rahim@example.com", password: "long-enough-1", lang: "bn" };
  expect(signupSchema.safeParse(form).success).toBe(false);
  expect(signupSchema.safeParse({ ...form, phone: "01700000000" }).success).toBe(false);
  expect(signupSchema.parse({ ...form, phone: "01712908070" }).phone).toBe("+8801712908070");
});
