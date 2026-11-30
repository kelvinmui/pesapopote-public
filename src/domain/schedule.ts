/**
 * Calendar helpers in Africa/Nairobi (UTC+3, no DST).
 */

const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1_000;
const DAY_MS = 24 * 60 * 60 * 1_000;

/** Nairobi calendar month ("YYYY-MM") and day of month for an instant. */
export function nairobiMonthDay(now: Date): { month: string; day: number } {
  const iso = new Date(now.getTime() + NAIROBI_OFFSET_MS).toISOString();
  return { month: iso.slice(0, 7), day: Number(iso.slice(8, 10)) };
}

/** Monday-based (ISO) week number since the epoch, in Nairobi time. */
function nairobiWeekIndex(at: Date): number {
  // 1970-01-01 was a Thursday; shifting by 3 days puts week breaks on Monday.
  return Math.floor((at.getTime() + NAIROBI_OFFSET_MS + 3 * DAY_MS) / (7 * DAY_MS));
}

/**
 * Saving streak: consecutive ISO weeks (Nairobi) with at least one deposit,
 * counted back from the current week, or from last week when the current
 * week has no deposit yet (so a streak does not reset on Monday morning).
 */
export function streakWeeks(depositTimes: Date[], now: Date): number {
  const weeks = new Set(depositTimes.map(nairobiWeekIndex));
  let week = nairobiWeekIndex(now);
  if (!weeks.has(week)) {
    week -= 1;
  }
  let streak = 0;
  while (weeks.has(week)) {
    streak += 1;
    week -= 1;
  }
  return streak;
}
