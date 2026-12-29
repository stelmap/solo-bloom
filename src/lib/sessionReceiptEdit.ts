/**
 * Editing one recorded receipt from the appointment card while the meeting is not closed.
 * Pure rules only: what is locked, and what a new amount does to this meeting, the client's
 * prepayment and other meetings. The save (hooks/useSessionReceiptEdit) applies exactly this plan.
 */

const EPS = 0.001;
const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const ACTIVE = new Set(["scheduled", "confirmed", "reminder_sent"]);

/**
 * What an already issued invoice means for editing its payment. The app has no invoice
 * correction document, and a new receipt gets its invoice at once, so "block" would lock
 * nearly every payment. "confirm" keeps the invoice exactly as issued (number, amounts, dates;
 * never deleted, rewritten or re-issued) and saves only after the user accepts that the
 * invoice and the payment will differ. Owner decision pending: switch to "block" here.
 */
export type InvoicedReceiptPolicy = "confirm" | "block";
export const INVOICED_RECEIPT_POLICY: InvoicedReceiptPolicy = "confirm";

export type ReceiptBlocker =
  | "invoice"           // an invoice was issued for this receipt; its snapshot must stay true
  | "not_confirmed"     // draft or cancelled receipt
  | "internal"          // prepayment movement, not money received
  | "legacy_link"       // old receipt tied to the meeting without an allocation row
  | "closed"            // meeting completed / cancelled: the existing flows apply
  | "group"             // group money is per participant
  | "shared_shortfall"  // new amount is smaller than what other meetings already use
  | "invalid";          // amount or date is not usable

export interface ReceiptEditContext {
  receipt: {
    id: string; amount: number; date: string; payment_method: string | null;
    status?: string | null; source?: string | null; payment_source?: string | null; updated_at?: string | null;
  };
  /** Every allocation of this receipt, to any meeting. */
  allocations: { id: string; appointment_id: string; allocated_amount: number }[];
  session: { id: string; price: number; status?: string | null; isGroup?: boolean };
  /** Confirmed money other receipts already put on this meeting. */
  otherReceiptsToSession: number;
  /** Part of this receipt that settled an imported opening debt. */
  openingDebtPaid: number;
  invoice: { id: string; invoice_number: string; total_amount?: number } | null;
}

export interface ReceiptEditInput { amount: number; date: string; payment_method: string | null }

export interface ReceiptEditPlan {
  ok: true;
  changed: boolean;
  fields: { amount: boolean; date: boolean; method: boolean };
  /** This receipt's share on this meeting, and what the meeting still owes afterwards. */
  session: { before: number; after: number; dueAfter: number };
  /** Unlinked part of this receipt kept as the client's prepayment. */
  prepayment: { before: number; after: number };
  /** Other meetings paid by the same receipt: never changed here. */
  others: { count: number; total: number };
  /** The change reaches beyond this meeting, so the user must confirm what they were shown. */
  needsConfirmation: boolean;
  /** Issued invoice that stays exactly as it is and will differ from the payment after this change. */
  invoiceKept: { invoice_number: string; total_amount?: number } | null;
}
export type ReceiptEditResult = ReceiptEditPlan | { ok: false; blocker: ReceiptBlocker };

/** Why this receipt cannot be edited from the card at all, whatever the new values are. */
export function receiptLock(ctx: ReceiptEditContext, policy: InvoicedReceiptPolicy = INVOICED_RECEIPT_POLICY): ReceiptBlocker | null {
  if (ctx.session.isGroup) return "group";
  if (!ACTIVE.has(String(ctx.session.status ?? ""))) return "closed";
  if (String(ctx.receipt.status ?? "confirmed") !== "confirmed") return "not_confirmed";
  if (ctx.receipt.source === "prepayment_withdrawal" || ctx.receipt.payment_source === "prepaid_balance") return "internal";
  if (!ctx.allocations.some((a) => a.appointment_id === ctx.session.id)) return "legacy_link";
  if (ctx.invoice && policy === "block") return "invoice";
  return null;
}

export function planReceiptEdit(ctx: ReceiptEditContext, next: ReceiptEditInput, policy: InvoicedReceiptPolicy = INVOICED_RECEIPT_POLICY): ReceiptEditResult {
  const lock = receiptLock(ctx, policy);
  if (lock) return { ok: false, blocker: lock };

  const amount = r2(next.amount);
  if (!Number.isFinite(Number(next.amount)) || amount <= 0 || Math.abs(amount - Number(next.amount)) > 1e-9) return { ok: false, blocker: "invalid" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(next.date ?? "")) || Number.isNaN(Date.parse(next.date))) return { ok: false, blocker: "invalid" };

  const old = r2(ctx.receipt.amount);
  const own = ctx.allocations.filter((a) => a.appointment_id === ctx.session.id);
  const rest = ctx.allocations.filter((a) => a.appointment_id !== ctx.session.id && Number(a.allocated_amount) > EPS);
  const before = r2(own.reduce((s, a) => s + Number(a.allocated_amount || 0), 0));
  const othersTotal = r2(rest.reduce((s, a) => s + Number(a.allocated_amount || 0), 0));
  const fixed = r2(othersTotal + Math.max(Number(ctx.openingDebtPaid || 0), 0));
  const prepayBefore = Math.max(r2(old - fixed - before), 0);
  const price = Math.max(Number(ctx.session.price || 0), 0);
  const otherPaid = Math.max(Number(ctx.otherReceiptsToSession || 0), 0);

  const fields = {
    amount: Math.abs(amount - old) > EPS,
    date: next.date !== ctx.receipt.date,
    method: (next.payment_method ?? null) !== (ctx.receipt.payment_method ?? null),
  };
  const changed = fields.amount || fields.date || fields.method;

  let after = before;
  let prepayAfter = prepayBefore;
  if (fields.amount) {
    // Other meetings and settled opening debt keep their money; only this meeting and the
    // unlinked remainder move. Meeting first, leftover stays prepayment (same rule as "Add payment").
    const available = r2(amount - fixed);
    if (available < -EPS) return { ok: false, blocker: "shared_shortfall" };
    const cap = Math.max(r2(price - otherPaid), 0);
    after = r2(Math.min(cap, Math.max(available, 0)));
    prepayAfter = Math.max(r2(available - after), 0);
  }
  const dueAfter = Math.max(r2(price - otherPaid - after), 0);
  const shared = rest.length > 0 || Number(ctx.openingDebtPaid || 0) > EPS;
  return {
    ok: true, changed, fields,
    session: { before, after, dueAfter },
    prepayment: { before: prepayBefore, after: prepayAfter },
    others: { count: rest.length, total: othersTotal },
    needsConfirmation: changed && (shared || !!ctx.invoice || (fields.amount && (prepayBefore > EPS || prepayAfter > EPS))),
    invoiceKept: changed && ctx.invoice ? { invoice_number: ctx.invoice.invoice_number, total_amount: ctx.invoice.total_amount } : null,
  };
}

/** Old → new values kept in the existing income audit trail. */
export function receiptAuditChanges(ctx: ReceiptEditContext, next: ReceiptEditInput, plan: ReceiptEditPlan) {
  return {
    amount: { from: r2(ctx.receipt.amount), to: r2(next.amount) },
    date: { from: ctx.receipt.date, to: next.date },
    payment_method: { from: ctx.receipt.payment_method ?? null, to: next.payment_method ?? null },
    session_allocation: { from: plan.session.before, to: plan.session.after },
    prepayment: { from: plan.prepayment.before, to: plan.prepayment.after },
    // The invoice itself is not edited; this records that it was left as issued, knowingly.
    invoice_left_unchanged: plan.invoiceKept,
  };
}
