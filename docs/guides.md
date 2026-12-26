# Legal guides

Step-by-step articles on common legal problems (`/guides` on the reader site). Text travels as `{ en, bn }`; bodies are
Markdown, with links to the site's own pages written without a language (`/bd/laws/<slug>/section-<n>`).

## Public

| Route | |
| --- | --- |
| `GET /guides` | `category=all\|money\|land\|family\|criminal\|work\|other`, `page`, `perPage` (≤ 100) → `{ guides, total, page, perPage }`, published ones in the team's order, without bodies |
| `GET /guides/:slug` | `{ guide, more }`: the guide with its body, and three to read next (same topic first); 404 unless published |
| `POST /guides/:slug/read` | counts a read; 204 |

`Guide = { id, slug, title, summary, body?, category, cover, reviewer: { name, title | null } | null, checkedOn, publishedAt, updatedAt, views }`.
`reviewer` is null until a name is filled in. `updatedAt` doesn't move when a read is counted.

## Admin (`guides.view`; changes need `guides.write`, `guides.publish`, `guides.delete`)

| Route | |
| --- | --- |
| `GET /admin/guides` | `status`, `category`, `q`, `page`, `perPage` → `{ guides, total, stats: { published, drafts, views } }` |
| `GET /admin/guides/:id` | one guide (`GDE-00001`) |
| `POST /admin/guides`, `PATCH /admin/guides/:id` | `{ slug?, title, titleBn, summary, summaryBn, body, bodyBn, category, cover, reviewer: { name, nameBn, title, titleBn }, checkedOn, order }`; the slug comes from the English title when empty and can't change once the guide has been published |
| `POST /admin/guides/:id/publish` | `{ published }`; needs title, summary and body in both languages |
| `DELETE /admin/guides/:id` | |

Audit: `guide.create/edit/publish/unpublish/delete`; each expires the reader site's `guides` and `sitemap` tags.

## Import

`npx tsx --env-file=.env scripts/import-guides.ts [--dry-run]` adds `content/guides/*` as drafts. Guides already in the
table are left as they are.
