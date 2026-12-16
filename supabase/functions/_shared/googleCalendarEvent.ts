// Builds the Google Calendar event for a Solo .Bizz meeting or unavailable time.
// Pure (no Deno APIs) so the app's unit tests cover it.
//
// Privacy rule: the event carries only a generic title, start/end/timezone,
// busy status and (when present) the meeting URL. Client names, contacts,
// notes, prices and payment state must never be passed in or written out.

export type GoogleSourceType = "appointment" | "group_session" | "blocked_time" | "day_off";
export type GoogleEventLanguage = "uk" | "en" | "ru" | "pl" | "fr" | "de";

export type GoogleEventSource = {
  type: GoogleSourceType;
  id: string;
  /** Practice wall clock labelled as UTC (the appointment convention), e.g. 2026-12-18T10:00:00+00:00. */
  wallStart?: string;
  durationMinutes?: number;
  /** YYYY-MM-DD, for a whole day off. */
  date?: string;
  timezone: string;
  language?: GoogleEventLanguage;
  meetingUrl?: string | null;
};

const TITLES: Record<GoogleEventLanguage, { meeting: string; group: string; busy: string; dayOff: string }> = {
  uk: { meeting: "Зустріч — Solo .Bizz", group: "Групова зустріч — Solo .Bizz", busy: "Недоступний час — Solo .Bizz", dayOff: "Вихідний — Solo .Bizz" },
  en: { meeting: "Meeting — Solo .Bizz", group: "Group meeting — Solo .Bizz", busy: "Unavailable — Solo .Bizz", dayOff: "Day off — Solo .Bizz" },
  ru: { meeting: "Встреча — Solo .Bizz", group: "Групповая встреча — Solo .Bizz", busy: "Недоступное время — Solo .Bizz", dayOff: "Выходной — Solo .Bizz" },
  pl: { meeting: "Spotkanie — Solo .Bizz", group: "Spotkanie grupowe — Solo .Bizz", busy: "Niedostępny czas — Solo .Bizz", dayOff: "Dzień wolny — Solo .Bizz" },
  fr: { meeting: "Rendez-vous — Solo .Bizz", group: "Rendez-vous de groupe — Solo .Bizz", busy: "Indisponible — Solo .Bizz", dayOff: "Jour de repos — Solo .Bizz" },
  de: { meeting: "Termin — Solo .Bizz", group: "Gruppentermin — Solo .Bizz", busy: "Nicht verfügbar — Solo .Bizz", dayOff: "Freier Tag — Solo .Bizz" },
};

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DDTHH:mm:ss" with no offset; Google applies the event timezone, so DST is handled there. */
export function wallClockLocal(wallIso: string, addMinutes = 0): string {
  const d = new Date(new Date(wallIso).getTime() + addMinutes * 60_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export function nextDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Deterministic Google event id (allowed characters: a-v and 0-9), so creating
 * the same source twice hits a conflict instead of producing a duplicate.
 */
export function googleEventId(type: GoogleSourceType, id: string): string {
  const prefix = { appointment: "sba", group_session: "sbg", blocked_time: "sbb", day_off: "sbd" }[type];
  return `${prefix}${id.replace(/-/g, "").toLowerCase()}`;
}

export function buildGoogleEvent(source: GoogleEventSource) {
  const titles = TITLES[source.language ?? "en"] ?? TITLES.en;
  const summary =
    source.type === "appointment" ? titles.meeting
    : source.type === "group_session" ? titles.group
    : source.type === "blocked_time" ? titles.busy
    : titles.dayOff;

  const base: Record<string, unknown> = {
    id: googleEventId(source.type, source.id),
    summary,
    transparency: "opaque",
    visibility: "private",
    extendedProperties: { private: { solobizzSource: source.type, solobizzId: source.id } },
  };

  if (source.type === "day_off") {
    if (!source.date) throw new Error("A day off needs a date");
    return { ...base, start: { date: source.date }, end: { date: nextDate(source.date) } };
  }

  if (!source.wallStart || !source.durationMinutes || source.durationMinutes <= 0) {
    throw new Error("A timed event needs a start and a positive duration");
  }
  const event: Record<string, unknown> = {
    ...base,
    start: { dateTime: wallClockLocal(source.wallStart), timeZone: source.timezone },
    end: { dateTime: wallClockLocal(source.wallStart, source.durationMinutes), timeZone: source.timezone },
  };
  const url = (source.meetingUrl ?? "").trim();
  if (/^https:\/\//i.test(url)) event.location = url;
  return event;
}
