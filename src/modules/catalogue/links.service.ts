import { unwrap } from "../../lib/errors.js";
import { db } from "../../lib/supabase.js";
import { text, type Text } from "./shared.js";

// The sections, Orders and Rules that go with a provision (public.provision_links, built by
// scripts/build-provision-links.ts): the ones a lawyer reads with it ("related", curated), the ones its text names
// ("cites") and the ones whose text names it ("cited-by").

export type LinkRelation = "related" | "cites" | "cited-by";

export interface ProvisionLink {
  relation: LinkRelation;
  kind: "section" | "order" | "rule";
  law: string;
  lawTitle: Text;
  /** "sections" or "articles": how the law numbers its provisions. */
  unit: string;
  n: string;
  /** A Rule's Order. */
  orderN: string | null;
  roman: string | null;
  title: Text;
  /** Language-neutral path on the public site; the dashboard swaps the prefix. */
  href: string;
}

type Row = { from_law: string; from_kind: string; from_n: string; from_order: string | null; to_law: string; to_kind: string; to_n: string; to_order: string | null; source: string };
type Target = { law: string; kind: "section" | "order" | "rule"; n: string; order: string | null };

const COLS = "from_law,from_kind,from_n,from_order,to_law,to_kind,to_n,to_order,source";
// A much-cited section (Penal Code 302) is named by hundreds of others: enough to read, the closest first
const MAX_LINKS = 40;
const RANK: Record<LinkRelation, number> = { related: 0, cites: 1, "cited-by": 2 };

/** The links of a section, or of an Order with its Rules. */
export async function provisionLinks(law: string, provision: { kind: "section"; n: string } | { kind: "order"; n: string }): Promise<ProvisionLink[]> {
  const mine =
    provision.kind === "section"
      ? (side: "from" | "to") => `and(${side}_law.eq.${law},${side}_kind.eq.section,${side}_n.eq.${provision.n})`
      : (side: "from" | "to") => `and(${side}_law.eq.${law},${side}_kind.eq.order,${side}_n.eq.${provision.n}),and(${side}_law.eq.${law},${side}_kind.eq.rule,${side}_order.eq.${provision.n})`;
  const [out, inbound] = await Promise.all([
    db.from("provision_links").select(COLS).or(mine("from")).limit(500),
    db.from("provision_links").select(COLS).or(mine("to")).limit(500),
  ]);
  // An Order's own Rules are on its page already
  const isSelf = (t: Target) => t.law === law && (provision.kind === "section" ? t.kind === "section" && t.n === provision.n : (t.kind === "order" && t.n === provision.n) || (t.kind === "rule" && t.order === provision.n));
  const found = new Map<string, { target: Target; relation: LinkRelation }>();
  const take = (rows: Row[], side: "from" | "to") => {
    for (const r of rows) {
      const target: Target = side === "to" ? { law: r.to_law, kind: r.to_kind as Target["kind"], n: r.to_n, order: r.to_order } : { law: r.from_law, kind: r.from_kind as Target["kind"], n: r.from_n, order: r.from_order };
      if (isSelf(target)) continue;
      const relation: LinkRelation = r.source === "curated" ? "related" : side === "to" ? "cites" : "cited-by";
      const key = `${target.law}|${target.kind}|${target.order ?? ""}|${target.n}`;
      const had = found.get(key);
      if (!had || RANK[relation] < RANK[had.relation]) found.set(key, { target, relation });
    }
  };
  take(unwrap(out) as Row[], "to");
  take(unwrap(inbound) as Row[], "from");
  if (!found.size) return [];

  const targets = [...found.values()];
  const laws = [...new Set(targets.map((t) => t.target.law))];
  const [lawRows, sectionRows, orderRows] = await Promise.all([
    db.from("laws").select("slug,title,title_bn,unit,views").in("slug", laws).eq("published", true),
    db.from("law_sections").select("law_slug,n,title,title_tr").in("law_slug", laws).in("n", [...new Set(targets.filter((t) => t.target.kind === "section").map((t) => t.target.n))]),
    db.from("law_orders").select("id,law_slug,n,roman,title,title_tr").in("law_slug", laws),
  ]);
  const heads = new Map(unwrap(lawRows).map((l) => [l.slug, l]));
  const sectionTitle = new Map(unwrap(sectionRows).map((s) => [`${s.law_slug}|${s.n}`, text(s.title, s.title_tr)]));
  const orders = unwrap(orderRows);
  const orderOf = (l: string, n: string) => orders.find((o) => o.law_slug === l && o.n === n);
  const ruleOrders = orders.filter((o) => targets.some((t) => t.target.kind === "rule" && t.target.law === o.law_slug && t.target.order === o.n));
  const ruleRows = ruleOrders.length ? unwrap(await db.from("law_rules").select("order_id,n,title,translation").in("order_id", ruleOrders.map((o) => o.id))) : [];
  const ruleTitle = new Map(
    ruleRows.map((r) => {
      const o = ruleOrders.find((x) => x.id === r.order_id)!;
      return [`${o.law_slug}|${o.n}|${r.n}`, text(r.title, (r.translation as { t?: string } | null)?.t)];
    }),
  );

  const links = targets.flatMap(({ target: t, relation }): (ProvisionLink & { views: number })[] => {
    const head = heads.get(t.law);
    if (!head) return [];
    const base = { relation, kind: t.kind, law: t.law, lawTitle: text(head.title, head.title_bn), unit: head.unit, n: t.n, views: Number(head.views) };
    if (t.kind === "section") {
      const title = sectionTitle.get(`${t.law}|${t.n}`);
      return title ? [{ ...base, orderN: null, roman: null, title, href: `/bd/laws/${t.law}/section-${t.n}` }] : [];
    }
    const o = orderOf(t.law, t.kind === "order" ? t.n : t.order!);
    if (!o) return [];
    if (t.kind === "order") return [{ ...base, orderN: o.n, roman: o.roman, title: text(o.title, o.title_tr), href: `/bd/laws/${t.law}/order-${o.n}` }];
    const title = ruleTitle.get(`${t.law}|${o.n}|${t.n}`);
    return title ? [{ ...base, orderN: o.n, roman: o.roman, title, href: `/bd/laws/${t.law}/order-${o.n}#rule-${t.n}` }] : [];
  });
  // Curated first, then what this text names, then what names it; within each, this law first, then the most read
  const num = (n: string) => parseInt(n, 10) || 0;
  links.sort(
    (a, b) =>
      RANK[a.relation] - RANK[b.relation] ||
      Number(b.law === law) - Number(a.law === law) ||
      b.views - a.views ||
      (a.orderN ? num(a.orderN) : 0) - (b.orderN ? num(b.orderN) : 0) ||
      Number(a.kind === "rule") - Number(b.kind === "rule") ||
      num(a.n) - num(b.n),
  );
  return links.slice(0, MAX_LINKS).map(({ views: _views, ...l }) => l);
}
