import { describe, expect, it } from "vitest";
import type { ExpenseRow, MeetingRow, MonthInput, Receipt } from "@/lib/finUx";
import { accruedTaxes, bookingFigures, costYear, occupancyCurve, yearModel, type TaxRule } from "@/lib/finYear";
import { originFromParam, trackingBlock } from "@/lib/publicPageTracking";
import { buildMonthInput } from "@/lib/finUxAdapter";
import { fx, FX_LANGS } from "@/i18n/finUxText";

// Fictional practice; "today" is 16 December 2026.
const TODAY = "2026-12-16"; const C = "practice";
const rc = (id: string, date: string, amount: number): Receipt => ({ id, date, amount, currency: C, kind: "receipt" });
const ex = (id: string, date: string, amount: number, o: Partial<ExpenseRow> = {}): ExpenseRow => ({ id, date, amount, currency: C, paid: true, category: "rent", recurring: true, ...o });
const mt = (id: string, date: string, status: MeetingRow["status"], o: Partial<MeetingRow> = {}): MeetingRow => ({ id, date, currency: C, price: 100, paid: 0, status, kind: "individual", ...o });
const input = (p: Partial<MonthInput>): MonthInput => ({ month: "2026-12", asOf: TODAY, currency: C, receipts: [], expenses: [], meetings: [], ...p });
const model = (p: Partial<MonthInput>, rules: TaxRule[] = [], year = 2026) => yearModel(input(p), { year, today: TODAY, rules });
const month = (m: ReturnType<typeof model>, k: string) => m.months.find((x) => x.month === k)!;
const rule = (o: Partial<TaxRule>): TaxRule => ({ id: "t", name: "Tax", type: "percentage", rate: 5, fixed: 0, frequency: "monthly", on: "income", ...o });

describe("FIN-UX-03 year forecast", () => {
  it("past months are actual only: unpaid completed meetings and unpaid expenses are listed, not added", () => {
    const m = month(model({
      receipts: [rc("r", "2026-10-05", 500)],
      meetings: [mt("a", "2026-10-06", "completed", { paid: 100 }), mt("b", "2026-10-07", "completed"), mt("old", "2026-10-20", "scheduled")],
      expenses: [ex("e1", "2026-10-03", 200), ex("e2", "2026-10-25", 80, { paid: false })],
    }), "2026-10");
    expect(m.kind).toBe("past");
    expect(m.income).toEqual({ received: 500, pending: 0, scheduled: 0, total: 500 });
    expect(m.expenses.total).toBe(200); expect(m.expenses.unpaidPast).toBe(80); expect(m.stillUnpaid).toBe(100);
    expect(m.meetings).toEqual({ completed: 2, scheduled: 0, total: 2 });
    expect(m.net).toBe(300);
  });

  it("current month = received + unpaid completed + unpaid scheduled; a prepaid or already paid meeting is never added twice", () => {
    const m = month(model({
      receipts: [rc("r", "2026-12-02", 420), rc("pre", "2026-12-03", 100)],
      meetings: [
        mt("paid", "2026-12-04", "completed", { paid: 100 }), mt("part", "2026-12-05", "completed", { price: 80, paid: 30 }),
        mt("due", "2026-12-06", "completed"), mt("next", "2026-12-20", "scheduled"),
        mt("prepaid", "2026-12-21", "scheduled", { prepaid: true }), mt("partly", "2026-12-22", "scheduled", { partial: true }),
      ],
    }), "2026-12");
    expect(m.kind).toBe("current");
    expect(m.income).toEqual({ received: 520, pending: 150, scheduled: 200, total: 870 });
    expect(m.meetings).toEqual({ completed: 3, scheduled: 3, total: 6 });
    expect(m.partlyPaid).toEqual({ count: 1, amount: 100 });
  });

  it("future months hold only meetings already scheduled (each occurrence of a repeating series once) and never invent income", () => {
    const weekly = ["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26"].map((d, i) => mt(`w${i}`, d, "scheduled", { price: 90 }));
    const y = model({ meetings: [...weekly, mt("g", "2027-01-08", "scheduled", { kind: "group", price: 260, participants: 4 })] }, [], 2027);
    expect(month(y, "2027-01").income).toEqual({ received: 0, pending: 0, scheduled: 620, total: 620 });
    expect(month(y, "2027-01").meetings.total).toBe(5);
    expect(month(y, "2027-02").income.total).toBe(0);
    expect(y.totals.income).toBe(620);
  });

  it("expenses: paid + known planned + the average of irregular costs only for categories with no entry of their own", () => {
    const y = model({ expenses: [
      ex("r9", "2026-09-01", 800), ex("r10", "2026-10-01", 800), ex("r11", "2026-11-01", 800),
      ex("s9", "2026-09-10", 60, { category: "supervision", recurring: false }), ex("s11", "2026-11-10", 120, { category: "supervision", recurring: false }),
      ex("m10", "2026-10-12", 90, { category: "marketing", recurring: false }),
      ex("r12", "2026-12-01", 800), ex("m12", "2026-12-20", 40, { category: "marketing", recurring: false, paid: false }),
      ex("r1", "2027-01-01", 800, { paid: false }),
    ] });
    expect(y.average.used).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(y.average.byCategory).toEqual([{ category: "supervision", amount: 60 }, { category: "marketing", amount: 30 }]);
    const dec = month(y, "2026-12");
    // marketing already has its own December entry, so only supervision is estimated
    expect(dec.expenses).toMatchObject({ paid: 800, planned: 40, averaged: 60, total: 900 });
    expect(dec.expenses.averagedRows).toEqual([{ category: "supervision", amount: 60 }]);
    expect(month(y, "2026-11").expenses.averaged).toBe(0);
  });

  it("a month with no expense entries is left out of the average, and no data means no estimate", () => {
    const y = model({ expenses: [ex("s11", "2026-11-10", 120, { category: "supervision", recurring: false })] });
    expect(y.average.used).toEqual(["2026-11"]); expect(y.average.missing).toEqual(["2026-09", "2026-10"]);
    expect(month(y, "2026-12").expenses.averaged).toBe(120);
    expect(month(model({}), "2026-12").expenses.averaged).toBe(0);
  });

  it("quarterly tax is accrued in the months it is earned and its payment month is information only — never subtracted twice", () => {
    const q = rule({ id: "q", name: "Flat tax", frequency: "quarterly" });
    const receipts = [rc("o", "2026-10-10", 1000), rc("n", "2026-11-10", 2000), rc("d", "2026-12-10", 3000)];
    const y26 = model({ receipts }, [q]);
    expect(["2026-10", "2026-11", "2026-12"].map((k) => month(y26, k).taxes.accrued)).toEqual([50, 100, 150]);
    expect(y26.totals.taxes).toBe(300); expect(y26.totals.net).toBe(5700);
    const y27 = model({ receipts }, [q], 2027);
    const jan = month(y27, "2027-01");
    expect(jan.taxes.due).toEqual([{ id: "q", name: "Flat tax", amount: 300, period: "2026-Q4" }]);
    expect(jan.taxes.accrued).toBe(0); expect(jan.net).toBe(0); expect(y27.totals.taxes).toBe(0);
  });

  it("tax rules: fixed monthly, start date, profit basis, rule-generated rows not added again, hand-entered tax added", () => {
    expect(accruedTaxes([rule({ type: "fixed", fixed: 10 })], "2026-12", 0, 0)).toEqual([{ id: "t", name: "Tax", amount: 10, quarterly: false }]);
    expect(accruedTaxes([rule({ type: "fixed", fixed: 30, frequency: "quarterly" })], "2026-12", 500, 0)[0].amount).toBe(10);
    expect(accruedTaxes([rule({ start: "2027-01-01" })], "2026-12", 1000, 0)).toEqual([]);
    expect(accruedTaxes([rule({ start: "2026-11-15", frequency: "quarterly" })], "2026-10", 1000, 0)[0].amount).toBe(50);
    expect(accruedTaxes([rule({ on: "profit", rate: 10 })], "2026-12", 1000, 400)[0].amount).toBe(60);
    expect(accruedTaxes([rule({ on: "profit", rate: 10 })], "2026-12", 100, 400)).toEqual([]);
    const m = month(model({
      receipts: [rc("r", "2026-12-02", 1000)],
      expenses: [ex("auto", "2026-12-10", 50, { isTax: true, taxAuto: true, category: "Tax" }), ex("hand", "2026-12-11", 25, { isTax: true, category: "Tax" })],
    }, [rule({})]), "2026-12");
    expect(m.taxes).toMatchObject({ accrued: 75, manual: 25 }); expect(m.expenses.total).toBe(0); expect(m.net).toBe(925);
  });

  it("the annual chart and the twelve cards share one source: year totals equal the sum of the cards", () => {
    const y = model({
      receipts: [rc("a", "2026-03-03", 700), rc("b", "2026-12-02", 420)],
      meetings: [mt("c", "2026-12-06", "completed"), mt("s", "2026-12-28", "scheduled", { price: 180 })],
      expenses: [ex("e", "2026-03-01", 300), ex("f", "2026-12-01", 600, { paid: false })],
    }, [rule({ rate: 10 })]);
    expect(y.months).toHaveLength(12);
    const add = (f: (m: (typeof y.months)[number]) => number) => Math.round(y.months.reduce((s, m) => s + f(m), 0) * 100) / 100;
    expect(y.totals).toEqual({ income: add((m) => m.income.total), expenses: add((m) => m.expenses.total), taxes: add((m) => m.taxes.accrued), net: add((m) => m.net), meetings: 2 });
    expect(y.totals).toMatchObject({ income: 1400, expenses: 900, taxes: 140, net: 360 });
    for (const m of y.months) expect(m.net).toBe(Math.round((m.income.total - m.expenses.total - m.taxes.accrued) * 100) / 100);
  });

  it("real rows: a partly paid scheduled meeting is flagged, a paid-in-advance one is not expected again", () => {
    const i = buildMonthInput({ month: "2026-12", asOf: TODAY, currency: C, income: [], debts: [],
      expenses: [{ id: "x", date: "2026-12-01", amount: 5, category: "Rent", payment_status: "paid", template_id: "t1" }, { id: "y", date: "2026-12-02", amount: 5, category: "Books", payment_status: "paid" }],
      appointments: [
        { id: "p", scheduled_at: "2026-12-20T10:00:00Z", status: "scheduled", price: 80, payment_status: "partially_paid" },
        { id: "a", scheduled_at: "2026-12-21T10:00:00Z", status: "scheduled", price: 80, payment_status: "paid_in_advance" },
      ] });
    expect(i.meetings.map((m) => [m.partial, m.prepaid])).toEqual([[true, false], [false, true]]);
    expect(i.expenses.map((e) => e.recurring)).toEqual([true, false]);
    expect(month(yearModel(i, { year: 2026, today: TODAY, rules: [] }), "2026-12").income.scheduled).toBe(80);
  });
});

describe("FIN-UX-03 costs year charts", () => {
  it("cost per meeting, pressure and the occupancy curve follow the documented formulas", () => {
    const i = input({
      receipts: [rc("r", "2026-11-05", 2000), rc("s", "2026-12-05", 2000)],
      expenses: [ex("a", "2026-11-01", 800), ex("b", "2026-12-01", 800), ex("c", "2026-12-02", 120, { category: "books", recurring: false }), ex("d", "2026-12-20", 200, { category: "books", recurring: false, paid: false })],
      meetings: [...Array.from({ length: 10 }, (_, k) => mt(`n${k}`, "2026-11-10", "completed")), ...Array.from({ length: 20 }, (_, k) => mt(`d${k}`, "2026-12-10", "completed"))],
    });
    const cy = costYear(i, yearModel(i, { year: 2026, today: TODAY, rules: [] }));
    const dec = cy.rows[11];
    expect(dec).toMatchObject({ all: 1120, paid: 920, completed: 20, perMeeting: 46 });
    expect(cy.elapsedMonths).toBe(12);
    expect(cy.fixedPerMonth).toBe(133.33); expect(cy.variablePerMeeting).toBe(10.67);
    expect(cy.costs).toBe(1920); expect(cy.costShare).toBe(48); expect(cy.pressure).toBe("moderate");
    const curve = occupancyCurve(800, 10, 80);
    expect(curve[9]).toEqual({ occupancy: 100, meetings: 80, cost: 20 }); expect(curve[4].cost).toBe(30);
    expect(occupancyCurve(800, 10, 0)).toEqual([]);
    expect(costYear(input({}), yearModel(input({}), { year: 2026, today: TODAY, rules: [] })).pressure).toBeNull();
  });
});

describe("FIN-UX-03 public page", () => {
  const req = (id: string, status: string, client_id: string | null, created_at: string, origin: string | null = null) => ({ id, status, client_id, appointment_id: client_id ? `a${id}` : null, created_at, origin });
  it("counts meetings and unique clients apart; new = the client card did not exist before the request", () => {
    const rows = [
      req("1", "confirmed", "new", "2026-12-02T10:00:00Z", "profile"), req("2", "confirmed", "new", "2026-12-09T10:00:00Z", "direct"),
      req("3", "confirmed", "old", "2026-12-03T10:00:00Z", "direct"), req("4", "pending", null, "2026-12-04T10:00:00Z"),
      req("5", "needs_linking", null, "2026-12-05T10:00:00Z"), req("6", "cancelled_therapist", "old", "2026-12-06T10:00:00Z"),
    ];
    const created = new Map([["new", "2026-12-02T11:00:00Z"], ["old", "2025-03-01T00:00:00Z"]]);
    expect(bookingFigures(rows, created)).toEqual({ requests: 6, waiting: 2, cancelled: 1, confirmedMeetings: 3, confirmedClients: 2, newClients: 1, existingClients: 1 });
    expect(bookingFigures(rows, created, "profile")).toMatchObject({ requests: 1, confirmedClients: 1 });
    expect(bookingFigures([], created)).toMatchObject({ requests: 0, confirmedClients: 0 });
  });
  it("nothing is sent before the database step, off the live site, or without analytics consent", () => {
    expect(trackingBlock({ ready: false, host: "solo-bizz.com", analyticsConsent: true })).toBe("not_ready");
    expect(trackingBlock({ ready: true, host: "localhost", analyticsConsent: true })).toBe("not_production");
    expect(trackingBlock({ ready: true, host: "id-preview--x.lovable.app", analyticsConsent: true })).toBe("not_production");
    expect(trackingBlock({ ready: true, host: "www.solo-bizz.com", analyticsConsent: false })).toBe("no_consent");
    expect(trackingBlock({ ready: true, host: "solo-bizz.com", analyticsConsent: true })).toBeNull();
    expect(originFromParam("profile")).toBe("profile"); expect(originFromParam("anything")).toBe("direct"); expect(originFromParam(null)).toBe("direct");
  });
  it("every language has the new lines, and Ukrainian says «зустріч»", () => {
    for (const l of FX_LANGS) for (const k of ["yTitle", "yLegend", "yChartHelp", "aIncome", "aExp", "aTax", "dTaxDue", "dynRead", "dynLimit", "occRead", "occLimit", "prRead", "prLimit", "covLeftShort", "pbNone", "pvSince"] as const) expect(fx(l, k).length).toBeGreaterThan(8);
    for (const k of ["aIncome", "dynR", "occX", "dStillUnpaid", "covPendShort"] as const) { expect(fx("uk", k).toLowerCase()).not.toMatch(/сесі/); expect(fx("en", k).toLowerCase()).not.toMatch(/session/); }
  });
});
