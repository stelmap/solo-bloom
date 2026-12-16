import { describe, expect, it } from "vitest";
import { completionRoute, meetingPaymentSummary, sessionPaymentView, sessionReceiptSplit, meetingCardCopy, MEETING_CARD_LANGS, cancellationRule, cancelReasonLabel, DEFAULT_CANCELLATION_NOTICE_HOURS, effectiveNoticeHours } from "@/lib/meetingCard";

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

describe("Payment line of the card (CAL-UX-02B)", () => {
  const v = (o: Partial<Parameters<typeof sessionPaymentView>[0]>) =>
    sessionPaymentView({ status: "completed", paymentStatus: "waiting_for_payment", price: 80, allocated: 0, creditBalance: 0, route: "waiting_for_payment", ...o });
  it("partially paid 80 meeting: 50 due for this meeting, 30 paid", () => {
    expect(v({ paymentStatus: "partially_paid", allocated: 30 })).toMatchObject({ kind: "partial", due: 50, paid: 30 });
  });
  it("a scheduled meeting is never shown as due", () => {
    for (const status of ["scheduled", "confirmed", "reminder_sent"]) {
      const r = v({ status, paymentStatus: "unpaid" });
      expect(r.kind).toBe("scheduled_price");
      expect(r.due).toBe(0);
    }
  });
  it("available prepayment of 200 covers 80 and leaves 120", () => {
    expect(v({ status: "scheduled", paymentStatus: "unpaid", creditBalance: 200, route: "paid_from_prepayment" }))
      .toMatchObject({ kind: "scheduled_credit_full", fromCredit: 80, creditAfter: 120, paid: 0, due: 0 });
  });
  it("money already linked to the meeting is covered, with no second deduction", () => {
    const r = v({ status: "scheduled", paymentStatus: "paid_in_advance", allocated: 80, creditBalance: 200, route: "already_paid" });
    expect(r).toMatchObject({ kind: "scheduled_allocated", paid: 80, due: 0, fromCredit: 0 });
  });
  it("partial prepayment shows only what it covers and what stays to pay", () => {
    expect(v({ status: "scheduled", paymentStatus: "unpaid", creditBalance: 30 }))
      .toMatchObject({ kind: "scheduled_credit_partial", fromCredit: 30, due: 50 });
  });
  it("a charged cancellation is a cancellation fee, not a completed meeting", () => {
    expect(v({ status: "cancelled" })).toMatchObject({ kind: "cancel_fee_due", due: 80, paid: 0 });
    expect(v({ status: "no-show", paymentStatus: "paid_now" })).toMatchObject({ kind: "cancel_fee_paid", due: 0, paid: 80 });
  });
  it("an uncharged cancellation shows no debt", () => {
    expect(v({ status: "cancelled", paymentStatus: "not_applicable" })).toMatchObject({ kind: "no_charge", due: 0, paid: 0 });
  });
  it("completed and paid from the prepayment is not charged again", () => {
    expect(v({ paymentStatus: "paid_from_prepayment" })).toMatchObject({ kind: "paid_prepayment", due: 0, paid: 80 });
    expect(v({})).toMatchObject({ kind: "due", due: 80 });
  });
  it("Ukrainian wording asked by the owner", () => {
    const c = meetingCardCopy("uk");
    expect(c.tabSession).toBe("Сесія");
    expect(c.completeMeeting).toBe("Завершити сесію");
    expect(c.dueThis).toBe("До оплати за цю сесію");
    expect(c.registerPayment).toBe("Записати оплату");
    expect(c.cancelFee).toBe("Плата за скасування");
    expect(c.completedAwaiting.replace("{amount}", "€80")).toBe("Сесію завершено. Очікується оплата €80");
    expect(c.creditWillCover.replace("{amount}", "€80").replace("{left}", "€120")).toBe("€80 буде списано з передоплати · залишиться €120");
  });
});

describe("Receipt registered from a meeting goes to that meeting first (CAL-UX-03)", () => {
  it("exact amount covers the meeting", () => {
    expect(sessionReceiptSplit(80, 80)).toEqual({ toSession: 80, remaining: 0, excess: 0 });
  });
  it("partial receipt leaves the rest as the meeting's debt", () => {
    expect(sessionReceiptSplit(30, 80)).toEqual({ toSession: 30, remaining: 50, excess: 0 });
  });
  it("excess is not spread over other meetings: it is left over for the prepayment", () => {
    expect(sessionReceiptSplit(100, 80)).toEqual({ toSession: 80, remaining: 0, excess: 20 });
    expect(sessionReceiptSplit(50, 0)).toEqual({ toSession: 0, remaining: 0, excess: 50 });
  });
  it("completion labels say the outcome in Ukrainian", () => {
    const c = meetingCardCopy("uk");
    expect(c.completeAwaiting).toBe("Завершити — очікується оплата");
    expect(c.completePaid).toBe("Завершити оплачену сесію");
    expect(c.completeDeduct.replace("{amount}", "€80.00")).toBe("Завершити і списати €80.00");
  });
});

describe("effectiveNoticeHours (CAL-UX-04)", () => {
  it("falls back to 24 h while nothing is stored", () => {
    expect(effectiveNoticeHours()).toBe(24);
    expect(effectiveNoticeHours(null, undefined)).toBe(24);
  });
  it("meeting value wins over the practice setting, practice over the default", () => {
    expect(effectiveNoticeHours(12, 48)).toBe(12);
    expect(effectiveNoticeHours(null, 48)).toBe(48);
    expect(effectiveNoticeHours(0, 48)).toBe(0);
  });
  it("ignores invalid values instead of guessing", () => {
    expect(effectiveNoticeHours(-1, 48)).toBe(48);
    expect(effectiveNoticeHours("abc", 9999)).toBe(24);
  });
  it("feeds the unchanged charge rule: 30 h ahead is free at 24 h and asks at 48 h", () => {
    const start = Date.UTC(2026, 11, 20, 10); const now = start - 30 * 3600_000;
    expect(cancellationRule({ kind: "client", startMs: start, nowMs: now, noticeHours: effectiveNoticeHours(null, null) }).charge).toBe("never");
    expect(cancellationRule({ kind: "client", startMs: start, nowMs: now, noticeHours: effectiveNoticeHours(null, 48) }).charge).toBe("ask");
    expect(cancellationRule({ kind: "therapist", startMs: start, nowMs: now, noticeHours: effectiveNoticeHours(null, 48) }).charge).toBe("never");
  });
});
