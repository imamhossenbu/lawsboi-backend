import { describe, expect, it } from "vitest";
import { tagsFor } from "../src/lib/site-refresh.js";

// Which of the reader site's cache tags a team save drops (lawsboi/src/lib/** tags its cached reads the same way)
describe("tagsFor", () => {
  it("a law or judgment: the catalogue and that page", () => {
    expect(tagsFor("law.section", { type: "law", id: "penal-code-1860" })).toEqual(["catalogue", "law:penal-code-1860"]);
    expect(tagsFor("law.publish", { type: "case", id: "19-scob-2024-ad-1" })).toEqual(["catalogue", "case:19-scob-2024-ad-1"]);
  });
  it("international, news, help, pages, plans and settings", () => {
    expect(tagsFor("intl.edit", { type: "instrument", id: "INS-0237" })).toEqual(["international", "international:INS-0237", "sitemap"]);
    expect(tagsFor("news.publish", { type: "news", id: "N-1" })).toEqual(["news", "sitemap"]);
    expect(tagsFor("article.edit", { type: "article", id: "x" })).toEqual(["content-articles"]);
    expect(tagsFor("faq.move", { type: "faq", id: "x" })).toEqual(["content-faqs"]);
    expect(tagsFor("page.edit", { type: "page", id: "privacy" })).toEqual(["content-pages"]);
    expect(tagsFor("plan.edit", { type: "plan", id: "pro" })).toEqual(["billing-plans"]);
    expect(tagsFor("settings.contact", { type: "settings", id: "contact" })).toEqual(["content-contact"]);
    expect(tagsFor("settings.accounts", { type: "settings", id: "payments" })).toEqual(["billing-accounts"]);
  });
  it("nothing for what the site doesn't show", () => {
    expect(tagsFor("ticket.status", { type: "ticket", id: "T-1" })).toEqual([]);
    expect(tagsFor("team.role", { type: "member", id: "m" })).toEqual([]);
    expect(tagsFor("settings.sms", { type: "settings", id: "sms" })).toEqual([]);
  });
});
