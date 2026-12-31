import { unwrap } from "../../../lib/errors.js";
import { db } from "../../../lib/supabase.js";
import type { Tables } from "../../../types/database.js";
import { costOf } from "../../../lib/ai/cost.js";
import { fetchAll, fetchAllIn } from "../../catalogue/shared.js";
import { can } from "../team/permissions.js";

// What one reader did on the site, for their page in the panel: pages opened, searches, saved items, PDFs, and (for a
// member who may see those parts) tickets, contact messages and what their questions cost. Only what the reader's own
// history holds: nothing they turned off or cleared is brought back from the server's other logs.

const LIMIT = 300;

export async function readerActivity(user: Tables<"profiles">, member: Parameters<typeof can>[0]) {
  const sees = { tickets: can(member, "support.view"), messages: can(member, "messages.view"), questions: can(member, "assistant.view") };
  const [history, saved, downloads, tickets, messages, asked, usage] = await Promise.all([
    db.from("research_history").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(LIMIT),
    db.from("saved_items").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(LIMIT),
    db.from("pdf_downloads").select("*").eq("user_id", user.id).order("at", { ascending: false }).limit(LIMIT),
    sees.tickets ? db.from("tickets").select("public_id,subject,status,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(LIMIT) : null,
    sees.messages ? db.from("contact_messages").select("public_id,subject,message,status,created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(LIMIT) : null,
    sees.questions ? db.from("assistant_questions").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("deleted_at", null) : null,
    sees.questions
      ? fetchAll((from, to) => db.from("ai_usage").select("at,model,input_tokens,output_tokens,total_tokens").eq("user_id", user.id).order("at").range(from, to))
      : null,
  ]);
  if (asked?.error) throw new Error(`Database: ${asked.error.message}`);
  const files = unwrap(downloads);
  const slugs = (kind: string) => [...new Set(files.filter((d) => d.kind === kind).map((d) => d.slug))];
  const [laws, judgments] = await Promise.all([
    fetchAllIn(slugs("law"), (batch, from, to) => db.from("laws").select("slug,title,title_bn").in("slug", batch).range(from, to)),
    fetchAllIn(slugs("judgment"), (batch, from, to) => db.from("judgments").select("slug,title,citation").in("slug", batch).range(from, to)),
  ]);
  const titles = new Map<string, { en: string; bn: string }>([
    ...laws.map((l) => [`law:${l.slug}`, { en: l.title, bn: l.title_bn ?? l.title }] as const),
    ...judgments.map((j) => [`judgment:${j.slug}`, { en: `${j.title}, ${j.citation}`, bn: `${j.title}, ${j.citation}` }] as const),
  ]);
  const prefs = (user.preferences ?? {}) as { recordSearches?: boolean; recordReads?: boolean };
  const entries = unwrap(history).map((h) => ({
    id: h.id,
    kind: h.kind,
    title: { en: h.title, bn: h.title_bn },
    context: h.context ? { en: h.context, bn: h.context_bn ?? h.context } : null,
    href: h.href,
    at: h.created_at,
  }));
  return {
    // The reader can turn their history off in Settings
    recording: { reads: prefs.recordReads !== false, searches: prefs.recordSearches !== false },
    reads: entries.filter((h) => h.kind !== "search"),
    searches: entries.filter((h) => h.kind === "search"),
    saved: unwrap(saved).map((s) => ({ id: s.id, kind: s.kind, title: s.title, subtitle: s.subtitle, href: s.href, at: s.created_at })),
    downloads: files.map((d) => ({
      id: String(d.id),
      kind: d.kind,
      // The slug for a law or judgment that has since been removed
      title: titles.get(`${d.kind}:${d.slug}`) ?? { en: d.slug, bn: d.slug },
      href: d.kind === "law" ? `/dashboard/laws/${d.slug}` : `/dashboard/cases/${d.slug}`,
      at: d.at,
    })),
    // Null when the member may not see that part
    tickets: tickets && unwrap(tickets).map((x) => ({ id: x.public_id, subject: x.subject, status: x.status, at: x.created_at })),
    messages: messages && unwrap(messages).map((x) => ({ id: x.public_id, subject: x.subject, message: x.message, status: x.status, at: x.created_at })),
    ai: asked && usage && { questions: asked.count ?? 0, cost: costOf(usage) },
  };
}
