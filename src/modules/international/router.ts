import { Router } from "express";
import { db } from "../../lib/supabase.js";
import { notFound } from "../../lib/errors.js";
import { caseDetailOf, caseOf, instrumentDetailOf, instrumentOf } from "./shared.js";

// Public: every published instrument and case in one answer (short rows, the texts left out), so the reader site can
// filter and search them in the browser without asking again; and one entry with its full text, read on Lawsboi.

export const internationalRouter = Router();

// Everything but the texts, which can run to hundreds of pages each
const common = "id,number,public_id,name,name_bn,year,url,link_status,notes,notes_bn,http_status,checked_at,sort,published,has_text,source_url,created_at,updated_at";

/** Every published row of a table, a thousand at a time: the database hands back at most 1,000 rows per request. */
async function allRows(table: "intl_instruments" | "intl_cases", columns: string) {
  const rows: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(columns).eq("published", true).order("sort").order("number").range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

internationalRouter.get("/", async (_req, res) => {
  const [instruments, cases] = await Promise.all([allRows("intl_instruments", `${common},category,publisher`), allRows("intl_cases", `${common},court,case_ref,kind`)]);
  const checked = ([...instruments, ...cases] as { checked_at: string | null }[]).map((r) => r.checked_at).filter(Boolean).sort().at(-1) ?? null;
  res.json({ instruments: (instruments as never[]).map(instrumentOf), cases: (cases as never[]).map(caseOf), checkedAt: checked });
});

/** Long texts (whole judgments run to megabytes) are read in parts of about this many characters. */
export const PART_SIZE = 150_000;

/** Splits a text at paragraph breaks into parts of at most about PART_SIZE characters. */
export function splitParts(text: string, size = PART_SIZE): string[] {
  if (text.length <= size) return [text];
  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + size);
    if (end < text.length) {
      const brk = text.lastIndexOf("\n\n", end);
      if (brk > start + size * 0.5) end = brk;
    }
    parts.push(text.slice(start, end).trim());
    start = end;
  }
  return parts.filter(Boolean);
}

/** The first short line of a part, to name it in the pager. */
const labelOf = (part: string) => (part.split("\n").find((l) => l.trim().length > 3 && l.trim().length <= 90) ?? "").trim();

// The last few long entries read, so moving between parts doesn't fetch megabytes from the database each time
const recent = new Map<string, { at: number; row: Record<string, unknown> }>();

internationalRouter.get("/:id", async (req, res) => {
  const id = req.params.id;
  const instrument = /^INS-\d{4,}$/.test(id);
  if (!instrument && !/^ICS-\d{5,}$/.test(id)) throw notFound("That entry");
  let row = recent.get(id)?.at && Date.now() - recent.get(id)!.at < 60_000 ? recent.get(id)!.row : null;
  if (!row) {
    const { data, error } = await db
      .from(instrument ? "intl_instruments" : "intl_cases")
      .select("*")
      .eq("public_id", id)
      .eq("published", true)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw notFound("That entry");
    row = data as Record<string, unknown>;
    if (String(row.body ?? "").length > PART_SIZE) {
      recent.set(id, { at: Date.now(), row });
      if (recent.size > 12) recent.delete(recent.keys().next().value!);
    }
  }
  const detail = instrument ? instrumentDetailOf(row as never) : caseDetailOf(row as never);
  // One part of a long text at a time (?part=2), with what the pager needs
  const parts = splitParts(detail.body.en);
  const current = Math.min(Math.max(1, Number(req.query.part) || 1), parts.length);
  const item = {
    ...detail,
    body: { en: parts[current - 1] ?? "", bn: detail.body.bn && detail.body.bn.length <= PART_SIZE ? detail.body.bn : detail.body.bn ? splitParts(detail.body.bn)[current - 1] ?? null : null },
    parts: { count: parts.length, current, labels: parts.length > 1 ? parts.map(labelOf) : [] },
  };
  res.json({ kind: instrument ? "instrument" : "case", item });
});
