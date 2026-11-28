# Lexi: library first, never a dead end — design

Date: 2026-11-28. Decided with the owner.

## Why
Lexi answered "the provided sources do not contain any information about the Montreal Protocol" — although the
Montreal Protocol is in Lawsboi's own international collection. The assistant only searches Bangladeshi laws and
judgments, and when its sources miss it refuses. The owner wants Lexi to answer from Lawsboi's own library first and
never stop at "sorry", without paying for web search, and to feel like a personal assistant.

## Decisions
- **No web search** (it costs per search on both Gemini and Claude). Model stays Gemini for now; a Claude switch is a
  separate later task.
- **Library = Bangladeshi laws + judgments + the international collection** (`intl_instruments`, `intl_cases`: names,
  category/court, publisher, year, notes — metadata only, no full text is stored). International hits become
  citations that link to Lawsboi's international page for that item (or its official source URL).
- **Never a dead end:** when the library sources don't answer the question (none found, or found but off-topic), Lexi
  says so in one short clause and then answers from its own general legal knowledge. The answer carries
  `basis: "library" | "general" | "mixed"`; the reader UI shows a clear note on general/mixed answers ("Not from the
  Lawsboi library — general knowledge; verify before relying on it" / bn equivalent). General-knowledge sentences are
  never given library citation markers. No invented citations, section numbers or case names.
- **Personal:** the reader's first name in the system prompt (greet/address naturally, not every message); the whole
  conversation's recent turns (not only the previous question) go to the model so follow-ups work; depth by plan —
  Students: plain language with a short example; Pro/Team/University: precise, section- and case-referenced; free:
  clear and concise. Language mirroring (Bangla / English / Banglish) as today.
- Safety unchanged: general legal information, not legal advice; the existing disclaimer stays.

## Out of scope
Web search; switching to Claude; storing international full texts.
