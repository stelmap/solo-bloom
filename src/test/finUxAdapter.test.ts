import { describe, it, expect } from "vitest";
import { monthFigures } from "@/lib/finUx";
import { buildMonthInput, expenseDay, trendMonths } from "@/lib/finUxAdapter";
import { fx, FX_LANGS } from "@/i18n/finUxText";

// Fictional rows in the shape the finance pages load. No real data.
const M = "2026-12"; const ASOF = "2026-12-16";
const inc = (id: string, date: string, amount: number, x: any = {}) => ({ id, date, amount, status: "confirmed", source: "manual", ...x });
const exp = (id: string, date: string, amount: number, x: any = {}) => ({ id, date, amount, category: "rent", payment_status: "unpaid", instance_status: "planned", is_template: false, ...x });
const apt = (id: string, at: string, status: string, x: any = {}) => ({ id, scheduled_at: `${at}T10:00:00+00:00`, status, price: 60, payment_status: "unpaid", clients: { name: "Fictional" }, ...x });
const debt = (appointment_id: string, amount: number, x: any = {}) => ({ id: `d-${appointment_id}-${amount}`, kind: "individual", appointment_id, amount, ...x });

const approved = () => ({
  month: M, asOf: ASOF, currency: "EUR",
  income: [inc("i1", "2026-12-02", 180), inc("i2", "2026-12-09", 240)],
  expenses: [exp("e1", "2026-12-01", 300, { payment_status: "paid", instance_status: "paid", paid_date: "2026-12-03" }), exp("e2", "2026-12-28", 300)],
  appointments: [
    ...Array.from({ length: 8 }, (_, i) => apt(`p${i}`, `2026-12-0${i + 1}`, "completed", { payment_status: "paid_now" })),
    apt("u1", "2026-12-10", "completed", { payment_status: "waiting_for_payment" }), apt("u2", "2026-12-12", "completed", { payment_status: "waiting_for_payment" }),
  ],
  debts: [debt("u1", 60), debt("u2", 60)],
});
const fig = (a = approved()) => monthFigures(buildMonthInput(a));

describe("FIN-UX-01 real-data adapter", () => {
  it("reproduces the approved example: €420 of €600 = 70%, €180 left, €120 pending, €60 after payment, +€120, forecast −€60, €30 per meeting", () => {
    const f = fig();
    expect(f.received).toBe(420); expect(f.totalExpenses).toBe(600); expect(f.coverage.pct).toBe(70);
    expect(f.coverage.remaining).toBe(180); expect(f.coverage.pending).toBe(120); expect(f.coverage.remainingAfterPending).toBe(60);
    expect(f.paidExpenses).toBe(300); expect(f.unpaidExpenses).toBe(300); expect(f.difference).toBe(120);
    expect(f.forecast).toBe(-60); expect(f.completedMeetings).toBe(10); expect(f.costPerMeeting).toBe(30);
  });

  it("after the €120 payment: forecast unchanged −€60, coverage 90%, €60 left", () => {
    const a = approved(); a.income.push(inc("i3", "2026-12-16", 120)); a.debts = [];
    const f = fig(a);
    expect(f.forecast).toBe(-60); expect(f.coverage.pct).toBe(90); expect(f.coverage.remaining).toBe(60); expect(f.pending.amount).toBe(0);
  });

  it("D1: a month without expense rows is 'not entered', never 'no expenses' and never 0%", () => {
    const a = approved(); a.expenses = [];
    const f = fig(a);
    expect(f.coverage.state).toBe("missing"); expect(f.coverage.pct).toBeNull(); expect(f.received).toBe(420);
  });

  it("D2: a paid expense counts in the month it was actually paid; an unpaid one in its planned month", () => {
    const paidLate = exp("x", "2026-11-28", 100, { payment_status: "paid", instance_status: "paid", paid_date: "2026-12-04" });
    expect(expenseDay(paidLate)).toBe("2026-12-04");
    expect(expenseDay(exp("y", "2026-11-28", 100))).toBe("2026-11-28");
    const a = approved(); a.expenses.push(paidLate);
    expect(fig(a).paidExpenses).toBe(400);
    const nov = monthFigures(buildMonthInput({ ...a, month: "2026-11", asOf: "2026-11-30" }));
    expect(nov.paidExpenses).toBe(0); expect(nov.totalExpenses).toBe(0);
  });

  it("D2: a paid expense without a payment date keeps its planned date and is reported, not guessed", () => {
    const a = approved(); a.expenses.push(exp("z", "2026-12-05", 50, { payment_status: "paid", instance_status: "paid", paid_date: null }));
    const input = buildMonthInput(a);
    expect(input.paidWithoutDate).toBe(1);
    expect(monthFigures(input).paidExpenses).toBe(350);
  });

  it("D3: taxes never enter the before-tax forecast or coverage; cancelled and template rows are ignored", () => {
    const a = approved();
    a.expenses.push(exp("t1", "2026-12-20", 21, { category: "Tax" }), exp("t2", "2026-12-20", 15, { tax_setting_id: "ts" }),
      exp("c", "2026-12-20", 999, { instance_status: "cancelled" }), exp("tpl", "2026-12-20", 999, { is_template: true }));
    const f = fig(a);
    expect(f.forecast).toBe(-60); expect(f.totalExpenses).toBe(600); expect(f.taxes).toBe(36);
  });

  it("prepayment is counted once: withdrawals from the balance are not receipts; a prepaid future meeting adds nothing", () => {
    const a = approved();
    a.income.push(inc("w", "2026-12-10", 60, { source: "prepayment_withdrawal" }));
    a.appointments.push(apt("f1", "2026-12-20", "scheduled", { payment_status: "paid_in_advance" }));
    const f = fig(a);
    expect(f.received).toBe(420); expect(f.expectedFuture.amount).toBe(0); expect(f.forecast).toBe(-60);
  });

  it("future and today's open meetings are expected; open meetings from past days and other months are not", () => {
    const a = approved();
    a.appointments.push(apt("f1", "2026-12-20", "scheduled"), apt("f2", ASOF, "confirmed"), apt("old", "2026-12-05", "scheduled"), apt("jan", "2027-01-05", "scheduled"));
    const f = fig(a);
    expect(f.expectedFuture.amount).toBe(120); expect(f.forecast).toBe(60);
  });

  it("partial payment keeps only the remainder; a negative payment row lowers 'received' exactly as today", () => {
    const a = approved(); a.debts = [debt("u1", 25), debt("u2", 60)]; a.income.push(inc("r", "2026-12-11", -20));
    const f = fig(a);
    expect(f.pending.amount).toBe(85); expect(f.received).toBe(400); expect(f.refunds).toBe(20);
  });

  it("D4: a group meeting is one meeting; its participants' debts are summed; a charged cancellation is separate from completed meetings", () => {
    const a = approved();
    a.appointments.push(apt("g", "2026-12-14", "completed", { group_session_id: "gs", price: 40, group_sessions: { groups: { name: "Fictional group" } } }),
      apt("cx", "2026-12-13", "cancelled", { payment_status: "waiting_for_payment" }), apt("free", "2026-12-13", "cancelled", { payment_status: "not_applicable" }));
    a.debts.push(debt("g", 40, { kind: "group", id: "gsp:1" }), debt("g", 40, { kind: "group", id: "gsp:2" }), debt("cx", 60));
    const input = buildMonthInput(a); const f = monthFigures(input);
    expect(f.completedMeetings).toBe(11); expect(input.groupMeetings).toBe(1);
    expect(f.pending.amount).toBe(200); expect(f.cancellationCharges.amount).toBe(60);
    expect(f.costPerMeeting).toBe(27.27);
  });

  it("month boundary: 30 November and 1 January rows stay out of December", () => {
    const a = approved();
    a.income.push(inc("n", "2026-11-30", 500), inc("j", "2027-01-01", 500));
    a.appointments.push(apt("nc", "2026-11-30", "completed"), apt("jc", "2027-01-01", "completed"));
    const f = fig(a);
    expect(f.received).toBe(420); expect(f.completedMeetings).toBe(10);
  });

  it("trend uses the same rules for each month and stops at the as-of date", () => {
    const a = approved(); a.income.push(inc("n", "2026-11-10", 500), inc("late", "2026-12-30", 999));
    const tr = trendMonths(a, M, 3);
    expect(tr.map((x) => x.month)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(tr[1].received).toBe(500); expect(tr[2]).toEqual({ month: M, received: 420, paid: 300 });
  });

  it("D9: Ukrainian finance wording says «зустріч», never «сесія»; every language has the new lines", () => {
    for (const k of ["covPending", "unpaidRow", "unpaidNone", "fPending", "fFuture", "fNoFuture", "cAvg", "cFormula", "cGroup", "cNoMeet", "flex"] as const) {
      expect(fx("uk", k).toLowerCase()).not.toMatch(/сесі/);
      expect(fx("en", k).toLowerCase()).not.toMatch(/session/);
    }
    expect(fx("uk", "addExpenses")).toBe("Додайте витрати");
    for (const l of FX_LANGS) for (const k of ["fAfter", "fTaxNone", "paidNoDate", "payDate", "payDateHint", "pubNoTracking", "loadError"] as const) expect(fx(l, k).length).toBeGreaterThan(5);
  });
  it("FIN-UX-02: the reconciliation shown on the forecast equals the forecast rule (owner example, fictional rows)", () => {
    // received 7,015 · paid 920 · completed pending 880 · scheduled 10,760 · unpaid 0 → 17,735 before taxes
    const appointments = [
      ...Array.from({ length: 9 }, (_, i) => apt(`c${i}`, `2026-12-${String(1 + i).padStart(2, "0")}`, "completed", { price: 180, payment_status: "paid_now" })),
      ...[180, 180, 180, 180, 160].map((p, i) => apt(`w${i}`, `2026-12-1${i}`, "completed", { price: p, payment_status: "waiting_for_payment" })),
      ...Array.from({ length: 6 }, (_, i) => apt(`g${i}`, `2026-12-0${1 + i}`, "completed", { price: 120, payment_status: "paid_now", group_session_id: `gs${i}` })),
      ...Array.from({ length: 53 }, (_, i) => apt(`s${i}`, `2026-12-${17 + (i % 14)}`, "scheduled", { price: 200 })),
      apt("s-last", "2026-12-30", "scheduled", { price: 160 }),
      apt("prepaid", "2026-12-30", "scheduled", { price: 500, payment_status: "paid_in_advance" }),
      apt("past-open", "2026-12-03", "scheduled", { price: 999 }),
      apt("cancelled", "2026-12-29", "cancelled", { price: 900 }),
    ];
    const debts = [180, 180, 180, 180, 160].map((a, i) => debt(`w${i}`, a));
    const input = buildMonthInput({
      month: M, asOf: ASOF, currency: "practice", debts, appointments,
      income: [inc("i1", "2026-12-02", 3000), inc("i2", "2026-12-09", 4015), inc("w", "2026-12-09", 500, { source: "prepayment_withdrawal" })],
      expenses: [exp("e1", "2026-12-04", 800, { category: "Rent", payment_status: "paid", instance_status: "paid", paid_date: "2026-12-16" }), exp("e2", "2026-12-01", 120, { category: "Insurance", payment_status: "paid", instance_status: "paid", paid_date: "2026-12-16" }), exp("t", "2026-12-01", 10, { category: "Tax", tax_setting_id: "ts" })],
    });
    const f = monthFigures(input);
    expect([f.received, f.paidExpenses, f.pending.amount, f.expectedFuture.amount, f.unpaidExpenses]).toEqual([7015, 920, 880, 10760, 0]);
    const gross = f.received + f.pending.amount + f.expectedFuture.amount;
    expect(gross).toBe(18655);
    expect(gross - f.totalExpenses).toBe(f.forecast);
    expect(f.forecast).toBe(17735);
    expect(f.taxes).toBe(10); // the tax row is never part of expenses
    expect(f.completedMeetings).toBe(20);
    expect(input.groupMeetings).toBe(6);
    expect(f.costPerMeeting).toBe(46);
    expect(f.categories.map((c) => [c.category, Math.round(((c.paid + c.unpaid) / f.totalExpenses) * 100)])).toEqual([["Rent", 87], ["Insurance", 13]]);
    for (const l of FX_LANGS) for (const k of ["tagActual", "tagForecast", "fActualKpi", "fComp", "fGross", "fRecon", "fAllExp", "fBefore", "fAfterShort", "fTaxesEst", "cTotal", "cTrend"] as const) expect(fx(l, k).length).toBeGreaterThan(2);
  });
});
