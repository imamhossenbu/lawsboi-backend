import type { Tables } from "../../types/database.js";

// Legal guides: step-by-step articles on common legal problems, in both languages, with Markdown bodies.

export type GuideRow = Tables<"guides">;
export const guideCategories = ["money", "land", "family", "criminal", "work", "other"] as const;

const text = (en: string, bn: string) => ({ en, bn: bn || en });

/** Who checked the guide, or null: a name is what makes the line show, the designation is extra. */
export function reviewerOf(g: Pick<GuideRow, "reviewer_name" | "reviewer_name_bn" | "reviewer_title" | "reviewer_title_bn">) {
  const name = g.reviewer_name || g.reviewer_name_bn;
  if (!name) return null;
  const title = g.reviewer_title || g.reviewer_title_bn;
  return { name: text(name, g.reviewer_name_bn), title: title ? text(title, g.reviewer_title_bn) : null };
}

/** A guide as the reader site shows it; `full` adds the body. */
export function guideOf(g: GuideRow, full = false) {
  return {
    id: g.public_id,
    slug: g.slug,
    title: text(g.title, g.title_bn),
    summary: text(g.summary, g.summary_bn),
    ...(full ? { body: text(g.body, g.body_bn) } : {}),
    category: g.category,
    cover: g.cover_url,
    reviewer: reviewerOf(g),
    checkedOn: g.checked_on,
    publishedAt: g.published_at,
    updatedAt: g.updated_at,
    views: g.views,
  };
}

/** Latin letters, digits and single hyphens: the guide's address, the same in both languages. */
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** "Bail in Bangladesh: how to apply" → "bail-in-bangladesh-how-to-apply" */
export function guideSlug(title: string) {
  return title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-+|-+$/g, "") || "guide";
}
