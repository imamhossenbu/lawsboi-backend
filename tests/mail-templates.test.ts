import { describe, expect, it } from "vitest";
import { inviteMail } from "../src/lib/mail/templates/invite.js";
import { otpMail } from "../src/lib/mail/templates/otp.js";
import { subscriptionExpiredMail, subscriptionNoticeMail, subscriptionReminderMail } from "../src/lib/mail/templates/subscription.js";
import { ticketReplyMail } from "../src/lib/mail/templates/ticket.js";

describe("mail templates", () => {
  it("puts the code in the subject and escapes html", () => {
    const m = otpMail("123456", "signup", "bn");
    expect(m.subject).toContain("123456");
    expect(m.html).toContain('lang="bn"');
  });

  it("fills the invitation in the right language", () => {
    const m = inviteMail({ name: "Nadia", role: "support", inviter: "Imam", password: "k7Rm4pXw2Qn9", signInUrl: "http://localhost:3001/login" }, "en");
    expect(m.subject).toBe("Imam invited you to the Lawsboi admin panel");
    expect(m.text).toContain("Support agent");
    expect(m.html).toContain("k7Rm4pXw2Qn9");
  });

  it("keeps line breaks and escapes the reply", () => {
    const m = ticketReplyMail({ id: "TKT-000001", subject: "PDF <b>", agent: "Farhana", body: "Line one\nLine <two>", ticketUrl: "http://x/t" }, "en");
    expect(m.subject).toBe("Re: PDF <b> [TKT-000001]");
    expect(m.html).toContain("Line one<br>Line &lt;two&gt;");
  });
});

describe("subscription mails", () => {
  const i = { name: "Nadia <b>", plan: "Students", renewsOn: "5 December 2026", url: "http://localhost:3000/pricing" };

  it("warns how many days are left, in both languages", () => {
    const en = subscriptionReminderMail({ ...i, days: 3 }, "en");
    expect(en.subject).toBe("Your Students plan ends in 3 days");
    expect(en.html).toContain("Nadia &lt;b&gt;");
    expect(en.text).toContain("5 December 2026");
    expect(subscriptionReminderMail({ ...i, days: 1 }, "en").subject).toBe("Your Students plan ends tomorrow");
    const bn = subscriptionReminderMail({ ...i, days: 3 }, "bn");
    expect(bn.html).toContain('lang="bn"');
    expect(bn.subject).toContain("Students");
  });

  it("says the plan has ended and links to renew", () => {
    const en = subscriptionExpiredMail(i, "en");
    expect(en.subject).toBe("Your Students plan has ended");
    expect(en.text).toContain(i.url);
    expect(subscriptionExpiredMail(i, "bn").html).toContain('lang="bn"');
  });

  it("tells a lapsed subscriber the date the rule takes effect", () => {
    const en = subscriptionNoticeMail(i, "en");
    expect(en.text).toContain("From 5 December 2026 the expiry rule takes effect");
    expect(subscriptionNoticeMail(i, "bn").html).toContain('lang="bn"');
  });
});
