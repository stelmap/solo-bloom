import { describe, expect, it } from "vitest";
import {
  backoffMinutes, externalBusyFromEvent, instantToWall, isManagedEvent, managedEventDiffers, overlappingMeetingIds, wallToInstant,
} from "../../supabase/functions/_shared/googleCalendarImport";
import { buildGoogleEvent } from "../../supabase/functions/_shared/googleCalendarEvent";
import { busySegmentsByDate, segmentAnchorHour } from "@/lib/googleCalendarBlocks";

const tz = "Europe/Warsaw";
const id = "0b6f2c1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b";

describe("Google events imported as busy time", () => {
  it("keeps only the time range of an external event", () => {
    const busy = externalBusyFromEvent({
      id: "ext1", status: "confirmed",
      start: { dateTime: "2026-12-18T10:30:00+01:00" }, end: { dateTime: "2026-12-18T11:30:00+01:00" },
      ...( { summary: "Dentist with Anna", description: "private", attendees: [{ email: "a@b.c" }] } as any ),
    }, tz)!;
    expect(Object.keys(busy).sort()).toEqual(["endsAt", "googleEventId", "isAllDay", "startsAt", "wallEnd", "wallStart"]);
    expect(busy.wallStart).toBe("2026-12-18T10:30:00.000Z");
    expect(busy.wallEnd).toBe("2026-12-18T11:30:00.000Z");
    expect(busy.startsAt).toBe("2026-12-18T09:30:00.000Z");
  });

  it("ignores free, cancelled, declined and Solo .Bizz's own events", () => {
    const base = { id: "e", start: { dateTime: "2026-12-18T10:00:00Z" }, end: { dateTime: "2026-12-18T11:00:00Z" } };
    expect(externalBusyFromEvent({ ...base, transparency: "transparent" }, tz)).toBeNull();
    expect(externalBusyFromEvent({ ...base, status: "cancelled" }, tz)).toBeNull();
    expect(externalBusyFromEvent({ ...base, attendees: [{ self: true, responseStatus: "declined" }] }, tz)).toBeNull();
    expect(externalBusyFromEvent({ ...base, extendedProperties: { private: { solobizzSource: "appointment" } } }, tz)).toBeNull();
    expect(externalBusyFromEvent({ ...base, id: `sba${id.replace(/-/g, "")}` }, tz)).toBeNull();
    expect(isManagedEvent({ id: "abc123" })).toBe(false);
  });

  it("blocks whole days for an all-day event, end date exclusive", () => {
    const busy = externalBusyFromEvent({ id: "trip", start: { date: "2026-10-21" }, end: { date: "2026-10-24" } }, tz)!;
    expect(busy.isAllDay).toBe(true);
    expect(busy.wallStart).toBe("2026-10-21T00:00:00.000Z");
    expect(busy.wallEnd).toBe("2026-10-24T00:00:00.000Z");
  });

  it("converts across daylight saving changes", () => {
    // Warsaw: UTC+2 in summer, UTC+1 after 25 Oct 2026.
    expect(instantToWall("2026-07-01T08:00:00Z", tz)).toBe("2026-07-01T10:00:00.000Z");
    expect(instantToWall("2026-12-01T08:00:00Z", tz)).toBe("2026-12-01T09:00:00.000Z");
    expect(wallToInstant("2026-07-01T10:00:00Z", tz)).toBe("2026-07-01T08:00:00.000Z");
    expect(wallToInstant("2026-10-26T09:00:00Z", tz)).toBe("2026-10-26T08:00:00.000Z");
    expect(wallToInstant("2027-03-29T09:00:00Z", tz)).toBe("2027-03-29T07:00:00.000Z");
  });
});

describe("Changes made in Google to a Solo .Bizz meeting", () => {
  const expected = buildGoogleEvent({ type: "appointment", id, wallStart: "2026-12-18T10:00:00+00:00", durationMinutes: 50, timezone: tz, language: "en" });

  it("accepts the event when Google holds the same time", () => {
    expect(managedEventDiffers(expected, { id: "x", start: { dateTime: "2026-12-18T10:00:00+01:00" }, end: { dateTime: "2026-12-18T10:50:00+01:00" } }, tz)).toBe(false);
    expect(managedEventDiffers(expected, { id: "x", start: { dateTime: "2026-12-18T09:00:00Z" }, end: { dateTime: "2026-12-18T09:50:00Z" } }, tz)).toBe(false);
  });

  it("flags a moved, shortened, cancelled or missing event for restoring", () => {
    expect(managedEventDiffers(expected, { id: "x", start: { dateTime: "2026-12-18T11:00:00+01:00" }, end: { dateTime: "2026-12-18T11:50:00+01:00" } }, tz)).toBe(true);
    expect(managedEventDiffers(expected, { id: "x", start: { dateTime: "2026-12-18T10:00:00+01:00" }, end: { dateTime: "2026-12-18T10:30:00+01:00" } }, tz)).toBe(true);
    expect(managedEventDiffers(expected, { id: "x", status: "cancelled", start: { dateTime: "2026-12-18T10:00:00+01:00" }, end: { dateTime: "2026-12-18T10:50:00+01:00" } }, tz)).toBe(true);
    expect(managedEventDiffers(expected, undefined, tz)).toBe(true);
  });
});

describe("Overlap warnings and retries", () => {
  it("lists only meetings that overlap external busy time; touching edges do not overlap", () => {
    const blocks = [{ wallStart: "2026-12-18T10:30:00Z", wallEnd: "2026-12-18T11:30:00Z" }];
    expect(overlappingMeetingIds([
      { id: "a", wallStart: "2026-12-18T10:00:00Z", durationMinutes: 50 },
      { id: "b", wallStart: "2026-12-18T11:30:00Z", durationMinutes: 50 },
      { id: "c", wallStart: "2026-12-18T09:30:00Z", durationMinutes: 60 },
    ], blocks)).toEqual(["a"]);
  });

  it("backs off 1, 2, 4… minutes, capped at an hour", () => {
    expect([0, 1, 2, 3, 10].map(backoffMinutes)).toEqual([1, 2, 4, 8, 60]);
  });
});

describe("Busy time in the Calendar grid", () => {
  it("splits a block that crosses midnight into one segment per day", () => {
    const map = busySegmentsByDate([{ id: "b", wall_start: "2026-12-18T22:00:00Z", wall_end: "2026-12-19T01:30:00Z", is_all_day: false }]);
    expect(map["2026-12-18"]).toMatchObject([{ id: "b:2026-12-18", startMin: 1320, endMin: 1440, allDay: false }]);
    expect(map["2026-12-19"]).toMatchObject([{ id: "b:2026-12-19", startMin: 0, endMin: 90, allDay: false }]);
  });

  it("draws an early block from the first visible hour and skips blocks outside the grid", () => {
    expect(segmentAnchorHour({ id: "s", startMin: 0, endMin: 1440, allDay: true, lane: 0, lanes: 1 }, 6, 22)).toBe(6);
    expect(segmentAnchorHour({ id: "s", startMin: 630, endMin: 690, allDay: false, lane: 0, lanes: 1 }, 0, 24)).toBe(10);
    expect(segmentAnchorHour({ id: "s", startMin: 0, endMin: 300, allDay: false, lane: 0, lanes: 1 }, 6, 22)).toBeNull();
  });
});

describe("busy time layout in the Calendar", () => {
  it("puts overlapping busy segments side by side and leaves separate ones full width", async () => {
    const { busySegmentsByDate, overlapsAnyRange } = await import("@/lib/googleCalendarBlocks");
    const byDate = busySegmentsByDate([
      { id: "a", wall_start: "2026-12-18T12:00:00Z", wall_end: "2026-12-18T13:00:00Z", is_all_day: false },
      { id: "b", wall_start: "2026-12-18T12:30:00Z", wall_end: "2026-12-18T13:30:00Z", is_all_day: false },
      { id: "c", wall_start: "2026-12-18T15:00:00Z", wall_end: "2026-12-18T16:00:00Z", is_all_day: false },
    ]);
    const [a, b, c] = byDate["2026-12-18"];
    expect([a.lane, a.lanes, b.lane, b.lanes]).toEqual([0, 2, 1, 2]);
    expect([c.lane, c.lanes]).toEqual([0, 1]);
    expect(overlapsAnyRange(600, 660, [{ startMin: 630, endMin: 690 }])).toBe(true);
    expect(overlapsAnyRange(600, 660, [{ startMin: 660, endMin: 720 }])).toBe(false);
  });
});
