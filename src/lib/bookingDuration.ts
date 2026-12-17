/**
 * Duration of a meeting booked through the public link without choosing a service.
 *
 * Owner decision: Calendar Settings → default meeting duration (profiles.default_duration)
 * is the single source. booking_availability.session_duration_minutes is only a mirror kept
 * for older database functions and is never read as the truth when the profile value is valid.
 * The break between meetings (buffer_minutes) is a separate setting and is never derived from it.
 */

export const BOOKING_FALLBACK_DURATION = 60;
export const BOOKING_FIRST_SETUP_BUFFER = 10;
export const BOOKING_MAX_DURATION = 1440;

/** A usable duration in whole minutes, or null. */
export function validBookingDuration(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const minutes = Number(value);
  return Number.isSafeInteger(minutes) && minutes >= 1 && minutes <= BOOKING_MAX_DURATION ? minutes : null;
}

export const BOOKING_MAX_BREAK = 480;
export const BOOKING_BREAK_PRESETS = [10, 15, 20, 25, 60] as const;

/**
 * A break typed by the owner: whole minutes from 0 (no break) to BOOKING_MAX_BREAK.
 * Blank, negative, fractional or non-numeric input is rejected (null), never rounded.
 */
export function validBookingBreak(value: unknown): number | null {
  const text = String(value ?? "").trim();
  if (!/^\d{1,4}$/.test(text)) return null;
  const minutes = Number(text);
  return minutes <= BOOKING_MAX_BREAK ? minutes : null;
}

/** The break shown for a practice: the first saved row (same order the booking page uses), 10 when none. */
export function savedBookingBreak(rows: { buffer_minutes?: unknown; sort_order?: unknown; weekday?: unknown }[] | null | undefined): number {
  const sorted = [...(rows ?? [])].sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) || (Number(a.weekday) || 0) - (Number(b.weekday) || 0));
  return bookingBuffer(sorted[0]?.buffer_minutes);
}

/** Profile default first; the saved availability value only when the profile has none; then 60. */
export function genericBookingDuration(profileDefault: unknown, availabilityDuration?: unknown): number {
  return validBookingDuration(profileDefault) ?? validBookingDuration(availabilityDuration) ?? BOOKING_FALLBACK_DURATION;
}

/** Keeps the saved break, zero included; 10 minutes only when nothing was saved yet. */
export function bookingBuffer(saved: unknown): number {
  if (saved === null || saved === undefined || saved === "") return BOOKING_FIRST_SETUP_BUFFER;
  const minutes = Number(saved);
  return Number.isSafeInteger(minutes) && minutes >= 0 ? minutes : BOOKING_FIRST_SETUP_BUFFER;
}

/** Duration and break written with every availability row. */
export function bookingSharedSettings(firstRow: { session_duration_minutes?: unknown; buffer_minutes?: unknown } | null | undefined, profileDefault: unknown) {
  return {
    session_duration_minutes: genericBookingDuration(profileDefault, firstRow?.session_duration_minutes),
    buffer_minutes: bookingBuffer(firstRow?.buffer_minutes),
  };
}

const toMinutes = (time: string) => { const [h, m] = time.split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/**
 * Start times offered inside one availability window, before busy time is removed:
 * a meeting must end inside the window, and the next start is one duration plus one break later.
 * Mirrors the slot rule of the database functions; used for explanation and tests.
 */
export function bookingStartTimes(from: string, until: string, duration: number, buffer: number): string[] {
  const d = validBookingDuration(duration);
  if (!d) return [];
  const stride = d + Math.max(0, Math.trunc(Number(buffer) || 0));
  const end = toMinutes(until);
  const starts: string[] = [];
  for (let at = toMinutes(from); at + d <= end; at += stride) starts.push(toTime(at));
  return starts;
}
