import { describe, expect, it } from "vitest";
import { completionRoute, meetingPaymentSummary, meetingCardCopy, MEETING_CARD_LANGS } from "@/lib/meetingCard";

const base = { isGroup: false, prepaidSessionsMode: false, prepaidSessionsLeft: 0, price: 80, alreadyAllocated: 0, creditBalance: 0 };

describe("Complete meeting is independent of payment", () => {
  it("closes an ordinary meeting without recording a payment", () => {
    expect(completionRoute(base)).toBe("waiting_for_payment");
  });
  it("never chooses a route that records a new payment", () => {
    const cases = [base, { ...base, creditBalance: 30 }, { ...base, alreadyAllocated: 30 }, { ...base, isGroup: true, creditBalance: 500 },
      { ...base, creditBalance: 200 }, { ...base, alreadyAllocated: 80 }, { ...base, prepaidSessionsMode: true, prepaidSessionsLeft: 2 }];
    for (const c of cases) expect(["paid_now", "paid_in_advance"]).not.toContain(completionRoute(c));
  });
  it("keeps the existing prepayment rules", () => {
    expect(completionRoute({ ...base, alreadyAllocated: 80 })).toBe("already_paid");
    expect(completionRoute({ ...base, creditBalance: 80 })).toBe("paid_from_prepayment");
    expect(completionRoute({ ...base, creditBalance: 79 })).toBe("waiting_for_payment");
    expect(completionRoute({ ...base, prepaidSessionsMode: true, prepaidSessionsLeft: 1 })).toBe("prepaid_session");
    expect(completionRoute({ ...base, prepaidSessionsMode: true, prepaidSessionsLeft: 0 })).toBe("waiting_for_payment");
  });
  it("group meetings leave each participant's payment outstanding", () => {
    expect(completionRoute({ ...base, isGroup: true })).toBe("waiting_for_payment");
  });
});

describe("Price, paid and outstanding", () => {
  it("unpaid completed meeting owes the full price", () => {
    expect(meetingPaymentSummary({ status: "completed", paymentStatus: "waiting_for_payment", price: 80, allocated: 0 }))
      .toEqual({ price: 80, paid: 0, outstanding: 80, state: "unpaid" });
  });
  it("partial payment leaves the difference outstanding", () => {
    expect(meetingPaymentSummary({ status: "completed", paymentStatus: "partially_paid", price: 80, allocated: 30 }))
      .toEqual({ price: 80, paid: 30, outstanding: 50, state: "partial" });
  });
  it("paid and prepaid meetings owe nothing", () => {
    for (const ps of ["paid_now", "paid_in_advance", "paid_from_prepayment"]) {
      expect(meetingPaymentSummary({ status: "completed", paymentStatus: ps, price: 80, allocated: 0 }))
        .toEqual({ price: 80, paid: 80, outstanding: 0, state: "paid" });
    }
  });
  it("a cancellation without charge owes nothing, a charged one owes the price", () => {
    expect(meetingPaymentSummary({ status: "cancelled", paymentStatus: "not_applicable", price: 80, allocated: 0 }).state).toBe("none");
    expect(meetingPaymentSummary({ status: "cancelled", paymentStatus: "waiting_for_payment", price: 80, allocated: 0 }).outstanding).toBe(80);
  });
  it("a scheduled meeting shows its price as not yet paid", () => {
    expect(meetingPaymentSummary({ status: "scheduled", paymentStatus: "not_applicable", price: 80, allocated: 0 }))
      .toEqual({ price: 80, paid: 0, outstanding: 80, state: "unpaid" });
  });
});

describe("Wording", () => {
  it("covers the six app languages with every key", () => {
    expect(MEETING_CARD_LANGS.sort()).toEqual(["de", "en", "fr", "pl", "ru", "uk"]);
    const keys = Object.keys(meetingCardCopy("en")).sort();
    for (const l of MEETING_CARD_LANGS) {
      const c = meetingCardCopy(l) as Record<string, string>;
      expect(Object.keys(c).sort()).toEqual(keys);
      for (const k of keys) expect(c[k].trim().length).toBeGreaterThan(0);
    }
  });
});
