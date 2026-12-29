/**
 * Payments recorded for a meeting that is not closed: the list shown on the card, detaching a
 * shared payment from this meeting, and the status refresh after a removal. Deleting a payment
 * itself stays with the existing useDeleteIncomeConfirmation. The data client is an argument so
 * the same code runs in the hook and in isolated checks.
 */
import { receiptRemovalKind, type ReceiptRemovalKind } from "./sessionReceiptRemoval";

type Db = any;
const ACTIVE = ["scheduled", "confirmed", "reminder_sent"];
const PAID = ["paid_now", "paid_in_advance", "partially_paid", "paid_from_prepayment", "partially_paid_from_prepayment"];

export interface SessionReceiptRow {
  incomeId: string; allocationId: string | null; allocated: number;
  income: any; invoiceNumber: string | null; kind: ReceiptRemovalKind;
}

/** Confirmed payments recorded for one meeting: linked ones, plus old payments tied to it directly. */
export async function listSessionReceipts(db: Db, appointmentId: string): Promise<SessionReceiptRow[]> {
  const cols = "id, amount, date, payment_method, payment_method_name, status, source, payment_source, created_at";
  const [{ data: allocs, error: e1 }, { data: direct, error: e2 }] = await Promise.all([
    db.from("income_session_allocations").select(`id, allocated_amount, income:income_id(${cols})`).eq("appointment_id", appointmentId),
    db.from("income").select(cols).eq("appointment_id", appointmentId),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const real = (i: any) => i && i.status === "confirmed" && i.source !== "prepayment_withdrawal" && i.payment_source !== "prepaid_balance";
  const base: { incomeId: string; allocationId: string | null; allocated: number; income: any; legacy: boolean }[] = [];
  const seen = new Set<string>();
  for (const a of (allocs ?? []) as any[]) {
    if (a.income) seen.add(a.income.id);
    if (!real(a.income) || Number(a.allocated_amount || 0) <= 0) continue;
    base.push({ incomeId: a.income.id, allocationId: a.id, allocated: Number(a.allocated_amount), income: a.income, legacy: false });
  }
  for (const i of (direct ?? []) as any[]) {
    if (seen.has(i.id) || !real(i) || Number(i.amount || 0) <= 0) continue;
    base.push({ incomeId: i.id, allocationId: null, allocated: Number(i.amount), income: i, legacy: true });
  }
  if (!base.length) return [];
  const ids = base.map((r) => r.incomeId);
  const [inv, others, opening] = await Promise.all([
    db.from("invoices").select("income_id, invoice_number").in("income_id", ids),
    db.from("income_session_allocations").select("income_id").in("income_id", ids).neq("appointment_id", appointmentId),
    db.from("client_opening_debt_payments").select("income_id, amount").in("income_id", ids),
  ]);
  for (const r of [inv, others, opening]) if (r.error) throw r.error;
  const count = (rows: any[], id: string) => rows.filter((x) => x.income_id === id);
  return base
    .map((r) => ({
      incomeId: r.incomeId, allocationId: r.allocationId, allocated: r.allocated, income: r.income,
      invoiceNumber: count(inv.data ?? [], r.incomeId)[0]?.invoice_number ?? null,
      kind: receiptRemovalKind({
        amount: Number(r.income.amount), allocated: r.allocated, legacy: r.legacy,
        otherMeetings: count(others.data ?? [], r.incomeId).length,
        openingDebtPaid: count(opening.data ?? [], r.incomeId).reduce((s, p) => s + Number(p.amount || 0), 0),
      }),
    }))
    .sort((a, b) => String(a.income.date).localeCompare(String(b.income.date)) || String(a.income.created_at).localeCompare(String(b.income.created_at)));
}

/**
 * Removes only the link between one payment and one meeting. The payment, its amount and its
 * links to other meetings stay; the freed money counts as the client's prepayment again.
 */
export async function detachReceipt(db: Db, userId: string, allocationId: string, appointmentId: string): Promise<void> {
  const { data: row, error } = await db.from("income_session_allocations").select("*").eq("id", allocationId).eq("appointment_id", appointmentId).maybeSingle();
  if (error) throw error;
  if (!row) throw new Error("RECEIPT_NOT_FOUND"); // already removed, or not this practice's record
  const { data: audit, error: auditErr } = await db.from("income_audit").insert({
    user_id: userId, income_id: row.income_id, action: "detach",
    snapshot: { origin: "appointment_card", appointment_id: appointmentId, detached_allocation: row },
  }).select("id").single();
  if (auditErr) throw auditErr;
  const { data: gone, error: delErr } = await db.from("income_session_allocations").delete().eq("id", allocationId).select("id");
  if (delErr || !gone?.length) {
    await db.from("income_audit").delete().eq("id", audit.id);
    throw delErr ?? new Error("RECEIPT_NOT_FOUND");
  }
}

/**
 * After a removal: the existing recalculation, then — because that recalculation keeps a paid
 * mark on a meeting that is not closed — clear the mark when no confirmed money is left on it.
 * Only the payment mark is written; price, date and meeting status are never touched.
 */
export async function refreshMeetingAfterRemoval(db: Db, appointmentId: string): Promise<void> {
  const { error } = await db.rpc("recalc_my_appointment_payment_status", { p_appointment_id: appointmentId });
  if (error) throw error;
  const left = await listSessionReceipts(db, appointmentId);
  if (left.length) return;
  const { error: updErr } = await db.from("appointments").update({ payment_status: "not_applicable" })
    .eq("id", appointmentId).in("status", ACTIVE).in("payment_status", PAID);
  if (updErr) throw updErr;
}
