// The audit log's vocabulary, as the admin panel's lib/admin/audit.ts names it. Keep the two in step.

export const auditActions = {
  users: ["user.add", "user.deactivate", "user.activate", "user.export"],
  plans: ["plan.create", "plan.edit", "plan.activate", "plan.deactivate", "plan.default", "plan.duplicate", "plan.delete", "subscription.renewOn", "subscription.renewOff", "org.create", "org.edit", "org.invoice"],
  payments: ["payment.verify", "payment.reject", "payment.refund", "payment.export", "quote.create", "quote.cancel", "student.approve", "student.reject", "student.manual"],
  support: ["ticket.create", "ticket.assign", "ticket.unassign", "ticket.status", "ticket.priority", "ticket.category", "ticket.reply", "ticket.note", "ticket.message.edit", "ticket.message.unsend"],
  messages: ["contact.reply", "contact.status"],
  content: ["article.create", "article.edit", "article.publish", "article.unpublish", "article.move", "article.delete", "faq.create", "faq.edit", "faq.publish", "faq.unpublish", "faq.move", "faq.delete", "page.edit"],
  laws: ["law.create", "law.edit", "law.section", "law.translate", "law.untranslate", "law.publish", "law.unpublish", "case.create", "case.edit", "case.link", "case.unlink"],
  assistant: ["assistant.limits", "assistant.flag", "assistant.unflag"],
  flags: ["flag.on", "flag.off", "flag.edit"],
  announcements: ["announcement.draft", "announcement.schedule", "announcement.send", "announcement.unschedule", "announcement.endBanner", "announcement.duplicate", "announcement.delete"],
  news: ["news.create", "news.edit", "news.publish", "news.unpublish", "news.delete"],
  guides: ["guide.create", "guide.edit", "guide.publish", "guide.unpublish", "guide.delete"],
  ads: ["ad.create", "ad.edit", "ad.delete", "settings.ads"],
  audit: ["audit.export"],
  settings: ["settings.accounts", "settings.contact", "settings.sms", "sms.match", "team.invite", "team.reinvite", "team.edit", "team.role", "team.permissions", "team.activate", "team.deactivate", "role.create", "role.edit", "role.delete", "account.profile", "account.password"],
} as const;

export type AuditArea = keyof typeof auditActions;
export const auditAreas = Object.keys(auditActions) as AuditArea[];
export const allAuditActions = auditAreas.flatMap((a) => auditActions[a] as readonly string[]);

const areaByAction = new Map<string, AuditArea>(auditAreas.flatMap((area) => auditActions[area].map((a) => [a, area] as const)));
/** The part of the panel an action belongs to; unknown actions fall under the prefix before the dot. */
export const areaOf = (action: string): AuditArea | string => areaByAction.get(action) ?? action.split(".")[0]!;
