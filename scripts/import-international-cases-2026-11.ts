import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { db } from "../src/lib/supabase.js";
import { normalName } from "./lib/intl-keys.js";

// Adds international cases from the courts' own sites, with the full text of their judgments and opinions
// (scripts/international-texts: cases_harvest.py lists them, cases_text.py reads the texts into case-texts/, which
// stays out of git). A case already in the table is matched on its court and reference (leading zeros aside:
// ICTR-96-04 is ICTR-96-4), else its court and name brought to a common form; it gets the text and the court's page,
// and keeps its name. Safe to run again: nothing is added twice.
// A case that already has its text keeps it (FORCE=1 writes the texts again).
//   npx tsx --env-file=.env scripts/import-international-cases-2026-11.ts [court…]

const force = process.env.FORCE === "1";
/** Whole judgements run to megabytes, past what the API's statement time allows: those go in over the database
 * connection itself (DATABASE_URL), the text passed as a psql variable so it is quoted safely. */
function writeBody(id: string, body: string) {
  const file = `${tmpdir()}/intl-case-${id}.txt`;
  writeFileSync(file, body);
  const sql = `\\set body \`cat '${file}'\`\nupdate public.intl_cases set body = :'body' where id = '${id}';\n`;
  execFileSync("psql", ["-v", "ON_ERROR_STOP=1", "-X", "-q", process.env.DATABASE_URL!], { input: sql, stdio: ["pipe", "ignore", "inherit"] });
  unlinkSync(file);
}

const dir = new URL("./international-texts/", import.meta.url).pathname;
type Harvested = { court: string; ref: string; name: string; kind: string; year: number | null; url: string; chamber?: string };
type Report = { court: string; ref: string; status: "fetched" | "failed"; file?: string; reason?: string };

const courts = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(dir).filter((f) => /^cases-harvest-\w+\.json$/.test(f)).map((f) => f.slice(14, -5)).filter((c) => c !== "icj"); // ICJ cases keep their link to the court (its PDFs refuse automated downloads)
const refKey = (court: string, ref: string) => `${court}|${ref.toLowerCase().replace(/\b0+(\d)/g, "$1").replace(/[^a-z0-9/]+/g, " ").trim()}`;
const nameKey = (court: string, name: string) => `${court}|${normalName(name)}`;

// Only whether a row has its text, not the text: the judgments together run to hundreds of megabytes
const existing: { id: string; court: string; case_ref: string; name: string; has_text: boolean | null }[] = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db.from("intl_cases").select("id,court,case_ref,name,has_text").range(from, from + 999);
  if (error) throw error;
  existing.push(...data);
  if (data.length < 1000) break;
}
// A reference several cases share ("Situation: Uganda" at the ICC) says nothing about which case it is: name only then
const shared = (ref: string) => !ref || /^(situation|portal)\b/i.test(ref);
const byRef = new Map(existing.filter((r) => !shared(r.case_ref)).map((r) => [refKey(r.court, r.case_ref), r]));
const byName = new Map(existing.map((r) => [nameKey(r.court, r.name), r]));
const sortBase: Record<string, number> = { icj: 1000, itlos: 2000, icc: 3000, pca: 4000, irmct: 5000, ecthr: 6000, iacthr: 7000, african: 8000, cjeu: 9000 };

for (const court of courts) {
  const harvested = JSON.parse(readFileSync(`${dir}cases-harvest-${court}.json`, "utf8")) as Harvested[];
  const reportFile = `${dir}case-texts/report-${court}.json`;
  const report = existsSync(reportFile) ? (JSON.parse(readFileSync(reportFile, "utf8")) as Report[]) : [];
  const texts = new Map(report.filter((r) => r.status === "fetched" && r.file).map((r) => [r.ref, `${dir}case-texts/${court}/${r.file}`]));
  let added = 0, updated = 0, withText = 0;
  for (const [i, c] of harvested.entries()) {
    // From the report, or (a run still going, or stopped) the text file itself, named as cases_text.py names it
    const fileKey = `${c.court}_${c.ref}`.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 120);
    const file = texts.get(c.ref) ?? `${dir}case-texts/${court}/${fileKey}.txt`;
    const body = file && existsSync(file) ? readFileSync(file, "utf8") : "";
    if (body) withText++;
    const big = body.length > 500_000;
    const fields = {
      url: c.url,
      source_url: body ? c.url : "",
      ...(body && { ...(!big && { body }), link_status: "verified", checked_at: new Date().toISOString(), http_status: 200 }),
    };
    const same = (shared(c.ref) ? undefined : byRef.get(refKey(c.court, c.ref))) ?? byName.get(nameKey(c.court, c.name));
    if (same) {
      // Never replace a text that is there with nothing; a text that is there stays unless FORCE=1
      if (same.has_text && (!body || !force)) continue;
      const { error } = await db.from("intl_cases").update(fields).eq("id", same.id);
      if (error) throw error;
      if (big) writeBody(same.id, body);
      updated++;
    } else {
      const row = {
        court: c.court, case_ref: c.ref, name: c.name, kind: c.kind, year: c.year, ...fields,
        link_status: body ? "verified" : "pattern",
        notes: c.chamber === "Grand Chamber" ? "Grand Chamber" : "",
        sort: (sortBase[c.court] ?? 9500) + i,
        published: true,
      };
      const { data, error } = await db.from("intl_cases").insert(row).select("id,court,case_ref,name,has_text").single();
      if (error) throw error;
      if (big) writeBody(data.id, body);
      if (!shared(data.case_ref)) byRef.set(refKey(data.court, data.case_ref), data);
      byName.set(nameKey(data.court, data.name), data);
      added++;
    }
  }
  console.log(`${court}: ${harvested.length} listed — ${added} added, ${updated} already there (updated), ${withText} with full text.`);
}
