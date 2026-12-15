import { describe, expect, it } from "vitest";
import { isRecurringBlock, plannedSeriesChange, scopeTargets, shiftIsoDate, type SeriesBlock } from "./blockedTimeSeries";

const mk = (id: string, date: string, seriesId: string | null = "s1"): SeriesBlock => ({ id, date, start: "09:00", end: "10:00", seriesId });
const blocks = [mk("a", "2026-12-07"), mk("b", "2026-12-14"), mk("c", "2026-12-21"), mk("x", "2026-12-14", null), mk("y", "2026-12-14", "s2")];

describe("recurring unavailable time", () => {
  it("offers series options only for blocks that repeat", () => {
    expect(isRecurringBlock(blocks, blocks[1])).toBe(true);
    expect(isRecurringBlock(blocks, blocks[3])).toBe(false);
    expect(isRecurringBlock(blocks, blocks[4])).toBe(false);
  });

  it("this event only covers a single occurrence", () => {
    expect(scopeTargets(blocks, blocks[1], "this").map(b => b.id)).toEqual(["b"]);
  });

  it("this and following keeps earlier occurrences untouched", () => {
    expect(scopeTargets(blocks, blocks[1], "following").map(b => b.id)).toEqual(["b", "c"]);
  });

  it("all events covers the whole series and nothing else", () => {
    expect(scopeTargets(blocks, blocks[1], "all").map(b => b.id)).toEqual(["a", "b", "c"]);
  });

  it("applies new times and the same day shift to every covered occurrence", () => {
    expect(plannedSeriesChange(blocks, blocks[1], "following", { date: "2026-12-15", start: "11:00", end: "12:30" })).toEqual([
      { id: "b", date: "2026-12-15", start: "11:00", end: "12:30" },
      { id: "c", date: "2026-12-22", start: "11:00", end: "12:30" },
    ]);
  });

  it("shifts dates across month and year ends", () => {
    expect(shiftIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftIsoDate("2027-03-01", -1)).toBe("2027-02-28");
  });
});
