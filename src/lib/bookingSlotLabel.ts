/**
 * Public booking slots are the practice's wall clock stored with a UTC label (same convention as
 * the Calendar). They are therefore formatted in UTC so the hour is never shifted, and the zone
 * that is named is always the practice's own — never "UTC", never the visitor's.
 */
export function bookingSlotSummary(slotIso: string, locale: string, practiceTimezone?: string | null): string {
  const text = new Date(slotIso).toLocaleString(locale, {
    weekday: "long", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });
  return practiceTimezone ? `${text} (${practiceTimezone})` : text;
}

/** Hour and minute of a slot on the practice's clock, e.g. "18:00". */
export function bookingSlotTime(slotIso: string, locale: string): string {
  return new Date(slotIso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}
