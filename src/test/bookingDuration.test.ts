import { describe, it, expect, vi, beforeEach } from "vitest";

/** In-memory stand-in for the database client: only what the booking sync uses. */
const db = vi.hoisted(() => {
  const state: { tables: Record<string, any[]>; calls: string[]; uid: string } = { tables: {}, calls: [], uid: "owner" };
  let seq = 0;
  const from = (table: string) => {
    const q: any = { op: "select", filters: [] as ((r: any) => boolean)[], payload: null, one: false, max: Infinity };
    const run = () => {
      state.calls.push(`${table}.${q.op}`);
      const rows = () => (state.tables[table] ??= []);
      const match = (r: any) => q.filters.every((f: any) => f(r));
      let out: any[] = [];
      if (q.op === "select") out = rows().filter(match).slice(0, q.max);
      if (q.op === "insert") { out = (Array.isArray(q.payload) ? q.payload : [q.payload]).map((r: any) => ({ id: `new-${++seq}`, ...r })); rows().push(...out); }
      if (q.op === "update") { out = rows().filter(match); out.forEach(r => Object.assign(r, q.payload)); }
      if (q.op === "delete") { out = rows().filter(match); state.tables[table] = rows().filter(r => !out.includes(r)); }
      return { data: q.one ? (out[0] ?? null) : out, error: null };
    };
    const api: any = {
      select: () => api, limit: (n: number) => { q.max = n; return api; }, order: () => api,
      insert: (p: any) => { q.op = "insert"; q.payload = p; return api; },
      update: (p: any) => { q.op = "update"; q.payload = p; return api; },
      delete: () => { q.op = "delete"; return api; },
      eq: (c: string, v: any) => { q.filters.push((r: any) => r[c] === v); return api; },
      neq: (c: string, v: any) => { q.filters.push((r: any) => r[c] !== v); return api; },
      in: (c: string, v: any[]) => { q.filters.push((r: any) => v.includes(r[c])); return api; },
      maybeSingle: () => { q.one = true; return Promise.resolve(run()); },
      then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
    };
    return api;
  };
  return { state, client: { from, auth: { getUser: async () => ({ data: { user: { id: state.uid } }, error: null }) } } };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: db.client }));

import {
  bookingBuffer, bookingSharedSettings, bookingStartTimes, genericBookingDuration, validBookingDuration,
} from "@/lib/bookingDuration";
import { syncBookingAvailabilityFromSchedule, syncBookingDuration } from "@/lib/bookingAvailabilitySync";

const HOURLY = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"];
const row = (weekday: number, over: any = {}) => ({
  id: `r${weekday}-${over.sort_order ?? 0}`, user_id: "owner", weekday, is_enabled: weekday >= 1 && weekday <= 5,
  start_time: "09:00:00", end_time: "18:00:00", sort_order: 0,
  session_duration_minutes: 60, buffer_minutes: 10, min_notice_hours: 24, max_horizon_days: 30, ...over,
});
const seed = (defaultDuration: number | null, rows: any[]) => {
  db.state.calls.length = 0;
  db.state.tables = { profiles: [{ user_id: "owner", default_duration: defaultDuration }], booking_availability: rows.map(r => ({ ...r })) };
};
const rows = () => db.state.tables.booking_availability;
const without = (r: any) => { const { session_duration_minutes, ...rest } = r; return rest; };

beforeEach(() => seed(50, []));

describe("which duration the public link uses without a service", () => {
  it("calendar default wins over an older saved availability value", () => {
    expect(genericBookingDuration(50, 60)).toBe(50);
    expect(genericBookingDuration(60, 50)).toBe(60);
    expect(genericBookingDuration(75, 60)).toBe(75);
  });
  it("falls back to the saved value, then 60, only when the calendar value is unusable", () => {
    for (const bad of [0, -5, null, undefined, "", 12.5, 2000, "abc"]) expect(genericBookingDuration(bad, 45)).toBe(45);
    expect(genericBookingDuration(null, null)).toBe(60);
    expect(validBookingDuration("50")).toBe(50);
  });
  it("the break is separate: saved value kept (zero included), 10 only on first setup", () => {
    expect(bookingBuffer(0)).toBe(0);
    expect(bookingBuffer(30)).toBe(30);
    expect(bookingBuffer(undefined)).toBe(10);
    expect(bookingBuffer(null)).toBe(10);
    expect(bookingSharedSettings({ session_duration_minutes: 60, buffer_minutes: 0 }, 50)).toEqual({ session_duration_minutes: 50, buffer_minutes: 0 });
    expect(bookingSharedSettings(undefined, 50)).toEqual({ session_duration_minutes: 50, buffer_minutes: 10 });
  });
});

describe("start times offered in an empty 09:00–18:00 day", () => {
  it("50 + 10 → nine hourly starts, 09:00 ends 09:50", () => {
    expect(bookingStartTimes("09:00", "18:00", 50, 10)).toEqual(HOURLY);
  });
  it("60 + 10 → seven starts", () => {
    expect(bookingStartTimes("09:00", "18:00", 60, 10)).toEqual(["09:00", "10:10", "11:20", "12:30", "13:40", "14:50", "16:00"]);
  });
  it("zero break and custom hours", () => {
    expect(bookingStartTimes("09:00", "18:00", 50, 0)).toHaveLength(10);
    expect(bookingStartTimes("10:00", "13:00", 50, 10)).toEqual(["10:00", "11:00", "12:00"]);
    expect(bookingStartTimes("15:00", "17:30", 50, 10)).toEqual(["15:00", "16:00"]);
    expect(bookingStartTimes("09:00", "09:40", 50, 10)).toEqual([]);
  });
});

describe("bringing saved availability in line with the calendar default", () => {
  const custom = () => [
    row(0), row(1, { start_time: "10:00:00", end_time: "13:00:00", min_notice_hours: 48, max_horizon_days: 14, buffer_minutes: 0 }),
    row(1, { sort_order: 1, start_time: "15:00:00", end_time: "17:30:00", min_notice_hours: 48, max_horizon_days: 14, buffer_minutes: 0 }),
    row(2, { is_enabled: false }),
  ];

  it("changes only the duration: hours, weekdays, intervals, notice, horizon, break and row ids stay", async () => {
    seed(50, custom());
    const before = custom().map(without);
    expect(await syncBookingDuration("owner", 50)).toBe(true);
    expect(rows().map(r => r.session_duration_minutes)).toEqual([50, 50, 50, 50]);
    expect(rows().map(without)).toEqual(before);
    expect(db.state.calls).not.toContain("booking_availability.delete");
    expect(db.state.calls).not.toContain("booking_availability.insert");
  });

  it("writes nothing when already in line", async () => {
    seed(50, [row(1, { session_duration_minutes: 50 })]);
    expect(await syncBookingDuration("owner", 50)).toBe(false);
    expect(db.state.calls).toEqual(["booking_availability.select"]);
  });

  it("reads the saved calendar default when none is passed, and never writes an invalid one", async () => {
    seed(75, [row(1)]);
    expect(await syncBookingDuration("owner")).toBe(true);
    expect(rows()[0].session_duration_minutes).toBe(75);
    seed(0, [row(1)]);
    expect(await syncBookingDuration("owner", 0)).toBe(false);
    expect(rows()[0].session_duration_minutes).toBe(60);
  });

  it("another practice's rows are never touched", async () => {
    seed(50, [row(1), row(1, { id: "x", user_id: "other" })]);
    await syncBookingDuration("owner", 50);
    expect(rows().find(r => r.id === "x").session_duration_minutes).toBe(60);
  });

  it("changing 50 → 60 and back follows the calendar each time", async () => {
    seed(60, [row(1, { session_duration_minutes: 50 })]);
    await syncBookingDuration("owner", 60);
    expect(rows()[0].session_duration_minutes).toBe(60);
    await syncBookingDuration("owner", 50);
    expect(rows()[0].session_duration_minutes).toBe(50);
  });
});

describe("booking hours rebuilt from the working schedule", () => {
  const schedule = Array.from({ length: 7 }, (_, i) => ({ day_of_week: i + 1, is_working: i < 5, start_time: "09:00", end_time: "18:00" }));

  it("first setup: calendar duration with a 10-minute break (never 60 by default)", async () => {
    seed(50, []);
    await syncBookingAvailabilityFromSchedule("owner", schedule);
    expect(rows()).toHaveLength(7);
    expect(new Set(rows().map(r => `${r.session_duration_minutes}+${r.buffer_minutes}`))).toEqual(new Set(["50+10"]));
  });

  it("existing stale 60: replaced by the calendar duration, break / notice / horizon kept", async () => {
    seed(50, [row(1, { buffer_minutes: 0, min_notice_hours: 48, max_horizon_days: 14 })]);
    await syncBookingAvailabilityFromSchedule("owner", schedule, 50);
    expect(new Set(rows().map(r => [r.session_duration_minutes, r.buffer_minutes, r.min_notice_hours, r.max_horizon_days].join("/")))).toEqual(new Set(["50/0/48/14"]));
  });

  it("the value just saved in the form is used even before the profile row is re-read", async () => {
    seed(50, [row(1)]);
    await syncBookingAvailabilityFromSchedule("owner", schedule, 60);
    expect(new Set(rows().map(r => r.session_duration_minutes))).toEqual(new Set([60]));
  });
});
