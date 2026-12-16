import { afterAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { bookingSlotSummary, bookingSlotTime } from "@/lib/bookingSlotLabel";
import { calendarDate } from "@/lib/calendarClock";
import { isMissingFunction, publicVisits, type VisitStatRow } from "@/lib/publicPageStats";

const ZONES = ["Europe/Warsaw", "Europe/Kyiv", "UTC", "America/New_York", "Asia/Tokyo"];
const realTz = process.env.TZ;
afterAll(() => { if (realTz === undefined) delete process.env.TZ; else process.env.TZ = realTz; });

describe("CRIT-FIX-01 BUG-01/02 — booking time is the practice clock with the practice zone named", () => {
  // Stored convention: 18:00 on the Warsaw practice clock is kept as 18:00 with a UTC label.
  const slot = "2026-12-17T18:00:00+00:00";
  it.each(ZONES)("visitor device in %s: same hour, zone named Europe/Warsaw, never 'UTC'", (zone) => {
    process.env.TZ = zone;
    expect(bookingSlotTime(slot, "en-GB")).toBe("18:00");
    const summary = bookingSlotSummary(slot, "en-US", "Europe/Warsaw");
    expect(summary).toContain("06:00 PM");
    expect(summary).toContain("December 17");
    expect(summary.endsWith("(Europe/Warsaw)")).toBe(true);
    expect(summary).not.toMatch(/UTC|GMT/);
  });
  it.each(ZONES)("calendar puts the same stored value on the 17th at 18:00 for a device in %s (no second shift)", (zone) => {
    process.env.TZ = zone;
    const d = calendarDate(slot);
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2026, 12, 17]);
    expect(new Date(slot).getUTCHours()).toBe(18);
  });
  it.each(ZONES)("clock-change days and late evening keep the stored wall clock in %s", (zone) => {
    process.env.TZ = zone;
    expect(["2027-03-28T01:30:00+00:00", "2027-03-28T03:30:00+00:00"].map((s) => bookingSlotTime(s, "pl-PL"))).toEqual(["01:30", "03:30"]);
    expect(["2027-10-31T02:30:00+00:00", "2027-10-31T03:30:00+00:00"].map((s) => bookingSlotTime(s, "pl-PL"))).toEqual(["02:30", "03:30"]);
    expect(bookingSlotSummary("2026-12-17T23:30:00+00:00", "en-US", "Europe/Warsaw")).toContain("December 17");
    expect(bookingSlotSummary("2027-03-28T03:30:00+00:00", "en-GB", "Europe/Warsaw")).toMatch(/28 March.*03:30 \(Europe\/Warsaw\)$/);
  });
  it("a Kyiv practice is labelled Europe/Kyiv; without a stored zone no zone is invented", () => {
    expect(bookingSlotSummary("2026-12-17T19:00:00+00:00", "uk-UA", "Europe/Kyiv")).toMatch(/19:00 \(Europe\/Kyiv\)$/);
    expect(bookingSlotSummary(slot, "en-GB", null)).not.toMatch(/\(|UTC/);
  });
});

describe("CRIT-FIX-01 BUG-06 — unique visitors across profile and booking pages", () => {
  // Three browsers: one and two open the profile; one continues to booking; two and three open the booking link directly.
  const rows: VisitStatRow[] = [
    { origin: "profile", event_type: "profile_view", visitors: 2, views: 3, first_day: "2026-12-01" },
    { origin: "profile", event_type: "booking_page_view", visitors: 1, views: 1, first_day: "2026-12-01" },
    { origin: "direct", event_type: "booking_page_view", visitors: 2, views: 2, first_day: "2026-12-01" },
    { origin: "profile", event_type: "booking_click", visitors: 1, views: 1, first_day: "2026-12-01" },
  ];
  it("reproduces the defect: adding the page groups gives 5 for 3 browsers", () => {
    const added = rows.filter((r) => r.event_type !== "booking_click").reduce((s, r) => s + r.visitors, 0);
    expect(added).toBe(5);
  });
  it("with the totals row the card shows the 3 distinct browsers; views and clicks are unchanged", () => {
    expect(publicVisits(rows, { visitors: 3, views: 6, click_visitors: 1, first_day: "2026-12-01" }))
      .toEqual({ visitors: 3, visitorsExact: true, views: 6, clicks: 1, firstDay: "2026-12-01" });
  });
  it("without the totals function it never overstates: lower bound, marked as not exact", () => {
    const v = publicVisits(rows, null);
    expect(v.visitors).toBe(2); expect(v.visitorsExact).toBe(false);
    expect(v.visitors).toBeLessThanOrEqual(3);
    expect([v.views, v.clicks]).toEqual([6, 1]);
  });
  it("one page group or no visits is exact; values arriving as text are read as numbers", () => {
    expect(publicVisits([rows[0]], null)).toMatchObject({ visitors: 2, visitorsExact: true });
    expect(publicVisits([], null)).toEqual({ visitors: 0, visitorsExact: true, views: 0, clicks: 0, firstDay: null });
    expect(publicVisits([], { visitors: "4" as any, views: "9" as any, click_visitors: "2" as any, first_day: null })).toMatchObject({ visitors: 4, clicks: 2 });
  });
  it("only a missing function falls back; any other failure is still an error", () => {
    expect(isMissingFunction({ code: "PGRST202", message: "Could not find the function public.get_my_public_page_totals" })).toBe(true);
    expect(isMissingFunction({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isMissingFunction(null)).toBe(false);
  });
  it("the proposed database step only adds a read-only owner-scoped function", () => {
    const sql = readFileSync("docs/analytics/CRIT-FIX-01-visitor-totals.sql", "utf8").split("-- ROLLBACK")[0].replace(/^--.*$/gm, "");
    expect(sql).toMatch(/auth\.uid\(\)/);
    expect(sql).toMatch(/count\(DISTINCT e\.visitor_hash\)/);
    expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE|CREATE TABLE)\b/i);
    expect(sql).not.toMatch(/GRANT[^;]*\banon\b/i);
    expect(sql).not.toMatch(/p_user|p_owner/i);
  });
});
