// Short names for the generated table and enum types, so modules read `ProfileRow` instead of `Tables<"profiles">`.
// Add an alias here when a module starts using a table; never edit database.ts (it is generated).

import type { Enums, Tables } from "./database.js";

export type Lang = Enums<"lang">;
export type BillingCycle = Enums<"billing_cycle">;
export type SubscriptionStatus = Enums<"subscription_status">;
export type PaymentMethod = Enums<"payment_method">;
export type PaymentStatus = Enums<"payment_status">;
export type RejectReason = Enums<"reject_reason">;
/** A key into team_roles: "admin", "editor", "support" or one the admins added. */
export type TeamRole = string;
export type TeamRoleRow = Tables<"team_roles">;
export type TicketCategory = Enums<"ticket_category">;
export type TicketPriority = Enums<"ticket_priority">;
export type TicketStatus = Enums<"ticket_status">;
export type MessageKind = Enums<"message_kind">;
export type ActorKind = Enums<"actor_kind">;
export type TicketEventKind = Enums<"ticket_event_kind">;
export type OtpPurpose = Enums<"otp_purpose">;
export type ContentStatus = Enums<"content_status">;
export type AnnouncementStatus = Enums<"announcement_status">;
export type AnnouncementChannel = Enums<"announcement_channel">;
export type NotificationTopic = Enums<"notification_topic">;

export type PlanRow = Tables<"plans">;
export type PaymentQuoteRow = Tables<"payment_quotes">;
export type ProfileRow = Tables<"profiles">;
export type TeamMemberRow = Tables<"team_members">;
export type EmailOtpRow = Tables<"email_otps">;
export type WalletAccountRow = Tables<"wallet_accounts">;
export type SubscriptionRow = Tables<"subscriptions">;
export type PaymentRow = Tables<"payments">;
export type TicketRow = Tables<"tickets">;
export type TicketMessageRow = Tables<"ticket_messages">;
export type TicketFileRow = Tables<"ticket_files">;
export type TicketEventRow = Tables<"ticket_events">;
export type AnnouncementRow = Tables<"announcements">;
export type HelpArticleRow = Tables<"help_articles">;
export type FaqRow = Tables<"faqs">;
export type SitePageRow = Tables<"site_pages">;
export type FeatureFlagRow = Tables<"feature_flags">;
export type SiteSettingRow = Tables<"site_settings">;
export type LawRow = Tables<"laws">;
export type LawPartRow = Tables<"law_parts">;
export type LawSectionRow = Tables<"law_sections">;
export type JudgmentRow = Tables<"judgments">;
export type JudgmentLawRow = Tables<"judgment_laws">;
export type AssistantQuestionRow = Tables<"assistant_questions">;
export type AuditLogRow = Tables<"audit_logs">;
export type AccountRow = Tables<"accounts">;
export type SessionRow = Tables<"sessions">;
