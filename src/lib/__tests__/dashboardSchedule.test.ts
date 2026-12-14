import { describe, expect, it } from "vitest";
import { autoWindowStart, scheduleState, incomeProgress } from "../dashboardSchedule";

const m = (h: number, min = 0) => h * 60 + min;
const day = [10, 12, 13, 15, 17, 18].map((h) => ({ start: m(h), end: m(h, 50) }));

describe("dashboard schedule window", () => {
  it("shows the previous meeting before the current one (12:20)", () => {
    expect(autoWindowStart(day, m(12, 20))).toBe(0);
  });
  it("moves forward when the 13:00 meeting starts", () => {
    expect(autoWindowStart(day, m(13, 10))).toBe(1);
  });
  it("shows the first five before the day starts", () => {
    expect(autoWindowStart(day, m(8))).toBe(0);
  });
  it("shows the last five after all meetings end", () => {
    expect(autoWindowStart(day, m(22))).toBe(1);
  });
  it("shows every meeting when there are five or fewer", () => {
    expect(autoWindowStart(day.slice(0, 3), m(22))).toBe(0);
  });
  it("derives visual state without touching stored status", () => {
    expect(scheduleState(day[1], m(12, 20))).toBe("current");
    expect(scheduleState(day[0], m(12, 20))).toBe("past");
    expect(scheduleState(day[2], m(12, 20))).toBe("upcoming");
  });
  it("never divides by a zero base", () => {
    expect(incomeProgress(100, 0)).toBeNull();
    expect(incomeProgress(16300, 49800)).toBe(33);
  });
});
