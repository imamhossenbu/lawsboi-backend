import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readCsv } from "./lib/csv.js";

// Opens every address in data/international/*.csv (GET, browser-like, 20 s, redirects followed) and writes
// data/international/link-check.json: { url: { status, finalUrl, checkedAt } }. status 0 = no answer.
// 2xx means the page is there; 401/403/429 mean the site turned an automated visitor away (not a dead link).
// `--retry` opens again only what didn't answer 2xx/404 last time, one at a time and slowly (the ICJ rate-limits).

const dir = new URL("../data/international/", import.meta.url).pathname;
const urls = new Set<string>();
for (const r of readCsv(dir + "instruments.csv")) urls.add(r.url!);
for (const r of readCsv(dir + "other-cases.csv")) urls.add(r.url!);
for (const r of readCsv(dir + "icj-cases.csv")) urls.add(`https://www.icj-cij.org/case/${r.gl}`);

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
async function check(url: string) {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20_000), headers: { "user-agent": UA, accept: "text/html,application/pdf,*/*" } });
    await res.body?.cancel();
    return { status: res.status, finalUrl: res.url, checkedAt: new Date().toISOString() };
  } catch {
    return { status: 0, finalUrl: url, checkedAt: new Date().toISOString() };
  }
}

const retry = process.argv.includes("--retry");
const file = dir + "link-check.json";
const out: Record<string, Awaited<ReturnType<typeof check>>> = retry && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
const list = [...urls].filter((u) => !retry || !out[u] || ![200, 202, 404].includes(out[u].status));
let next = 0;
await Promise.all(
  Array.from({ length: retry ? 1 : 6 }, async () => {
    while (next < list.length) {
      const url = list[next++]!;
      out[url] = await check(url);
      console.log(out[url].status, url);
      if (retry) await new Promise((r) => setTimeout(r, 2500));
    }
  }),
);
writeFileSync(dir + "link-check.json", JSON.stringify(out, null, 1) + "\n");
const tally: Record<number, number> = {};
for (const v of Object.values(out)) tally[v.status] = (tally[v.status] ?? 0) + 1;
console.log(list.length, "addresses", tally);
