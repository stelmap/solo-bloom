/** Pure helpers for the Dashboard "Today's schedule" five-row window. */
export type ScheduleState = "past" | "current" | "upcoming";

export type ScheduleItem = { start: number; end: number };

export const SCHEDULE_WINDOW = 5;

export function scheduleState(item: ScheduleItem, nowMin: number): ScheduleState {
  if (item.end <= nowMin) return "past";
  if (item.start <= nowMin) return "current";
  return "upcoming";
}

/**
 * First visible index of the time-following window: one meeting before the
 * current one, otherwise the most recent past meeting, clamped so the window
 * is always full when enough meetings exist. Items must be sorted by start.
 */
export function autoWindowStart(items: ScheduleItem[], nowMin: number, size = SCHEDULE_WINDOW): number {
  const n = items.length;
  if (n <= size) return 0;
  const current = items.findIndex((i) => i.start <= nowMin && i.end > nowMin);
  let start = 0;
  if (current >= 0) start = current - 1;
  else {
    let lastPast = -1;
    items.forEach((i, idx) => { if (i.end <= nowMin) lastPast = idx; });
    start = lastPast;
  }
  return Math.max(0, Math.min(start, n - size));
}

/** First name for the greeting; falls back to empty string. */
export function firstName(fullName?: string | null): string {
  return (fullName ?? "").trim().split(/\s+/)[0] ?? "";
}

export function greetingPart(minutes: number): "morning" | "afternoon" | "evening" {
  if (minutes >= 5 * 60 && minutes < 12 * 60) return "morning";
  if (minutes >= 12 * 60 && minutes < 18 * 60) return "afternoon";
  return "evening";
}

/** Percentage of received vs expected; null when there is no valid base. */
export function incomeProgress(received: number, expected: number): number | null {
  if (!(expected > 0)) return null;
  return Math.round((received / expected) * 100);
}

/** Rows of the Dashboard "Unpaid meetings" list shown without the finance module. */
export const UNPAID_PREVIEW_ROWS = 3;

/**
 * Dashboard "Unpaid meetings" list by entitlement: with the finance module every row is
 * reachable (scrolling list) and "View all" is offered; without it only the first three rows
 * exist in the page at all (not merely hidden) and there is no "View all" link.
 */
export function unpaidRowsForAccess<T>(rows: T[], hasFinance: boolean) {
  const visible = hasFinance ? rows : rows.slice(0, UNPAID_PREVIEW_ROWS);
  return { rows: visible, total: rows.length, capped: !hasFinance && rows.length > UNPAID_PREVIEW_ROWS, canViewAll: hasFinance };
}

export type MeetingLifecycle = "booked" | "confirmed" | "completed" | "no_show" | "cancelled";

/** Saved appointment status → the lifecycle label Calendar uses; never derived from the clock. */
export function meetingLifecycle(status?: string | null): MeetingLifecycle {
  switch (status) {
    case "completed": return "completed";
    case "cancelled": return "cancelled";
    case "no-show": return "no_show";
    case "confirmed": return "confirmed";
    default: return "booked";
  }
}

/**
 * Identity of a row in today's schedule: a group occurrence is one row per group meeting
 * (same id Calendar uses); every other appointment is its own row, so two different
 * appointments of the same client at the same time are never merged.
 */
export function todayRowKey(a: { id: string; group_session_id?: string | null }): string {
  return a.group_session_id ? `g:${a.group_session_id}` : `a:${a.id}`;
}
