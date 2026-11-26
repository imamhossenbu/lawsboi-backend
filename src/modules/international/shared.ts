import type { Tables } from "../../types/database.js";

// International law: the core instruments (treaties, declarations, ILC texts, portals) and the cases of the
// international courts and tribunals, each a link to the official text. Names are kept in English (the language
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
  };
}

/** The team's view adds what the reader site leaves out. */
export const adminInstrumentOf = (r: InstrumentRow) => ({ ...instrumentOf(r), nameBn: r.name_bn, notesBn: r.notes_bn, httpStatus: r.http_status, sort: r.sort, published: r.published, updatedAt: r.updated_at });
export const adminCaseOf = (r: CaseRow) => ({ ...caseOf(r), nameBn: r.name_bn, notesBn: r.notes_bn, httpStatus: r.http_status, sort: r.sort, published: r.published, updatedAt: r.updated_at });
