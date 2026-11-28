import { activeTeamPlanOf } from "../modules/billing/team.js";
import { orgForIp, type OrgShape } from "../modules/orgs/service.js";
import { db } from "./supabase.js";

// The one answer to "what may this account do": every gate (questions, PDFs, cases) asks here instead of reading plans itself.

export interface Entitlements {
  planId: string;
  kind: "personal" | "team" | "university";
  /** null = unlimited */
  dailyQuestions: number | null;
  dailyPdfs: number;
  /** null = all cases */
  monthlyCaseAllowance: number | null;
  /** price_monthly > 0; staff count as paid, as the reading access does */
  paid: boolean;
  /** The licensed organization this reader is on campus of; null otherwise */
  org: OrgShape | null;
}

const PLAN = "id,kind,daily_questions,daily_pdfs,monthly_case_allowance,price_monthly";
type PlanShape = { id: string; kind: string; daily_questions: number | null; daily_pdfs: number; monthly_case_allowance: number | null; price_monthly: number };

const shape = (p: PlanShape, paid = p.price_monthly > 0, org: OrgShape | null = null): Entitlements => ({
  planId: p.id,
  kind: p.kind as Entitlements["kind"],
  dailyQuestions: p.daily_questions,
  dailyPdfs: p.daily_pdfs,
  monthlyCaseAllowance: p.monthly_case_allowance,
  paid,
  org,
});

/** The account's plan limits; site staff (team_members) get the pro plan's. */
export async function entitlementsOf(userId: string, ip?: string | null): Promise<Entitlements> {
  const [profile, staff] = await Promise.all([
    db.from("profiles").select(`plan_id, plans(${PLAN})`).eq("id", userId).maybeSingle(),
    db.from("team_members").select("id").eq("id", userId).maybeSingle(),
  ]);
  if (staff.data) {
    const { data: pro } = await db.from("plans").select(PLAN).eq("id", "pro").maybeSingle();
    if (pro) return shape(pro, true);
  }
  let plan = profile.data?.plans as PlanShape | null | undefined;
  // Precedence: staff, then the account's own paid plan, then a team it belongs to, then a campus licence, then its free plan
  if (plan && plan.price_monthly <= 0) {
    const teamPlanId = await activeTeamPlanOf(userId);
    const team = teamPlanId ? (await db.from("plans").select(PLAN).eq("id", teamPlanId).maybeSingle()).data : null;
    if (team) return shape(team, true);
  }
  if (!plan) plan = (await db.from("plans").select(PLAN).eq("id", "free").maybeSingle()).data;
  if (!plan) throw new Error("plans: the free plan is missing");
  // Then a licensed campus network (only when the caller knows the address); limits stay the reader's own until the pools run out.
  // It covers free readers and the Students plan (paid, but capped by a monthly case allowance, so a campus would otherwise
  // give a student less than a free reader); Pro and other uncapped paid plans keep their own shape.
  const campusEligible = plan.price_monthly <= 0 || plan.monthly_case_allowance !== null;
  const org = campusEligible && ip ? await orgForIp(ip) : null;
  if (org) return { ...shape(plan, true, org), kind: "university", monthlyCaseAllowance: null };
  return shape(plan);
}

const DHAKA = 6 * 3_600_000;

/** Days run on Bangladesh time (UTC+6, no daylight saving): the UTC instant of Dhaka's midnight. */
export function dayStart(now = new Date()) {
  const dhaka = new Date(now.getTime() + DHAKA);
  return new Date(Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth(), dhaka.getUTCDate()) - DHAKA);
}
