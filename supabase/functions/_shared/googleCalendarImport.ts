// Pure helpers for reading Google Calendar events (no Deno APIs, unit-tested from the app).
//
// Privacy rule: an external event becomes a busy time range only. Titles,
// descriptions, attendees and locations are never requested or stored.

export type GoogleListedEvent = {
  id: string;
  status?: string;
  transparency?: string;
  eventType?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  attendees?: Array<{ self?: boolean; responseStatus?: string }>;
  extendedProperties?: { private?: Record<string, string> };
};

export type ExternalBusy = {
  googleEventId: string;
  startsAt: string;
  endsAt: string;
  wallStart: string;
  wallEnd: string;
  isAllDay: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");

function partsIn(tz: string, ms: number) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const v = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute"), v("second"));
}

/** A real instant as the practice wall clock labelled UTC (the appointment convention). */
export function instantToWall(iso: string, tz: string): string {
  return new Date(partsIn(tz, new Date(iso).getTime())).toISOString();
}

/** The real instant of a practice wall clock (labelled UTC) in the given timezone; DST-safe. */
export function wallToInstant(wallIso: string, tz: string): string {
  const wall = new Date(wallIso).getTime();
  let guess = wall;
  for (let i = 0; i < 3; i++) guess -= partsIn(tz, guess) - wall;
  return new Date(guess).toISOString();
}

export function isManagedEvent(ev: GoogleListedEvent): boolean {
  return Boolean(ev.extendedProperties?.private?.solobizzSource) || /^sb[abgd][0-9a-f]{32}$/.test(ev.id ?? "");
}

/** Busy range for an external event, or null when it must not block time. */
export function externalBusyFromEvent(ev: GoogleListedEvent, tz: string): ExternalBusy | null {
  if (!ev?.id || ev.status === "cancelled") return null;
  if (ev.transparency === "transparent") return null; // marked "free" in Google
  if (ev.eventType === "workingLocation" || ev.eventType === "birthday") return null;
  if (isManagedEvent(ev)) return null; // our own exported events
  if (ev.attendees?.some((a) => a.self && a.responseStatus === "declined")) return null;

  if (ev.start?.date && ev.end?.date) {
    const s = `${ev.start.date}T00:00:00.000Z`;
    const e = `${ev.end.date}T00:00:00.000Z`; // Google's end date is exclusive
    if (!(Date.parse(e) > Date.parse(s))) return null;
    return { googleEventId: ev.id, startsAt: wallToInstant(s, tz), endsAt: wallToInstant(e, tz), wallStart: s, wallEnd: e, isAllDay: true };
  }
  if (!ev.start?.dateTime || !ev.end?.dateTime) return null;
  const startsAt = new Date(ev.start.dateTime).toISOString();
  const endsAt = new Date(ev.end.dateTime).toISOString();
  if (!(Date.parse(endsAt) > Date.parse(startsAt))) return null;
  return { googleEventId: ev.id, startsAt, endsAt, wallStart: instantToWall(startsAt, tz), wallEnd: instantToWall(endsAt, tz), isAllDay: false };
}

/** True when the event Google holds no longer matches the time Solo .Bizz expects. */
export function managedEventDiffers(expected: Record<string, any>, listed: GoogleListedEvent | undefined, tz: string): boolean {
  if (!listed || listed.status === "cancelled") return true;
  if (expected.start?.date) {
    return listed.start?.date !== expected.start.date || listed.end?.date !== expected.end?.date;
  }
  if (!listed.start?.dateTime || !listed.end?.dateTime) return true;
  const want = (local: string) => Date.parse(wallToInstant(`${local}Z`, expected.start?.timeZone ?? tz));
  return Date.parse(listed.start.dateTime) !== want(expected.start.dateTime)
    || Date.parse(listed.end.dateTime) !== want(expected.end.dateTime);
}

/** Retry delay for a failed export: 1, 2, 4 … capped at 60 minutes. */
export function backoffMinutes(attempts: number): number {
  return Math.min(60, 2 ** Math.max(0, attempts));
}

export function syncWindow(nowMs: number) {
  const day = 86_400_000;
  return { timeMin: new Date(nowMs - day).toISOString(), timeMax: new Date(nowMs + 180 * day).toISOString() };
}

/** Meetings (wall clock) that overlap any external busy range. */
export function overlappingMeetingIds(
  meetings: Array<{ id: string; wallStart: string; durationMinutes: number }>,
  blocks: Array<{ wallStart: string; wallEnd: string }>,
): string[] {
  const ranges = blocks.map((b) => [Date.parse(b.wallStart), Date.parse(b.wallEnd)] as const);
  return meetings.filter((m) => {
    const s = Date.parse(m.wallStart);
    const e = s + m.durationMinutes * 60_000;
    return ranges.some(([bs, be]) => bs < e && be > s);
  }).map((m) => m.id);
}
