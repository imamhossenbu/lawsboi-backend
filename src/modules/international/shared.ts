import type { Tables } from "../../types/database.js";

// International law: the core instruments (treaties, declarations, ILC texts, portals) and the cases of the
// international courts and tribunals, read on Lawsboi itself (body), with the official address kept as the source. Names are kept in English (the language
// they are adopted in); a Bangla name, when the team adds one, is shown first in Bangla mode.

export type InstrumentRow = Tables<"intl_instruments">;
export type CaseRow = Tables<"intl_cases">;

export const instrumentCategories = [
  "foundational",
  "treaty-law",
  "custom",
  "state-responsibility",
  "human-rights",
  "regional-human-rights",
  "refugee",
  "ihl",
  "criminal",
  "sea",
  "diplomatic",
  "disarmament",
  "environment",
  "trade",
  "transnational-crime",
  "regional-orgs",
  "portals",
  "space",
  "aviation",
  "intellectual-property",
  "labour",
  "health",
  "private-international",
  "other",
] as const;
export const intlCourts = ["icj", "itlos", "icc", "pca", "irmct", "ecthr", "iacthr", "african", "cjeu", "wto", "pcij", "investment", "hybrid"] as const;
export const caseKinds = ["contentious", "advisory", "criminal", "situation", "arbitration", "judgment", "communication", "report", "portal"] as const;
export const linkStatuses = ["verified", "pattern", "portal", "broken"] as const;

const text = (en: string, bn: string) => ({ en, bn: bn || en });

export function instrumentOf(r: InstrumentRow) {
  return {
    id: r.public_id,
    category: r.category,
    name: text(r.name, r.name_bn),
    year: r.year,
    url: r.url,
    linkStatus: r.link_status,
    publisher: r.publisher,
    notes: text(r.notes, r.notes_bn),
    checkedAt: r.checked_at,
    hasText: r.has_text,
  };
}

export function caseOf(r: CaseRow) {
  return {
    id: r.public_id,
    court: r.court,
    ref: r.case_ref,
    name: text(r.name, r.name_bn),
    kind: r.kind,
    year: r.year,
    url: r.url,
    linkStatus: r.link_status,
    notes: text(r.notes, r.notes_bn),
    checkedAt: r.checked_at,
    hasText: r.has_text,
  };
}

/** The full text, read on Lawsboi: English always, Bangla when the team has added it (null otherwise). */
const bodyOf = (r: { body: string; body_bn: string; source_url: string }) => ({ body: { en: r.body, bn: r.body_bn || null }, sourceUrl: r.source_url });
export const instrumentDetailOf = (r: InstrumentRow) => ({ ...instrumentOf(r), ...bodyOf(r) });
export const caseDetailOf = (r: CaseRow) => ({ ...caseOf(r), ...bodyOf(r) });

/** The team's view adds what the reader site leaves out. */
export const adminInstrumentOf = (r: InstrumentRow) => ({ ...instrumentOf(r), sourceUrl: r.source_url, nameBn: r.name_bn, notesBn: r.notes_bn, httpStatus: r.http_status, sort: r.sort, published: r.published, updatedAt: r.updated_at });
export const adminCaseOf = (r: CaseRow) => ({ ...caseOf(r), sourceUrl: r.source_url, nameBn: r.name_bn, notesBn: r.notes_bn, httpStatus: r.http_status, sort: r.sort, published: r.published, updatedAt: r.updated_at });
/** One entry with its text for the team's editor. */
export const adminInstrumentDetailOf = (r: InstrumentRow) => ({ ...adminInstrumentOf(r), body: r.body, bodyBn: r.body_bn });
export const adminCaseDetailOf = (r: CaseRow) => ({ ...adminCaseOf(r), body: r.body, bodyBn: r.body_bn });
