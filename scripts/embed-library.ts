import { createHash } from "node:crypto";
import { db } from "../src/lib/supabase.js";
import { embedTexts, vectorLiteral } from "../src/lib/ai/embed.js";
import { chunkParagraphs, chunkText, embeddedText, provisionText, ruleRef, sectionRef, INTL_CASE_CHARS, type Chunk, type ChunkKind } from "../src/modules/assistant/chunking.js";

// Builds Lexi's semantic index (public.ai_chunks): every published provision, judgment, international instrument
// and case, chunked and embedded. Safe to run again: a chunk whose text hasn't changed (same hash) is kept, the
// rest are embedded again, and parts a source no longer has are deleted.
//   npx tsx --env-file=.env scripts/embed-library.ts [section|rule|judgment|intl_instrument|intl_case …]

const kinds = (process.argv.slice(2).length ? process.argv.slice(2) : ["section", "rule", "judgment", "intl_instrument", "intl_case"]) as ChunkKind[];
// EMBED_LAWS=penal-code-1860,cpc-1908 indexes only those laws' sections; EMBED_PACE_MS waits between batches of 100
// (the model's free tier allows 100 texts a minute)
const onlyLaws = new Set((process.env.EMBED_LAWS ?? "").split(",").map((s) => s.trim()).filter(Boolean));
const pace = Number(process.env.EMBED_PACE_MS ?? 0);
const md5 = (s: string) => createHash("md5").update(s).digest("hex");

interface Source {
  kind: ChunkKind;
  ref: string;
  title: string;
  chunks: Chunk[];
}

/** Every row of a query, a thousand at a time. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

async function* sources(kind: ChunkKind): AsyncGenerator<Source[]> {
  if (kind === "section" || kind === "rule") {
    const laws = new Map((await all<{ slug: string; title: string }>((a, z) => db.from("laws").select("slug,title").eq("published", true).range(a, z))).map((l) => [l.slug, l.title]));
    if (kind === "section") {
      for (const [slug, title] of laws) {
        if (onlyLaws.size && !onlyLaws.has(slug)) continue;
        const rows = await all<{ n: string; title: string; body: unknown }>((a, z) => db.from("law_sections").select("n,title,body").eq("law_slug", slug).order("sort_order").range(a, z));
        yield rows.map((s) => {
          const head = `${title} — Section ${s.n}${s.title ? `: ${s.title}` : ""}`;
          return { kind, ref: sectionRef(slug, s.n), title: head, chunks: chunkText(provisionText(s.body)) };
        });
      }
    } else {
      const orders = await all<{ id: string; law_slug: string; n: string; title: string }>((a, z) => db.from("law_orders").select("id,law_slug,n,title").range(a, z));
      const rules = await all<{ order_id: string; law_slug: string; n: string; title: string; body: unknown }>((a, z) => db.from("law_rules").select("order_id,law_slug,n,title,body").range(a, z));
      const byId = new Map(orders.map((o) => [o.id, o]));
      yield rules.flatMap((r) => {
        const o = byId.get(r.order_id);
        const law = laws.get(r.law_slug);
        if (!o || !law) return [];
        const head = `${law} — Order ${o.n}${o.title ? ` (${o.title})` : ""}, Rule ${r.n}${r.title ? `: ${r.title}` : ""}`;
        return [{ kind, ref: ruleRef(r.law_slug, o.n, r.n), title: head, chunks: chunkText(provisionText(r.body)) }];
      });
    }
  } else if (kind === "judgment") {
    const rows = await all<{ slug: string; title: string; citation: string; paragraphs: unknown }>((a, z) => db.from("judgments").select("slug,title,citation,paragraphs").eq("published", true).range(a, z));
    yield rows.map((j) => ({
      kind,
      ref: j.slug,
      title: `${j.title} (${j.citation})`,
      chunks: chunkParagraphs(Array.isArray(j.paragraphs) ? (j.paragraphs as string[]) : []),
    }));
  } else {
    const table = kind === "intl_instrument" ? "intl_instruments" : "intl_cases";
    const ids = await all<{ public_id: string }>((a, z) => db.from(table).select("public_id").eq("published", true).eq("has_text", true).order("number").range(a, z));
    // Texts are large: read a few at a time
    for (let i = 0; i < ids.length; i += 25) {
      const slice = ids.slice(i, i + 25).map((r) => r.public_id);
      const { data, error } = await db.from(table).select("public_id,name,year,body").in("public_id", slice);
      if (error) throw new Error(error.message);
      yield (data ?? []).map((r) => ({
        kind,
        ref: r.public_id,
        title: `${r.name}${r.year ? ` (${r.year})` : ""}`,
        chunks: chunkText(kind === "intl_case" ? r.body.slice(0, INTL_CASE_CHARS) : r.body),
      }));
    }
  }
}

async function existingHashes(kind: ChunkKind) {
  const rows = await all<{ ref: string; part: number; hash: string }>((a, z) => db.from("ai_chunks").select("ref,part,hash").eq("kind", kind).range(a, z));
  return new Map(rows.map((r) => [`${r.ref}#${r.part}`, r.hash]));
}

let embedded = 0;
let kept = 0;
let removed = 0;

async function index(kind: ChunkKind) {
  const have = await existingHashes(kind);
  const seen = new Set<string>();
  type Pending = { kind: ChunkKind; ref: string; part: number; span_from: number; span_to: number; title: string; hash: string; text: string };
  let pending: Pending[] = [];
  const flush = async () => {
    if (!pending.length) return;
    if (pace) await new Promise((r) => setTimeout(r, pace));
    const vectors = await embedTexts(pending.map((p) => p.text));
    const rows = pending.map((p, i) => ({ kind: p.kind, ref: p.ref, part: p.part, span_from: p.span_from, span_to: p.span_to, title: p.title, hash: p.hash, embedding: vectorLiteral(vectors[i]!), updated_at: new Date().toISOString() }));
    const { error } = await db.from("ai_chunks").upsert(rows as never, { onConflict: "kind,ref,part" });
    if (error) throw new Error(error.message);
    embedded += rows.length;
    process.stdout.write(`${kind}: ${embedded} embedded, ${kept} kept\r`);
    pending = [];
  };
  for await (const batch of sources(kind)) {
    for (const s of batch) {
      for (const c of s.chunks) {
        const key = `${s.ref}#${c.part}`;
        seen.add(key);
        const text = embeddedText(s.title, c.text);
        const hash = md5(text);
        if (have.get(key) === hash) {
          kept++;
          continue;
        }
        pending.push({ kind, ref: s.ref, part: c.part, span_from: c.from, span_to: c.to, title: s.title.slice(0, 300), hash, text });
        if (pending.length >= 100) await flush();
      }
    }
  }
  await flush();
  // Chunks whose source is gone or shrank
  const stale = [...have.keys()].filter((k) => !seen.has(k));
  for (const k of stale) {
    const [ref, part] = k.split("#");
    const { error } = await db.from("ai_chunks").delete().eq("kind", kind).eq("ref", ref!).eq("part", Number(part));
    if (error) throw new Error(error.message);
    removed++;
  }
  console.log(`\n${kind}: ${embedded} embedded, ${kept} unchanged, ${removed} removed`);
  embedded = kept = removed = 0;
}

for (const kind of kinds) await index(kind);
console.log("done");
