import { describe, expect, it } from "vitest";
import { funnelRates, monthFigures, rate, sourceDistribution, type MonthInput } from "@/lib/finUx";
import { DEMO_NEW_CLIENTS, demoMonth } from "@/mockups/finux/demoData";

describe("FIN-UX-01 demo month", () => {
  it("coverage: €420 of €600, 70%, €180 left, €120 pending, €60 after payment", () => {
    const f = monthFigures(demoMonth("base"));
    expect([f.received, f.totalExpenses, f.coverage.pct, f.coverage.remaining]).toEqual([420, 600, 70, 180]);
    expect(f.pending.amount).toBe(120);
    expect(f.pending.meetings).toHaveLength(2);
    expect(f.coverage.remainingAfterPending).toBe(60);
    expect(f.coverage.state).toBe("in_progress");
  });
  it("received €420, paid €300, difference +€120, forecast −€60", () => {
    const f = monthFigures(demoMonth("base"));
    expect([f.received, f.paidExpenses, f.unpaidExpenses, f.difference]).toEqual([420, 300, 300, 120]);
    expect(f.expectedFuture.amount).toBe(0);
    expect(f.forecast).toBe(-60);
  });
  it("after the €120 payment the forecast stays −€60, coverage 90%, €60 left", () => {
    const f = monthFigures(demoMonth("afterPayment"));
    expect([f.forecast, f.coverage.pct, f.coverage.remaining, f.pending.amount]).toEqual([-60, 90, 60, 0]);
  });
  it("average paid cost per completed meeting is €300 / 10 = €30; a group meeting is one meeting", () => {
    const f = monthFigures(demoMonth("base"));
    expect([f.completedMeetings, f.costPerMeeting, f.groupAttendances]).toEqual([10, 30, 12]);
  });
  it("100% is success and the bar never exceeds 100", () => {
    const f = monthFigures(demoMonth("covered"));
    expect([f.coverage.state, f.coverage.pct, f.coverage.remaining]).toEqual(["covered", 100, 0]);
  });
  it("no expenses is different from expenses not entered", () => {
    expect(monthFigures(demoMonth("noExpenses")).coverage).toMatchObject({ state: "no_expenses", pct: null, remaining: null });
    expect(monthFigures(demoMonth("missing")).coverage).toMatchObject({ state: "missing", pct: null });
  });
  it("future meetings raise the forecast but never the coverage bar", () => {
    const f = monthFigures(demoMonth("future"));
    expect([f.expectedFuture.amount, f.forecast, f.coverage.pct]).toEqual([120, 60, 70]);
  });
});

describe("FIN-UX-01 rules", () => {
  const base = (over: Partial<MonthInput>): MonthInput => ({ month: "2026-12", asOf: "2026-12-16", currency: "EUR", receipts: [], expenses: [], meetings: [], ...over });
  const exp = (amount: number, paid: boolean, extra = {}) => ({ id: `e${amount}${paid}`, date: "2026-12-01", amount, currency: "EUR", paid, category: "rent", ...extra });

  it("partial payment: only the unpaid part is pending", () => {
    const f = monthFigures(base({ meetings: [{ id: "a", date: "2026-12-10", currency: "EUR", price: 80, paid: 30, status: "completed", kind: "individual" }] }));
    expect(f.pending.amount).toBe(50);
  });
  it("prepayment: counted when received, not again when the meeting happens", () => {
    const f = monthFigures(base({
      receipts: [{ id: "p", date: "2026-11-28", amount: 60, currency: "EUR", kind: "receipt" }],
      meetings: [{ id: "a", date: "2026-12-10", currency: "EUR", price: 60, paid: 0, prepaid: true, status: "completed", kind: "individual" }],
    }));
    expect([f.received, f.pending.amount, f.forecast]).toEqual([0, 0, 0]);
  });
  it("refund lowers received money", () => {
    const f = monthFigures(base({ receipts: [
      { id: "r", date: "2026-12-02", amount: 100, currency: "EUR", kind: "receipt" },
      { id: "x", date: "2026-12-05", amount: 40, currency: "EUR", kind: "refund" },
    ], expenses: [exp(120, true)] }));
    expect([f.received, f.refunds, f.coverage.pct]).toEqual([60, 40, 50]);
  });
  it("month boundary and as-of date", () => {
    const f = monthFigures(base({ receipts: [
      { id: "a", date: "2026-11-30", amount: 10, currency: "EUR", kind: "receipt" },
      { id: "b", date: "2026-12-01", amount: 20, currency: "EUR", kind: "receipt" },
      { id: "c", date: "2026-12-16", amount: 30, currency: "EUR", kind: "receipt" },
      { id: "d", date: "2026-12-17", amount: 40, currency: "EUR", kind: "receipt" },
      { id: "e", date: "2027-01-01", amount: 50, currency: "EUR", kind: "receipt" },
    ] }));
    expect(f.received).toBe(50);
  });
  it("other currencies are listed separately and never added", () => {
    const f = monthFigures(base({
      receipts: [{ id: "a", date: "2026-12-02", amount: 100, currency: "EUR", kind: "receipt" }, { id: "b", date: "2026-12-03", amount: 2000, currency: "UAH", kind: "receipt" }],
      expenses: [exp(100, true), exp(500, false, { currency: "PLN" })],
    }));
    expect([f.received, f.totalExpenses]).toEqual([100, 100]);
    expect(f.otherCurrencies).toEqual([{ currency: "UAH", received: 2000, expenses: 0 }, { currency: "PLN", received: 0, expenses: 500 }]);
  });
  it("taxes are kept apart from expenses; cancelled and future meetings are not pending", () => {
    const f = monthFigures(base({
      expenses: [exp(100, true), exp(25, false, { isTax: true })],
      meetings: [
        { id: "a", date: "2026-12-20", currency: "EUR", price: 60, paid: 0, status: "scheduled", kind: "individual" },
        { id: "b", date: "2026-12-05", currency: "EUR", price: 60, paid: 0, status: "cancelled", kind: "individual" },
        { id: "c", date: "2026-12-06", currency: "EUR", price: 40, paid: 0, status: "cancelled_charged", kind: "individual" },
      ],
    }));
    expect([f.totalExpenses, f.taxes, f.pending.amount, f.cancellationCharges.amount, f.costPerMeeting]).toEqual([100, 25, 0, 40, null]);
  });
});

describe("FIN-UX-01 acquisition and public page", () => {
  it("counts unique new client cards with unspecified included", () => {
    const d = sourceDistribution([...DEMO_NEW_CLIENTS, DEMO_NEW_CLIENTS[0], { id: "old", createdOn: "2026-11-30", sourceId: "s-google" }], "2026-12-01", "2026-12-31");
    expect(d.total).toBe(8);
    expect(d.rows.map((r) => [r.sourceId, r.count, r.pct])).toEqual([["s-client", 3, 38], ["s-instagram", 2, 25], ["s-google", 1, 13], [null, 2, 25]]);
  });
  it("correcting a source moves the client without duplicating", () => {
    const fixed = DEMO_NEW_CLIENTS.map((c) => (c.id === "n7" ? { ...c, sourceId: "s-google" } : c));
    const d = sourceDistribution(fixed, "2026-12-01", "2026-12-31");
    expect(d.total).toBe(8);
    expect(d.rows.find((r) => r.sourceId === "s-google")?.count).toBe(2);
    expect(d.rows.find((r) => r.sourceId === null)?.count).toBe(1);
  });
  it("no rate without both measured steps", () => {
    expect(rate(null, 46)).toBeNull();
    expect(rate(4, 0)).toBeNull();
    expect(funnelRates({ visitors: 46, pageViews: 71, bookingClicks: 12, requests: 6, confirmedClients: 4, newClients: 3 })).toEqual({ clickRate: 26, requestRate: 50, confirmRate: 67, overall: 9 });
  });
});

import { isMockupHost } from "@/mockups/finux/mockupHost";
describe("FIN-UX-01 mockups stay off the published site", () => {
  it("allows previews and localhost only", () => {
    for (const h of ["localhost", "id-preview--b0beecd4-4d7b-4c72-894f-02dcaf89952f.lovable.app", "id-preview-6--b0beecd4-4d7b-4c72-894f-02dcaf89952f.lovable.app", "preview--solo-bizz.lovable.app"]) expect(isMockupHost(h)).toBe(true);
    for (const h of ["solo-bizz.com", "www.solo-bizz.com", "solo-bizz.lovable.app", "id-preview--x.evil.com", "project--b0beecd4-4d7b-4c72-894f-02dcaf89952f.lovable.app"]) expect(isMockupHost(h)).toBe(false);
  });
});
