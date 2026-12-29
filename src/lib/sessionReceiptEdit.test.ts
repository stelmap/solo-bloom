import { describe, it, expect } from "vitest";
import { planReceiptEdit, receiptLock, receiptAuditChanges, type ReceiptEditContext, type ReceiptEditPlan } from "./sessionReceiptEdit";

const base = (over: Partial<ReceiptEditContext> = {}): ReceiptEditContext => ({
  receipt: { id: "r1", amount: 150, date: "2027-01-05", payment_method: "cash", status: "confirmed", source: "manual", payment_source: "new_payment" },
  allocations: [{ id: "a1", appointment_id: "s1", allocated_amount: 150 }],
  session: { id: "s1", price: 150, status: "scheduled" },
  otherReceiptsToSession: 0, openingDebtPaid: 0, invoice: null,
  ...over,
});
const ok = (r: ReturnType<typeof planReceiptEdit>) => { expect(r.ok).toBe(true); return r as ReceiptEditPlan; };

describe("editing a receipt of a meeting that is not closed", () => {
  it("150 → 100 leaves the meeting partly paid with 50 remaining", () => {
    const p = ok(planReceiptEdit(base(), { amount: 100, date: "2027-01-03", payment_method: "cash" }));
    expect(p.session).toEqual({ before: 150, after: 100, dueAfter: 50 });
    expect(p.prepayment).toEqual({ before: 0, after: 0 });
    expect(p.fields).toEqual({ amount: true, date: true, method: false });
    expect(p.needsConfirmation).toBe(false);
  });

  it("back to 150 covers the meeting again", () => {
    const ctx = base({ receipt: { ...base().receipt, amount: 100 }, allocations: [{ id: "a1", appointment_id: "s1", allocated_amount: 100 }] });
    const p = ok(planReceiptEdit(ctx, { amount: 150, date: "2027-01-05", payment_method: "cash" }));
    expect(p.session).toEqual({ before: 100, after: 150, dueAfter: 0 });
  });

  it("an unchanged form is not a change", () => {
    const p = ok(planReceiptEdit(base(), { amount: 150, date: "2027-01-05", payment_method: "cash" }));
    expect(p.changed).toBe(false);
    expect(p.session.after).toBe(150);
  });

  it("date or method alone never moves money", () => {
    const ctx = base({ allocations: [{ id: "a1", appointment_id: "s1", allocated_amount: 120 }] });
    const p = ok(planReceiptEdit(ctx, { amount: 150, date: "2027-01-09", payment_method: "card" }));
    expect(p.session.after).toBe(120);
    expect(p.prepayment).toEqual({ before: 30, after: 30 });
  });

  it("overpayment goes to prepayment and must be confirmed", () => {
    const p = ok(planReceiptEdit(base(), { amount: 200, date: "2027-01-05", payment_method: "cash" }));
    expect(p.session.after).toBe(150);
    expect(p.prepayment.after).toBe(50);
    expect(p.needsConfirmation).toBe(true);
  });

  it("with two receipts, editing one counts the other and never exceeds the price", () => {
    const ctx = base({
      receipt: { ...base().receipt, amount: 50 }, allocations: [{ id: "a1", appointment_id: "s1", allocated_amount: 50 }],
      otherReceiptsToSession: 100,
    });
    const p = ok(planReceiptEdit(ctx, { amount: 30, date: "2027-01-05", payment_method: "cash" }));
    expect(p.session).toEqual({ before: 50, after: 30, dueAfter: 20 });
    const up = ok(planReceiptEdit(ctx, { amount: 80, date: "2027-01-05", payment_method: "cash" }));
    expect(up.session.after).toBe(50);
    expect(up.prepayment.after).toBe(30);
  });

  it("a receipt shared with another meeting keeps that meeting's money and asks for confirmation", () => {
    const ctx = base({
      receipt: { ...base().receipt, amount: 300 },
      allocations: [{ id: "a1", appointment_id: "s1", allocated_amount: 150 }, { id: "a2", appointment_id: "s2", allocated_amount: 150 }],
    });
    const p = ok(planReceiptEdit(ctx, { amount: 250, date: "2027-01-05", payment_method: "cash" }));
    expect(p.others).toEqual({ count: 1, total: 150 });
    expect(p.session).toEqual({ before: 150, after: 100, dueAfter: 50 });
    expect(p.needsConfirmation).toBe(true);
    expect(planReceiptEdit(ctx, { amount: 120, date: "2027-01-05", payment_method: "cash" })).toEqual({ ok: false, blocker: "shared_shortfall" });
  });

  it("money that settled an opening debt is never taken back", () => {
    const ctx = base({ receipt: { ...base().receipt, amount: 200 }, openingDebtPaid: 50 });
    expect(planReceiptEdit(ctx, { amount: 40, date: "2027-01-05", payment_method: "cash" })).toEqual({ ok: false, blocker: "shared_shortfall" });
    expect(ok(planReceiptEdit(ctx, { amount: 150, date: "2027-01-05", payment_method: "cash" })).session.after).toBe(100);
  });

  it("an issued invoice is never part of the change: confirm first, or block under the strict rule", () => {
    const ctx = base({ invoice: { id: "i", invoice_number: "2027/01/05/1", total_amount: 150 } });
    const next = { amount: 100, date: "2027-01-05", payment_method: "cash" };
    const p = ok(planReceiptEdit(ctx, next));
    expect(p.needsConfirmation).toBe(true);
    expect(p.invoiceKept).toEqual({ invoice_number: "2027/01/05/1", total_amount: 150 });
    expect(receiptAuditChanges(ctx, next, p).invoice_left_unchanged?.invoice_number).toBe("2027/01/05/1");
    expect(ok(planReceiptEdit(ctx, { amount: 150, date: "2027-01-06", payment_method: "cash" })).needsConfirmation).toBe(true);
    expect(ok(planReceiptEdit(ctx, { amount: 150, date: "2027-01-05", payment_method: "cash" })).invoiceKept).toBeNull();
    expect(planReceiptEdit(ctx, next, "block")).toEqual({ ok: false, blocker: "invoice" });
    expect(ok(planReceiptEdit(base(), next)).invoiceKept).toBeNull();
  });

  it("locks closed, group, internal, unconfirmed and legacy receipts", () => {
    expect(receiptLock(base({ invoice: { id: "i", invoice_number: "2027/01/05/1" } }), "block")).toBe("invoice");
    expect(receiptLock(base({ invoice: { id: "i", invoice_number: "2027/01/05/1" } }))).toBeNull();
    expect(receiptLock(base({ session: { id: "s1", price: 150, status: "completed" } }))).toBe("closed");
    expect(receiptLock(base({ session: { id: "s1", price: 150, status: "cancelled" } }))).toBe("closed");
    expect(receiptLock(base({ session: { id: "s1", price: 150, status: "scheduled", isGroup: true } }))).toBe("group");
    expect(receiptLock(base({ receipt: { ...base().receipt, source: "prepayment_withdrawal" } }))).toBe("internal");
    expect(receiptLock(base({ receipt: { ...base().receipt, status: "draft" } }))).toBe("not_confirmed");
    expect(receiptLock(base({ allocations: [] }))).toBe("legacy_link");
    expect(receiptLock(base())).toBeNull();
  });

  it("rejects zero, negative, sub-cent amounts and broken dates", () => {
    for (const amount of [0, -5, NaN, 10.005]) {
      expect(planReceiptEdit(base(), { amount, date: "2027-01-05", payment_method: "cash" })).toEqual({ ok: false, blocker: "invalid" });
    }
    expect(planReceiptEdit(base(), { amount: 100, date: "", payment_method: "cash" })).toEqual({ ok: false, blocker: "invalid" });
  });

  it("audit keeps old and new amount, date and method", () => {
    const next = { amount: 100, date: "2027-01-03", payment_method: "card" };
    const c = receiptAuditChanges(base(), next, ok(planReceiptEdit(base(), next)));
    expect(c.amount).toEqual({ from: 150, to: 100 });
    expect(c.date).toEqual({ from: "2027-01-05", to: "2027-01-03" });
    expect(c.payment_method).toEqual({ from: "cash", to: "card" });
    expect(c.session_allocation).toEqual({ from: 150, to: 100 });
  });
});
