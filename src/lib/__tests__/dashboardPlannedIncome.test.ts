import { describe, expect, it } from "vitest";
import { incomeProgress, plannedMonthIncome } from "@/lib/dashboardSchedule";

// Made-up month shaped like the owner's December reconciliation (no real records).
const completed = [
  ...Array.from({ length: 30 }, () => ({ status: "completed", payment_status: "paid_now", price: 1400 })),
  { status: "completed", payment_status: "paid_now", price: 1250 },
]; // 31 meetings, 43,250
const scheduled = Array.from({ length: 4 }, () => ({ status: "scheduled", payment_status: "unpaid", price: 1400 })); // 5,600
const noShow = { status: "no-show", payment_status: "not_applicable", price: 1400 };
const cancelled = [
  { status: "cancelled", payment_status: "not_applicable", price: 1500 },
  { status: "cancelled", payment_status: "not_applicable", price: 1400 },
]; // 2,900
const received = completed.reduce((s, a) => s + a.price, 0);

describe("Dashboard planned month income", () => {
  it("keeps an unpaid no-show in the plan at its meeting price", () => {
    expect(received).toBe(43250);
    expect(plannedMonthIncome([...completed, ...scheduled, noShow, ...cancelled])).toBe(50250);
    expect(plannedMonthIncome([...completed, ...scheduled, ...cancelled])).toBe(48850);
  });

  it("leaves the no-show as a gap, not as received money", () => {
    const plan = plannedMonthIncome([...completed, ...scheduled, noShow, ...cancelled]);
    expect(plan - received).toBe(7000);
    expect(incomeProgress(received, plan)).toBe(86);
  });

  it("still leaves cancelled meetings out, charged or not", () => {
    expect(plannedMonthIncome(cancelled)).toBe(0);
    expect(plannedMonthIncome([{ status: "cancelled", payment_status: "waiting_for_payment", price: 1400 }])).toBe(0);
  });

  it("counts a no-show the same whether or not it is charged", () => {
    expect(plannedMonthIncome([{ ...noShow, payment_status: "waiting_for_payment" }])).toBe(1400);
    expect(plannedMonthIncome([{ status: "no_show", price: 1400 }])).toBe(1400);
  });

  it("uses the service price only when the meeting has no price of its own", () => {
    const services = [{ id: "svc", price: 1400 }];
    expect(plannedMonthIncome([{ status: "no-show", price: null, service_id: "svc" }], services)).toBe(1400);
    expect(plannedMonthIncome([{ status: "no-show", price: 0, service_id: "svc" }], services)).toBe(0);
  });
});
