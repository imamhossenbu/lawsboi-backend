// Model calls open to visitors who aren't signed in (search, drafts): so many a day for everyone together and so many
// for one visitor in ten minutes, kept in memory. What asks for one must have something to show without it.

const DAY = 24 * 3_600_000;
const PER_DAY = 1_500;
const PER_VISITOR = 15;
const VISITOR_WINDOW = 10 * 60_000;

let day = { from: 0, used: 0 };
const visitors = new Map<string, { from: number; used: number }>();

/** Takes one model call from today's and the visitor's allowance; false when either is spent. */
export function takeModelCall(visitor: string, now = Date.now()): boolean {
  if (now - day.from > DAY) day = { from: now, used: 0 };
  const mine = visitors.get(visitor);
  const current = mine && now - mine.from <= VISITOR_WINDOW ? mine : { from: now, used: 0 };
  if (day.used >= PER_DAY || current.used >= PER_VISITOR) return false;
  day.used += 1;
  current.used += 1;
  if (visitors.size > 10_000) visitors.clear();
  visitors.set(visitor, current);
  return true;
}
