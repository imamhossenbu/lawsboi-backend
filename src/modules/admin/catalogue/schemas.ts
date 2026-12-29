import { z } from "zod";
import { CASE_TYPES, COURTS, LAW_STATUSES, LAW_TYPES, SUBJECT_KEYS } from "../../catalogue/schemas.js";

// Bodies the admin panel sends when the content team adds or edits laws and judgments.

export const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,120}$/, "Lower-case letters, digits and dashes.");
export const lang = z.enum(["en", "bn"]);

export const block = z.object({
  kind: z.enum(["para", "clause", "tail", "head", "row"]),
  mark: z.string().max(40).optional(),
  text: z.string().max(20_000),
  // A schedule's table row
  cells: z.array(z.string().max(20_000)).min(1).max(20).optional(),
  head: z.boolean().optional(),
  notes: z.array(z.number().int().min(1)).optional(),
});

const link = z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(500)]).nullable().optional();

/** A related case: a judgment picked from the catalogue (`case`), or one written in by name and number, with an
 * optional link. The title and citation are kept either way. */
export const relatedCaseInput = z.object({
  case: slug.nullable().optional(),
  title: z.string().trim().min(1).max(500),
  citation: z.string().trim().max(200).default(""),
  url: link,
});

/** A law or provision written in on a judgment ("Section 21A, Specific Relief Act, 1877"), with an optional link. */
export const manualLawInput = z.object({
  title: z.string().trim().min(1).max(500),
  url: link,
});

export const relatedPut = z.object({ cases: z.array(relatedCaseInput).max(100) });

export const sectionInput = z.object({
  n: z.string().trim().min(1).max(20),
  title: z.string().trim().max(500).default(""),
  body: z.array(block).default([]),
  notes: z.array(z.string().max(5000)).default([]),
  relatedCases: z.array(relatedCaseInput).max(100).optional(),
});

export const partInput = z.object({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().max(300).default(""),
  titleTr: z.string().trim().max(300).optional(),
  range: z.string().trim().max(40).default(""),
  banner: z.string().trim().max(300).optional(),
  sub: z.string().trim().max(300).optional(),
  sections: z.array(sectionInput).default([]),
});

export const lawInfo = z.object({
  title: z.string().trim().min(1).max(300),
  titleBn: z.string().trim().max(300).nullable().optional(),
  /** The name people search by ("Speedy Trial Act, 2002"), when it differs from the long title; empty clears it. */
  shortName: z.string().trim().max(120).nullable().optional(),
  shortNameBn: z.string().trim().max(120).nullable().optional(),
  actNo: z.string().trim().max(120).default(""),
  actNoBn: z.string().trim().max(120).nullable().optional(),
  year: z.number().int().min(1700).max(2100),
  type: z.enum(LAW_TYPES),
  status: z.enum(LAW_STATUSES).default("in-force"),
  subject: z.enum(SUBJECT_KEYS).default("general"),
  description: z.string().trim().max(2000).default(""),
  descriptionBn: z.string().trim().max(2000).nullable().optional(),
  language: lang.default("en"),
  unit: z.enum(["sections", "articles"]).default("sections"),
  longTitle: z.string().trim().max(5000).default(""),
  preamble: z.string().trim().max(20_000).default(""),
  date: z.string().trim().max(80).default(""),
  bdlawsId: z.number().int().positive().nullable().optional(),
});

export const createLaw = lawInfo.extend({
  slug: slug.optional(),
  parts: z.array(partInput).default([]),
  /** Section number → its translation. */
  translations: z.record(z.string(), z.object({ title: z.string().max(500), b: z.array(z.string().max(20_000)), f: z.array(z.string().max(5000)).optional() })).default({}),
  published: z.boolean().default(false),
});

export const patchLaw = lawInfo.partial();

export const sectionPatch = z.object({
  title: z.string().trim().max(500),
  body: z.array(block),
  notes: z.array(z.string().max(5000)).optional(),
});

/** A section the law's pages had and the catalogue didn't: its number, its text in the enacted language (may be empty
 * when the pages only had the other language) and, optionally, its translation. */
export const sectionCreate = z.object({
  n: z.string().trim().min(1).max(20),
  title: z.string().trim().max(500),
  body: z.array(block),
  translation: z.object({ title: z.string().trim().max(500), b: z.array(z.string().max(20_000)) }).optional(),
});

export const translationPut = z.object({
  title: z.string().trim().max(500),
  b: z.array(z.string().max(20_000)),
  f: z.array(z.string().max(5000)).optional(),
});

export const lawRef = z.object({
  law: slug,
  kind: z.enum(["law", "section", "article", "order", "rule"]).default("section"),
  n: z.string().trim().max(20).default(""),
  rule: z.number().int().positive().nullable().optional(),
});

export const caseInfo = z.object({
  title: z.string().trim().min(1).max(500),
  titleTr: z.string().trim().max(500).nullable().optional(),
  citation: z.string().trim().min(1).max(120),
  caseNo: z.string().trim().max(200).default(""),
  origin: z.string().trim().max(2000).nullable().optional(),
  court: z.enum(COURTS),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").nullable().optional(),
  dateKnown: z.boolean().default(true),
  hearing: z.string().trim().max(80).nullable().optional(),
  judges: z.array(z.string().trim().max(200)).default([]),
  author: z.string().trim().max(200).nullable().optional(),
  type: z.enum(CASE_TYPES).default("others"),
  keywords: z.array(z.string().trim().max(120)).default([]),
  parties: z.object({ appellant: z.string().max(500), respondent: z.string().max(500) }).nullable().optional(),
  petition: z.boolean().default(false),
  advocates: z.array(z.object({ side: z.string().max(120), names: z.string().max(2000) })).default([]),
  excerpt: z.string().trim().max(5000).default(""),
  citationsReferred: z.array(z.string().trim().max(200)).default([]),
  related: z.array(slug).default([]),
  /** Related cases and laws written in by hand; left out of a change, they stay as they are. */
  relatedManual: z.array(relatedCaseInput.omit({ case: true })).max(100).optional(),
  lawsManual: z.array(manualLawInput).max(100).optional(),
  source: z.object({ volume: z.string().max(40), page: z.number().int(), url: z.string().max(500) }).nullable().optional(),
  language: lang.default("en"),
});

export const createCase = caseInfo.extend({
  slug: slug.optional(),
  paragraphs: z.array(z.string().max(50_000)).default([]),
  paragraphsTr: z.array(z.string().max(50_000)).nullable().optional(),
  laws: z.array(lawRef).default([]),
  published: z.boolean().default(false),
});

export const patchCase = caseInfo.partial().extend({
  paragraphs: z.array(z.string().max(50_000)).optional(),
  paragraphsTr: z.array(z.string().max(50_000)).nullable().optional(),
});

export const linksPut = z.object({ links: z.array(lawRef).max(200) });

export const adminLawsQuery = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.enum(["all", "published", "draft"]).default("all"),
  type: z.enum(LAW_TYPES).optional(),
  subject: z.enum(SUBJECT_KEYS).optional(),
  language: lang.optional(),
  // Share of sections translated: none, some, all
  translation: z.enum(["none", "partial", "full"]).optional(),
  sort: z.enum(["updated", "az", "newest", "popular"]).default("updated"),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(200).default(25),
});

/** Which judgments the admin list shows. `review`: those with something to check first, or those without. */
const adminCasesFilter = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.enum(["all", "published", "draft"]).default("all"),
  court: z.enum(COURTS).optional(),
  type: z.enum(CASE_TYPES).optional(),
  review: z.enum(["needed", "clear"]).optional(),
});
export type AdminCasesFilter = z.infer<typeof adminCasesFilter>;

/** Publishing many at once: the picked ones, or every draft the list's filters match. Taking many off the site is by
 * picking only. `dryRun` answers how many it would be. */
export const bulkPublish = z
  .object({ published: z.boolean(), slugs: z.array(z.string().min(1).max(200)).min(1).max(200).optional(), filter: adminCasesFilter.optional(), dryRun: z.boolean().default(false) })
  .refine((b) => (b.slugs ? !b.filter : b.filter && b.published), { message: "Send slugs, or a filter when publishing." });

export const adminCasesQuery = adminCasesFilter.extend({
  sort: z.enum(["updated", "latest", "oldest", "az"]).default("updated"),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(200).default(25),
});

/** "The Evidence Act, 1872" → "evidence-act-1872". */
export function slugify(title: string, year: number) {
  const base = title
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/,?\s*\d{4}\s*$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "law"}-${year}`;
}
