import { db } from "../../lib/supabase.js";
import { logger } from "../../lib/logger.js";
import { dayStart, entitlementsOf } from "../../lib/entitlements.js";

// Who may read what. Free readers get a monthly allowance of sections and no cases (national or international);
// signed-out visitors a smaller sections allowance and no cases. Students read sections, whole acts and international
// cases freely and national cases up to their plan's monthly allowance; paid plans read everything. Reads are
// counted per account, per device and (signed out) per address, and a device's count holds whoever is signed in on
// it, so rotating free accounts on one phone, or signing out, doesn't open more. Paid plans have a daily ceiling no
// person reads to, which stops a paid account being used to copy the catalogue. Opening something already read
// this period never counts again.

export type AccessKind = "section" | "order" | "judgment" | "text" | "intl";
export type Viewer = "visitor" | "free" | "student" | "paid";
export type Denied = "signin" | "upgrade" | "paid_only" | "daily";

// Cases (national and international) are for paid plans only: visitors and free accounts read none
export const ALLOWANCE = {
  visitor: { section: 10, judgment: 0 },
  free: { section: 30, judgment: 0 },
} as const;
/** A shared address (an office, a mobile network) counts many people, so it gets several visitors' allowance. */
export const ADDRESS_FACTOR = 4;
/** Distinct sections and judgments a paid account opens in a day before it is stopped until tomorrow. */
export const DAILY_CEILING = 400;

export interface AccessCheck {
  kind: AccessKind;
  slug: string;
  n?: string;
  user: string | null;
  device: string | null;
  ip: string | null;
}

export interface Access {
  allowed: boolean;
  reason?: Denied;
  viewer: Viewer;
  /** Counted kinds only: what this period's allowance is and how much of it is used, this read included. */
  used?: number;
  limit?: number;
}

async function viewerOf(user: string | null, ip: string | null): Promise<{ viewer: Viewer; caseAllowance: number | null }> {
  if (!user) return { viewer: "visitor", caseAllowance: null };
  const e = await entitlementsOf(user, ip);
  if (!e.paid) return { viewer: "free", caseAllowance: null };
  return { viewer: e.monthlyCaseAllowance !== null ? "student" : "paid", caseAllowance: e.monthlyCaseAllowance };
}

export const monthStart = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

let warned = false;

export async function checkAccess(c: AccessCheck): Promise<Access> {
  const { viewer, caseAllowance } = await viewerOf(c.user, c.ip);
  const open = viewer === "paid" || viewer === "student";
  if (c.kind === "text") return open ? { allowed: true, viewer } : { allowed: false, reason: "paid_only", viewer };
  if (c.kind === "intl" && open) return { allowed: true, viewer };
  // Students have no sections meter and no international meter
  if (viewer === "student" && c.kind !== "judgment") return { allowed: true, viewer };

  // International cases share the national judgments' bucket (and so the teaser's)
  const kind = c.kind === "judgment" || c.kind === "intl" ? "judgment" : "section";
  const item = c.kind === "intl" ? `intl:${c.slug}` : c.kind === "judgment" ? c.slug : `${c.slug}#${c.kind === "order" ? "O" : ""}${c.n ?? ""}`;

  // No allowance at all (cases for visitors and free accounts): refused outright, nothing counted, even a case read before
  if ((viewer === "visitor" || viewer === "free") && ALLOWANCE[viewer][kind] === 0)
    return { allowed: false, reason: viewer === "visitor" ? "signin" : "upgrade", viewer, used: 0, limit: 0 };

  // Paid: only the daily ceiling, on the account; students: the month's cases, on the account
  // Free and visitors: the month's reads by this account, this device and (signed out) this address
  const account = open;
  const who = account ? [c.user && `user_id.eq.${c.user}`] : [c.user && `user_id.eq.${c.user}`, c.device && `device.eq.${c.device}`, !c.user && c.ip && `ip.eq.${c.ip}`];
  const filters = who.filter(Boolean) as string[];
  if (!filters.length) return { allowed: true, viewer };

  const { data, error } = await db
    .from("reading_access")
    .select("item,user_id,device,ip")
    .eq("kind", kind)
    .gte("at", viewer === "paid" ? dayStart().toISOString() : monthStart())
    .or(filters.join(","))
    .limit(20_000);
  if (error) {
    // Before the migration is applied (or if the database hiccups) reading stays open rather than locking everyone out
    if (!warned) logger.warn({ err: error.message }, "reading_access unavailable; reading allowance not enforced");
    warned = true;
    return { allowed: true, viewer };
  }

  const rows = data ?? [];
  const distinct = (pick: (r: (typeof rows)[number]) => boolean) => new Set(rows.filter(pick).map((r) => r.item));
  const mine = [
    c.user ? distinct((r) => r.user_id === c.user) : null,
    c.device && !account ? distinct((r) => r.device === c.device) : null,
    !c.user && c.ip ? distinct((r) => r.ip === c.ip) : null,
  ];
  const limit = viewer === "paid" ? DAILY_CEILING : viewer === "student" ? caseAllowance! : ALLOWANCE[viewer][kind];
  const limits = [limit, limit, limit * ADDRESS_FACTOR];
  const seen = mine.some((s) => s?.has(item));
  // What the reader sees as used: their account's or device's count (an address's is shared, so only when alone)
  const used = Math.max(mine[0]?.size ?? 0, mine[1]?.size ?? 0) || (mine[2]?.size ?? 0);

  if (!seen && mine.some((s, i) => s && s.size >= limits[i]!)) {
    const reason: Denied = viewer === "paid" ? "daily" : viewer === "visitor" ? "signin" : "upgrade";
    return { allowed: false, reason, viewer, used, limit };
  }
  // Recorded even when seen, so a device read signed out is tied to the account that signs in on it
  const tied = seen && rows.some((r) => r.item === item && r.user_id === c.user && r.device === c.device);
  if (!tied) await db.from("reading_access").insert({ kind, item, user_id: c.user, device: c.device, ip: c.ip });
  return { allowed: true, viewer, used: seen ? used : used + 1, limit };
}
