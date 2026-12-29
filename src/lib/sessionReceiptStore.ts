/**
 * Reads and saves for "edit one recorded receipt" from the appointment card. Takes the data
 * client as an argument so the same code is exercised by the hook and by isolated checks.
 * Only the chosen receipt and its share on this meeting are written; other receipts, other
 * meetings, invoices, the meeting's price, date and status are never touched.
 */
import { planReceiptEdit, receiptAuditChanges, type ReceiptEditContext, type ReceiptEditInput, type ReceiptEditPlan } from "./sessionReceiptEdit";

type Db = any;
const fail = (code: string): never => { throw new Error(code); };

export interface SessionReceiptRow {
  incomeId: string; allocationId: string | null; allocated: number;
  income: any; invoiceNumber: string | null; legacy: boolean;
}

/** Receipts recorded for one meeting: linked ones, plus old receipts tied to it directly. */
export async function listSessionReceipts(db: Db, appointmentId: string): Promise<SessionReceiptRow[]> {
  const cols = "id, amount, date, payment_method, payment_method_name, status, source, payment_source, comment, updated_at, created_at";
  const [{ data: allocs, error: e1 }, { data: direct, error: e2 }] = await Promise.all([
    db.from("income_session_allocations").select(`id, allocated_amount, income:income_id(${cols})`).eq("appointment_id", appointmentId),
    db.from("income").select(cols).eq("appointment_id", appointmentId).neq("source", "prepayment_withdrawal"),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  const rows: SessionReceiptRow[] = [];
  const seen = new Set<string>();
  for (const a of (allocs ?? []) as any[]) {
    if (!a.income || a.income.source === "prepayment_withdrawal" || Number(a.allocated_amount || 0) <= 0) continue;
    seen.add(a.income.id);
    rows.push({ incomeId: a.income.id, allocationId: a.id, allocated: Number(a.allocated_amount), income: a.income, invoiceNumber: null, legacy: false });
  }
  for (const i of (direct ?? []) as any[]) {
    if (seen.has(i.id) || Number(i.amount || 0) <= 0) continue;
    rows.push({ incomeId: i.id, allocationId: null, allocated: Number(i.amount), income: i, invoiceNumber: null, legacy: true });
  }
  if (rows.length) {
    const { data: inv, error } = await db.from("invoices").select("income_id, invoice_number").in("income_id", rows.map((r) => r.incomeId));
    if (error) throw error;
    const byIncome = new Map(((inv ?? []) as any[]).map((i) => [i.income_id, i.invoice_number]));
    rows.forEach((r) => { r.invoiceNumber = byIncome.get(r.incomeId) ?? null; });
  }
  return rows.sort((a, b) => String(a.income.date).localeCompare(String(b.income.date)) || String(a.income.created_at).localeCompare(String(b.income.created_at)));
}

/** Everything the rules need about one receipt and one meeting, read fresh. */
export async function fetchReceiptContext(db: Db, incomeId: string, appointmentId: string): Promise<ReceiptEditContext> {
  const [inc, apt, allocs, other, inv, cov, opening, grp] = await Promise.all([
    db.from("income").select("id, amount, date, payment_method, status, source, payment_source, updated_at, client_id").eq("id", incomeId).maybeSingle(),
    db.from("appointments").select("id, price, status").eq("id", appointmentId).maybeSingle(),
    db.from("income_session_allocations").select("id, appointment_id, allocated_amount").eq("income_id", incomeId),
    db.from("income_session_allocations").select("allocated_amount, income:income_id!inner(status)").eq("appointment_id", appointmentId).neq("income_id", incomeId),
    db.from("invoices").select("id, invoice_number, total_amount").eq("income_id", incomeId).limit(1),
    db.from("invoice_payment_coverage").select("invoice_id, invoice:invoice_id(id, invoice_number, total_amount)").eq("income_id", incomeId).limit(1),
    db.from("client_opening_debt_payments").select("amount").eq("income_id", incomeId),
    db.from("group_sessions").select("id").eq("appointment_id", appointmentId).limit(1),
  ]);
  for (const r of [inc, apt, allocs, other, inv, cov, opening, grp]) if (r.error) throw r.error;
  // Not found also covers another practice's record: row-level access hides it.
  if (!inc.data || !apt.data) fail("RECEIPT_NOT_FOUND");
  const invoice = (inv.data ?? [])[0] ?? (cov.data ?? [])[0]?.invoice ?? null;
  return {
    receipt: { ...inc.data, amount: Number(inc.data.amount) },
    allocations: ((allocs.data ?? []) as any[]).map((a) => ({ id: a.id, appointment_id: a.appointment_id, allocated_amount: Number(a.allocated_amount) })),
    session: { id: apt.data.id, price: Number(apt.data.price || 0), status: apt.data.status, isGroup: (grp.data ?? []).length > 0 },
    otherReceiptsToSession: ((other.data ?? []) as any[]).filter((a) => a.income?.status === "confirmed").reduce((s, a) => s + Number(a.allocated_amount || 0), 0),
    openingDebtPaid: ((opening.data ?? []) as any[]).reduce((s, p) => s + Number(p.amount || 0), 0),
    invoice: invoice ? { id: invoice.id, invoice_number: invoice.invoice_number, total_amount: Number(invoice.total_amount) } : null,
  };
}

export interface SaveReceiptEditInput extends ReceiptEditInput {
  incomeId: string; appointmentId: string;
  /** `updated_at` the form was filled from: a stale form or a second click cannot save. */
  expectedUpdatedAt: string | null;
  /** The user saw and accepted the effect on prepayment / other meetings. */
  confirmed: boolean;
  reason?: string;
}

async function recalc(db: Db, ids: string[]) {
  for (const id of Array.from(new Set(ids))) {
    const { error } = await db.rpc("recalc_my_appointment_payment_status", { p_appointment_id: id });
    if (error) fail("RECALC_FAILED");
  }
}

/**
 * Applies one edit. Order: audit → receipt (guarded by updated_at) → this meeting's share →
 * prepayment note → recalculation. A failure after the receipt was written puts the old
 * values back, so the receipt and its share never disagree.
 */
export async function saveReceiptEdit(db: Db, userId: string, input: SaveReceiptEditInput): Promise<ReceiptEditPlan> {
  const ctx = await fetchReceiptContext(db, input.incomeId, input.appointmentId);
  const result = planReceiptEdit(ctx, input);
  if (!result.ok) return fail(`RECEIPT_BLOCKED:${(result as any).blocker}`);
  const plan = result;
  const linked = ctx.allocations.map((a) => a.appointment_id);
  if (input.expectedUpdatedAt && ctx.receipt.updated_at && input.expectedUpdatedAt !== ctx.receipt.updated_at) fail("RECEIPT_CHANGED");
  if (!plan.changed) { await recalc(db, linked); return plan; }
  if (plan.needsConfirmation && !input.confirmed) fail("RECEIPT_CONFIRM_REQUIRED");

  const own = ctx.allocations.find((a) => a.appointment_id === ctx.session.id)!;
  const { data: audit, error: auditErr } = await db.from("income_audit").insert({
    user_id: userId, income_id: ctx.receipt.id, action: "update",
    snapshot: {
      origin: "appointment_card", appointment_id: ctx.session.id, reason: input.reason?.trim() || null,
      previous: ctx.receipt, previous_allocations: ctx.allocations, invoice: ctx.invoice, changes: receiptAuditChanges(ctx, input, plan),
    },
  }).select("id").single();
  if (auditErr) throw auditErr;
  const dropAudit = async () => { await db.from("income_audit").delete().eq("id", audit.id); };

  let upd = db.from("income").update({ amount: input.amount, date: input.date, payment_method: input.payment_method ?? ctx.receipt.payment_method })
    .eq("id", ctx.receipt.id).eq("status", "confirmed");
  if (ctx.receipt.updated_at) upd = upd.eq("updated_at", ctx.receipt.updated_at);
  const { data: written, error: updErr } = await upd.select("id");
  if (updErr) { await dropAudit(); throw updErr; }
  if (!written?.length) { await dropAudit(); fail("RECEIPT_CHANGED"); }

  if (plan.fields.amount) {
    const share = plan.session.after > 0.001
      ? await db.from("income_session_allocations").update({ allocated_amount: plan.session.after }).eq("id", own.id).select("id")
      : await db.from("income_session_allocations").delete().eq("id", own.id).select("id");
    if (share.error || !share.data?.length) {
      await db.from("income").update({ amount: ctx.receipt.amount, date: ctx.receipt.date, payment_method: ctx.receipt.payment_method }).eq("id", ctx.receipt.id);
      await dropAudit();
      if (share.error) throw share.error;
      fail("RECEIPT_CHANGED");
    }
    // The unlinked remainder is also kept as a prepayment note for this receipt (same as "Add payment").
    if (Math.abs(plan.prepayment.after - plan.prepayment.before) > 0.001) {
      const { data: credits } = await db.from("client_credits").select("id").eq("income_id", ctx.receipt.id);
      if (credits?.length) await db.from("client_credits").delete().eq("income_id", ctx.receipt.id);
      if (plan.prepayment.after > 0.001 && (ctx.receipt as any).client_id) {
        await db.from("client_credits").insert({
          user_id: userId, client_id: (ctx.receipt as any).client_id, income_id: ctx.receipt.id,
          amount: plan.prepayment.after, description: "Prepayment / overpayment from income confirmation",
        });
      }
    }
  }
  await recalc(db, linked);
  return plan;
}
