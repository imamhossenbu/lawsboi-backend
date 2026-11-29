import { Router } from "express";
import { db } from "../../lib/supabase.js";
import { notFound } from "../../lib/errors.js";
import { caseDetailOf, caseOf, instrumentDetailOf, instrumentOf } from "./shared.js";

// Public: every published instrument and case in one answer (short rows, the texts left out), so the reader site can
// filter and search them in the browser without asking again; and one entry with its full text, read on Lawsboi.

export const internationalRouter = Router();

// Everything but the texts, which can run to hundreds of pages each
const common = "id,number,public_id,name,name_bn,year,url,link_status,notes,notes_bn,http_status,checked_at,sort,published,has_text,source_url,created_at,updated_at";

internationalRouter.get("/", async (_req, res) => {
  const [instruments, cases] = await Promise.all([
    db.from("intl_instruments").select(`${common},category,publisher`).eq("published", true).order("sort").order("number"),
    db.from("intl_cases").select(`${common},court,case_ref,kind`).eq("published", true).order("sort").order("number"),
  ]);
  if (instruments.error) throw instruments.error;
  if (cases.error) throw cases.error;
  const checked = ([...instruments.data, ...cases.data] as unknown as { checked_at: string | null }[]).map((r) => r.checked_at).filter(Boolean).sort().at(-1) ?? null;
  res.json({ instruments: (instruments.data as never[]).map(instrumentOf), cases: (cases.data as never[]).map(caseOf), checkedAt: checked });
});

internationalRouter.get("/:id", async (req, res) => {
  const id = req.params.id;
  const instrument = /^INS-\d{4,}$/.test(id);
  if (!instrument && !/^ICS-\d{5,}$/.test(id)) throw notFound("That entry");
  const { data, error } = await db
    .from(instrument ? "intl_instruments" : "intl_cases")
    .select("*")
    .eq("public_id", id)
    .eq("published", true)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw notFound("That entry");
  res.json(instrument ? { kind: "instrument", item: instrumentDetailOf(data as never) } : { kind: "case", item: caseDetailOf(data as never) });
});
