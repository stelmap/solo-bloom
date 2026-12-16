import { describe, expect, it } from "vitest";
import { buildGoogleEvent, googleEventId } from "../../supabase/functions/_shared/googleCalendarEvent";

const id = "0b6f2c1e-3a4d-4e5f-8a9b-0c1d2e3f4a5b";

describe("Google Calendar event for a Solo .Bizz meeting", () => {
  it("carries only a generic title, time, timezone, busy status and meeting URL", () => {
    const event = buildGoogleEvent({
      type: "appointment", id, wallStart: "2026-12-18T10:00:00+00:00", durationMinutes: 50,
      timezone: "Europe/Warsaw", language: "en", meetingUrl: "https://meet.example.com/room",
    });
    expect(Object.keys(event).sort()).toEqual(
      ["end", "extendedProperties", "id", "location", "start", "summary", "transparency", "visibility"],
    );
    expect(event.summary).toBe("Meeting — Solo .Bizz");
    expect(event.transparency).toBe("opaque");
    expect(event.location).toBe("https://meet.example.com/room");
    expect(event).not.toHaveProperty("description");
    expect(event).not.toHaveProperty("attendees");
  });

  it("keeps the practice wall-clock hour across a daylight-saving change", () => {
    const winter = buildGoogleEvent({ type: "appointment", id, wallStart: "2026-03-28T10:00:00+00:00", durationMinutes: 60, timezone: "Europe/Warsaw" });
    const summer = buildGoogleEvent({ type: "appointment", id, wallStart: "2026-03-30T10:00:00+00:00", durationMinutes: 60, timezone: "Europe/Warsaw" });
    expect(winter.start).toEqual({ dateTime: "2026-03-28T10:00:00", timeZone: "Europe/Warsaw" });
    expect(summer.start).toEqual({ dateTime: "2026-03-30T10:00:00", timeZone: "Europe/Warsaw" });
    expect(summer.end).toEqual({ dateTime: "2026-03-30T11:00:00", timeZone: "Europe/Warsaw" });
  });

  it("uses one stable event id per meeting, so a repeat cannot create a duplicate", () => {
    expect(googleEventId("appointment", id)).toBe(googleEventId("appointment", id));
    expect(googleEventId("appointment", id)).toMatch(/^[a-v0-9]{5,}$/);
    expect(googleEventId("appointment", id)).not.toBe(googleEventId("blocked_time", id));
  });

  it("exports a day off as an all-day event with an exclusive end date", () => {
    const event = buildGoogleEvent({ type: "day_off", id, date: "2026-12-31", timezone: "Europe/Warsaw", language: "uk" });
    expect(event.start).toEqual({ date: "2026-12-31" });
    expect(event.end).toEqual({ date: "2027-01-01" });
    expect(event.summary).toBe("Вихідний — Solo .Bizz");
  });

  it("ignores a meeting link that is not https", () => {
    const event = buildGoogleEvent({ type: "group_session", id, wallStart: "2026-12-18T10:00:00+00:00", durationMinutes: 90, timezone: "UTC", meetingUrl: "javascript:alert(1)" });
    expect(event).not.toHaveProperty("location");
  });
});
