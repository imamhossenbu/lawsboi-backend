import { statfs } from "node:fs/promises";
import { db } from "../../../lib/supabase.js";
import { logger } from "../../../lib/logger.js";

// Tells the team's Telegram chat when something stops working, and when it works again. Only a failure counts, not a
// slow answer (those come and go several times a day), and only once a second check a minute later agrees. What has
// been said is kept in site_settings ("health_alerts"), so a restart neither repeats a message nor forgets one. If
// the whole server is down nothing here runs: that needs a monitor outside it.

const NAMES = { site: "Website", database: "Database", storage: "File storage", mail: "Email", disk: "Server disk" } as const;
export type AlertName = keyof typeof NAMES;
export interface Problem {
  down: boolean;
  detail?: string | null;
}

interface Failure {
  fails: number;
  since: string;
  told: boolean;
}
type State = Partial<Record<AlertName, Failure>>;

const KEY = "health_alerts";
const CONFIRM_RUNS = 2;
const DISK_FULL = 80;
const DISK_CLEAR = 75;

let state: State | null = null;

/** What the team has been told so far, read once after a start. */
export async function loadAlerts(): Promise<State> {
  if (state) return state;
  const { data } = await db.from("site_settings").select("value").eq("key", KEY).maybeSingle();
  return (state = (data?.value ?? {}) as State);
}

/** Whether a failure has been seen but not yet told, so the next check should come soon. */
export const confirming = () => Object.values(state ?? {}).some((f) => !f.told);

/** A disk is a problem from 80% (the disk guard's own clean-up starts at 70%) until it is back under 75%. */
export function diskProblem(percent: number | null): Problem {
  if (percent === null) return { down: false };
  return { down: percent >= (state?.disk ? DISK_CLEAR : DISK_FULL), detail: `${percent}% full` };
}

/** How full the server's disk is, as `df` counts it; null when it can't be read. */
export async function diskPercent(): Promise<number | null> {
  try {
    const s = await statfs("/");
    const used = s.blocks - s.bfree;
    return Math.ceil((used / (used + s.bavail)) * 100);
  } catch {
    return null;
  }
}

const clock = (at: number) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).format(at);

function lasted(ms: number) {
  const min = Math.max(1, Math.round(ms / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

/** Takes one run's results and tells the team what changed. `send` answers whether the message went out; one that
 * didn't is tried again on the next run. */
export async function reportHealth(now: Record<AlertName, Problem>, send: (text: string) => Promise<boolean>, at = Date.now()) {
  const before = await loadAlerts();
  const next: State = {};
  for (const name of Object.keys(NAMES) as AlertName[]) {
    const { down, detail } = now[name];
    const past = before[name];
    if (down) {
      const f: Failure = past ? { ...past, fails: past.fails + 1 } : { fails: 1, since: new Date(at).toISOString(), told: false };
      if (!f.told && f.fails >= CONFIRM_RUNS) {
        f.told = await send(`🔴 ${NAMES[name]} ${name === "disk" ? "is filling up" : "is down"}\n${detail ? `${detail.slice(0, 300)}\n` : ""}Since ${clock(Date.parse(f.since))}`);
      }
      next[name] = f;
    } else if (past?.told) {
      const sent = await send(`🟢 ${NAMES[name]} is working again\nIt had a problem for ${lasted(at - Date.parse(past.since))}, from ${clock(Date.parse(past.since))}.`);
      if (!sent) next[name] = past;
    }
  }
  state = next;
  // Only what was said needs to outlive a restart
  const told = (s: State) => Object.keys(s).filter((k) => s[k as AlertName]!.told).join();
  if (told(before) !== told(next)) {
    const { error } = await db.from("site_settings").upsert({ key: KEY, value: next as never });
    if (error) logger.warn({ error: error.message }, "health alert state not saved");
  }
}
