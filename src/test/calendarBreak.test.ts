import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory stand-in for the booking_availability table; the live backend is never called.
const db = vi.hoisted(() => ({
  rows: [] as any[],
  writes: [] as any[],
  failUpdate: false,
  blockUpdate: false,
}));

vi.mock("@/integrations/supabase/client", () => {
  const builder = () => {
    const state: any = { op: "select", filters: [] as ((r: any) => boolean)[], patch: null };
    const api: any = {
      select: () => api,
      update: (patch: any) => { state.op = "update"; state.patch = patch; return api; },
      eq: (k: string, v: any) => { state.filters.push((r: any) => r[k] === v); return api; },
      neq: (k: string, v: any) => { state.filters.push((r: any) => r[k] !== v); return api; },
      limit: () => api,
      then: (resolve: any) => {
        const hit = db.rows.filter((r) => state.filters.every((f: any) => f(r)));
        if (state.op === "select") return resolve({ data: hit.map((r) => ({ ...r })), error: null });
        if (db.failUpdate) return resolve({ data: null, error: new Error("network down") });
        if (db.blockUpdate) return resolve({ data: [], error: null });
        hit.forEach((r) => Object.assign(r, state.patch));
        db.writes.push({ patch: state.patch, ids: hit.map((r) => r.id) });
        return resolve({ data: hit.map((r) => ({ id: r.id })), error: null });
      },
    };
    return api;
  };
  return { supabase: { from: () => builder() } };
});

import { syncBookingBreak } from "@/lib/bookingAvailabilitySync";
import {
  BOOKING_BREAK_PRESETS, bookingStartTimes, savedBookingBreak, validBookingBreak,
} from "@/lib/bookingDuration";
import { CALENDAR_BREAK_TEXT, breakChipLabel, calendarBreakText } from "@/i18n/calendarBreakText";

const row = (id: string, weekday: number, extra: any = {}) => ({
  id, user_id: "u1", weekday, sort_order: 0, is_enabled: true, start_time: "10:00:00", end_time: "17:00:00",
  session_duration_minutes: 50, buffer_minutes: 10, min_notice_hours: 48, max_horizon_days: 14, ...extra,
});

beforeEach(() => { db.rows = []; db.writes = []; db.failUpdate = false; db.blockUpdate = false; });

describe("break between sessions — input rule", () => {
  it("accepts whole minutes including 0 and custom values such as 7", () => {
    expect(validBookingBreak("0")).toBe(0);
    expect(validBookingBreak("7")).toBe(7);
    expect(validBookingBreak(60)).toBe(60);
    expect(validBookingBreak(" 15 ")).toBe(15);
  });
  it("rejects blank, negative, fractional, non-numeric and oversized values instead of rounding them", () => {
    for (const bad of ["", "  ", null, undefined, "-5", "2.5", "2,5", "1e2", "abc", "481", "99999"]) {
      expect(validBookingBreak(bad)).toBeNull();
    }
  });
});

describe("break between sessions — what the form shows", () => {
  it("uses the saved value, zero included, and 10 only when nothing is saved", () => {
    expect(savedBookingBreak([row("a", 1, { buffer_minutes: 0 })])).toBe(0);
    expect(savedBookingBreak([row("a", 1, { buffer_minutes: 25 })])).toBe(25);
    expect(savedBookingBreak([])).toBe(10);
    expect(savedBookingBreak(null)).toBe(10);
  });
  it("offers 10, 15, 20, 25 minutes and 1 hour (= 60 minutes)", () => {
    expect([...BOOKING_BREAK_PRESETS]).toEqual([10, 15, 20, 25, 60]);
    expect(BOOKING_BREAK_PRESETS.map((v) => breakChipLabel(v, calendarBreakText("uk"))))
      .toEqual(["10 хв", "15 хв", "20 хв", "25 хв", "1 год"]);
  });
  it("is «Перерва між сесіями» in Ukrainian and never a 'buffer' in any language", () => {
    expect(calendarBreakText("uk").label).toBe("Перерва між сесіями");
    for (const text of Object.values(CALENDAR_BREAK_TEXT)) {
      expect(text.label).not.toMatch(/буфер|buffer|bufor|puffer|tampon/i);
      expect(text.min).toBeTruthy(); expect(text.hour).toBeTruthy();
    }
    expect(Object.keys(CALENDAR_BREAK_TEXT).sort()).toEqual(["de", "en", "fr", "pl", "ru", "uk"]);
    expect(breakChipLabel(60, calendarBreakText("en"))).toBe("1 h");
    expect(breakChipLabel(60, calendarBreakText("ru"))).toBe("1 ч");
  });
});

describe("break between sessions — effect on start times (duration is never lengthened)", () => {
  it("50 + 10: 09:00 ends 09:50 and the next start is 10:00", () => {
    expect(bookingStartTimes("09:00", "18:00", 50, 10).slice(0, 2)).toEqual(["09:00", "10:00"]);
  });
  it("50 + 15: the next start is 10:05", () => {
    expect(bookingStartTimes("09:00", "18:00", 50, 15).slice(0, 3)).toEqual(["09:00", "10:05", "11:10"]);
  });
  it("50 + 0, 50 + 7 and 50 + 60 count the break once", () => {
    expect(bookingStartTimes("09:00", "12:00", 50, 0)).toEqual(["09:00", "09:50", "10:40"]);
    expect(bookingStartTimes("09:00", "12:00", 50, 7)).toEqual(["09:00", "09:57", "10:54"]);
    expect(bookingStartTimes("09:00", "13:00", 50, 60)).toEqual(["09:00", "10:50"]);
  });
});

describe("break between sessions — saving", () => {
  it("changes only the break and leaves hours, days, duration, notice and horizon as saved", async () => {
    db.rows = [row("a", 1), row("b", 2, { start_time: "12:00:00" }), row("c", 3, { is_enabled: false })];
    const before = db.rows.map(({ buffer_minutes, ...rest }) => rest);
    expect(await syncBookingBreak("u1", 15)).toBe("changed");
    expect(db.rows.map((r) => r.buffer_minutes)).toEqual([15, 15, 15]);
    expect(db.rows.map(({ buffer_minutes, ...rest }) => rest)).toEqual(before);
    expect(db.writes).toEqual([{ patch: { buffer_minutes: 15 }, ids: ["a", "b", "c"] }]);
  });
  it("saves zero as no break", async () => {
    db.rows = [row("a", 1)];
    expect(await syncBookingBreak("u1", 0)).toBe("changed");
    expect(db.rows[0].buffer_minutes).toBe(0);
  });
  it("writes nothing when the value is already saved, and never touches another practice", async () => {
    db.rows = [row("a", 1, { buffer_minutes: 20 }), row("z", 1, { user_id: "u2", buffer_minutes: 5 })];
    expect(await syncBookingBreak("u1", 20)).toBe("same");
    expect(db.writes).toEqual([]);
    await syncBookingBreak("u1", 25);
    expect(db.rows.find((r) => r.id === "z").buffer_minutes).toBe(5);
  });
  it("reports first setup instead of pretending to save", async () => {
    expect(await syncBookingBreak("u1", 15)).toBe("none");
  });
  it("fails loudly on an invalid value, a failed write or a write that changed nothing", async () => {
    db.rows = [row("a", 1)];
    await expect(syncBookingBreak("u1", -1)).rejects.toThrow();
    await expect(syncBookingBreak("u1", 2.5)).rejects.toThrow();
    db.failUpdate = true;
    await expect(syncBookingBreak("u1", 15)).rejects.toThrow("network down");
    db.failUpdate = false; db.blockUpdate = true;
    await expect(syncBookingBreak("u1", 15)).rejects.toThrow();
    expect(db.rows[0].buffer_minutes).toBe(10);
  });
});
