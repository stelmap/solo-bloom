import { describe, expect, it } from "vitest";
import { externalBusyFromEvent, type GoogleListedEvent } from "../../supabase/functions/_shared/googleCalendarImport";
import { availableSlots, type BlockingInterval } from "@/lib/publicSlots";

// Mocked Google events only. The slot rules are the shared TypeScript mirror of the
// database routine; the routine itself is checked against live data in the audit report.
const tz = "Europe/Warsaw";
const hours = { windowStart: 9 * 60, windowEnd: 20 * 60, durationMinutes: 50, bufferMinutes: 10 };
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const span = (a: string, b: string): BlockingInterval => ({ start: at(a), end: at(b) });

/** Busy minutes of one practice day from Google events, as the import stores them (wall clock). */
function googleBusyOn(day: string, events: GoogleListedEvent[]): BlockingInterval[] {
  const d0 = Date.parse(`${day}T00:00:00.000Z`);
  return events.map((e) => externalBusyFromEvent(e, tz)).filter(Boolean).map((b) => ({
    start: Math.round((Date.parse(b!.wallStart) - d0) / 60_000), end: Math.round((Date.parse(b!.wallEnd) - d0) / 60_000),
  })).filter((b) => b.end > 0 && b.start < 1440);
}
const ev = (id: string, start: string, end: string, extra: Partial<GoogleListedEvent> = {}): GoogleListedEvent =>
  ({ id, status: "confirmed", start: { dateTime: start }, end: { dateTime: end }, ...extra });
const slots = (day: string, internal: BlockingInterval[], events: GoogleListedEvent[]) =>
  availableSlots(hours, [...internal, ...googleBusyOn(day, events)]).map(hm);

describe("public slots = working hours minus internal records minus Google busy time", () => {
  const day = "2026-12-18";
  const internal = [span("10:00", "10:50") /* meeting */, span("13:00", "13:50") /* pending request */,
    span("15:00", "16:00") /* manual block */, span("17:00", "18:30") /* group meeting */];

  it("hides a slot for a partial overlap and keeps touching neighbours", () => {
    const out = slots(day, internal, [ev("a", `${day}T11:15:00+01:00`, `${day}T11:45:00+01:00`), ev("b", `${day}T12:50:00+01:00`, `${day}T13:00:00+01:00`)]);
    expect(out).toEqual(["09:00", "12:00", "14:00", "16:00", "19:00"]);
  });

  it("free, cancelled, declined and mirrored Solo .Bizz events hide nothing", () => {
    const none = slots(day, internal, []);
    const out = slots(day, internal, [
      ev("free", `${day}T09:00:00+01:00`, `${day}T09:50:00+01:00`, { transparency: "transparent" }),
      ev("gone", `${day}T12:00:00+01:00`, `${day}T12:50:00+01:00`, { status: "cancelled" }),
      ev("no", `${day}T14:00:00+01:00`, `${day}T14:50:00+01:00`, { attendees: [{ self: true, responseStatus: "declined" }] }),
      ev("sba0b6f2c1e3a4d4e5f8a9b0c1d2e3f4a5b", `${day}T16:00:00+01:00`, `${day}T16:50:00+01:00`),
      ev("mirror", `${day}T19:00:00+01:00`, `${day}T19:50:00+01:00`, { extendedProperties: { private: { solobizzSource: "appointment" } } }),
      ev("office", `${day}T09:00:00+01:00`, `${day}T18:00:00+01:00`, { eventType: "workingLocation" }),
    ]);
    expect(out).toEqual(none);
    expect(none).toEqual(["09:00", "11:00", "12:00", "14:00", "16:00", "19:00"]);
  });

  it("tentative, out-of-office and focus-time events are busy", () => {
    const out = slots(day, [], [
      ev("maybe", `${day}T09:00:00+01:00`, `${day}T09:30:00+01:00`, { attendees: [{ self: true, responseStatus: "tentative" }] }),
      ev("ooo", `${day}T12:00:00+01:00`, `${day}T14:00:00+01:00`, { eventType: "outOfOffice" }),
      ev("focus", `${day}T19:20:00+01:00`, `${day}T19:40:00+01:00`, { eventType: "focusTime" }),
    ]);
    expect(out).toEqual(["10:00", "11:00", "14:00", "15:00", "16:00", "17:00", "18:00"]);
  });

  it("an all-day busy event hides the whole day, and only the days it covers", () => {
    const trip = [{ id: "trip", start: { date: "2026-12-18" }, end: { date: "2026-12-20" } }];
    expect(slots("2026-12-18", [], trip)).toEqual([]);
    expect(slots("2026-12-19", [], trip)).toEqual([]);
    expect(slots("2026-12-20", [], trip)).toHaveLength(11);
    expect(slots("2026-12-17", [], trip)).toHaveLength(11);
  });

  it("each occurrence of a recurring event hides its own day only", () => {
    const weekly = ["2026-12-11", "2026-12-18", "2026-12-25"].map((d) => ev(`rec_${d.replace(/-/g, "")}T090000Z`, `${d}T10:00:00+01:00`, `${d}T10:50:00+01:00`));
    expect(slots("2026-12-18", [], weekly)).not.toContain("10:00");
    expect(slots("2026-12-25", [], weekly)).not.toContain("10:00");
    expect(slots("2026-12-19", [], weekly)).toContain("10:00");
  });

  it("events from several calendars and in other timezones all count, on the practice clock", () => {
    const out = slots(day, [], [
      ev("work-cal", `${day}T09:00:00+01:00`, `${day}T09:50:00+01:00`),
      ev("family-cal", `${day}T09:00:00-05:00`, `${day}T10:00:00-05:00`), // New York 09:00 = Warsaw 15:00
      ev("utc-cal", `${day}T18:00:00Z`, `${day}T18:30:00Z`),              // Warsaw 19:00
    ]);
    expect(out).toEqual(["10:00", "11:00", "12:00", "13:00", "14:00", "16:00", "17:00", "18:00"]);
  });

  it("keeps the practice hour on both sides of a daylight-saving change", () => {
    // 15:00 Warsaw is 13:00 UTC in summer time and 14:00 UTC after the change on 25 Oct 2026.
    expect(slots("2026-10-23", [], [ev("s", "2026-10-23T13:00:00Z", "2026-10-23T13:50:00Z")])).not.toContain("15:00");
    expect(slots("2026-10-26", [], [ev("w", "2026-10-26T14:00:00Z", "2026-10-26T14:50:00Z")])).not.toContain("15:00");
    expect(slots("2026-10-26", [], [ev("w", "2026-10-26T14:00:00Z", "2026-10-26T14:50:00Z")])).toContain("14:00");
  });

  it("a moved or deleted Google event frees the old time", () => {
    const before = slots(day, [], [ev("x", `${day}T11:00:00+01:00`, `${day}T11:50:00+01:00`)]);
    const moved = slots(day, [], [ev("x", `${day}T12:00:00+01:00`, `${day}T12:50:00+01:00`)]);
    const deleted = slots(day, [], [ev("x", `${day}T11:00:00+01:00`, `${day}T11:50:00+01:00`, { status: "cancelled" })]);
    expect(before).not.toContain("11:00");
    expect(moved).toContain("11:00"); expect(moved).not.toContain("12:00");
    expect(deleted).toContain("11:00");
  });

  it("stores nothing but times for a Google event", () => {
    const busy = externalBusyFromEvent({ ...ev("p", `${day}T11:00:00+01:00`, `${day}T12:00:00+01:00`), ...({ summary: "Doctor", location: "Clinic", description: "x" } as any) }, tz)!;
    expect(JSON.stringify(busy)).not.toMatch(/Doctor|Clinic|description|summary|location/);
  });
});
