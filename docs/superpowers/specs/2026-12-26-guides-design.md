# Legal guides (/guides)

**Why.** AdSense refused lawsboi.com for "low value content": the site is mostly official text. Guides are its own,
lasting content: plain-language, step-by-step answers to common legal problems, in English and Bangla.

**What.** `/guides` (by topic) and `/guides/<slug>` on the reader site, written and published in the admin panel like
legal news. Bodies are Markdown (headings, tables, links to sections). A reviewer's name and designation are optional;
the page shows them only when filled in. "Law checked on" shows the date the text was last compared with the statutes.
Guides carry the same three ad places as news stories, with the same settings.

**Not.** No comments, no reader accounts for writers, no notification when a guide goes out. Nothing is published by
the import: guides arrive as drafts and a person publishes them.

**Approaches.** (1) Its own table and admin page, chosen by the owner: editable without a deploy. (2) Files in the site's
code: quicker, but each correction needs a deploy. (3) A news category: least work, but a dated feed of plain paragraphs
can't hold headings, tables or links.

**Parts.** API: `guides` table, `/guides`, `/admin/guides`, `guides.*` permissions, `scripts/import-guides.ts` loading
`content/guides/*`. Admin: Guides section. Site: pages, navigation, sitemap, Article data for search engines.
