import { describe, expect, it } from "vitest";
import { completionRoute, meetingPaymentSummary, meetingCardCopy, MEETING_CARD_LANGS, cancellationRule, cancelReasonLabel, DEFAULT_CANCELLATION_NOTICE_HOURS } from "@/lib/meetingCard";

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

describe("Cancellation policy", () => {
  const H = 3600_000;
  const start = Date.parse("2026-12-20T10:00:00Z");
  const at = (hoursBefore: number) => start - hoursBefore * H;
  it("uses a 24 hour notice until the practice stores its own", () => {
    expect(DEFAULT_CANCELLATION_NOTICE_HOURS).toBe(24);
  });
  it("client cancellation before the threshold is not charged", () => {
    expect(cancellationRule({ kind: "client", startMs: start, nowMs: at(48) }))
      .toEqual({ timing: "early", charge: "never", status: "cancelled", reason: "cancelled_by_client_early" });
  });
  it("client cancellation exactly at the threshold is not charged", () => {
    expect(cancellationRule({ kind: "client", startMs: start, nowMs: at(24) }).charge).toBe("never");
  });
  it("client cancellation after the threshold asks whether to charge", () => {
    expect(cancellationRule({ kind: "client", startMs: start, nowMs: at(24) + 1 }))
      .toEqual({ timing: "late", charge: "ask", status: "cancelled", reason: "cancelled_by_client_late" });
    expect(cancellationRule({ kind: "client", startMs: start, nowMs: start + H }).charge).toBe("ask");
  });
  it("no-show always asks whether to charge and keeps the no-show outcome", () => {
    for (const h of [48, 1, -1]) {
      expect(cancellationRule({ kind: "no_show", startMs: start, nowMs: at(h) }))
        .toMatchObject({ charge: "ask", status: "no-show", reason: "no_show" });
    }
  });
  it("therapist cancellation is never charged, early or late", () => {
    for (const h of [48, 24, 1, -1]) {
      expect(cancellationRule({ kind: "therapist", startMs: start, nowMs: at(h) }))
        .toMatchObject({ charge: "never", status: "cancelled", reason: "cancelled_by_therapist" });
    }
  });
  it("respects a custom notice", () => {
    expect(cancellationRule({ kind: "client", startMs: start, nowMs: at(30), noticeHours: 48 }).charge).toBe("ask");
  });
  it("shows stored reason codes in every language and keeps other text as saved", () => {
    for (const lang of MEETING_CARD_LANGS) {
      const c = meetingCardCopy(lang);
      for (const code of ["cancelled_by_therapist", "cancelled_by_client_early", "cancelled_by_client_late", "no_show"]) {
        expect(cancelReasonLabel(code, c)).not.toBe(code);
      }
      expect(cancelReasonLabel("client_archived", c)).toBe("client_archived");
    }
  });
});
