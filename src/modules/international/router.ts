import { Router } from "express";
import { db } from "../../lib/supabase.js";
import { caseOf, instrumentOf } from "./shared.js";

// Public: every published instrument and case in one answer (a few hundred short rows), so the reader site can
// filter and search them in the browser without asking again.

export const internationalRouter = Router();

internationalRouter.get("/", async (_req, res) => {
  const [instruments, cases] = await Promise.all([
    db.from("intl_instruments").select("*").eq("published", true).order("sort").order("number"),
    db.from("intl_cases").select("*").eq("published", true).order("sort").order("number"),
  ]);
  if (instruments.error) throw instruments.error;
  if (cases.error) throw cases.error;
  const checked = [...instruments.data, ...cases.data].map((r) => r.checked_at).filter(Boolean).sort().at(-1) ?? null;
  res.json({ instruments: instruments.data.map(instrumentOf), cases: cases.data.map(caseOf), checkedAt: checked });
});
