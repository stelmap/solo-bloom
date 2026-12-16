/**
 * FIN-UX-01 — turns the rows the finance pages already load (payments, expenses,
 * meetings, the unpaid ledger) into the MonthInput that src/lib/finUx.ts calculates from.
 * Read-only mapping: no new money rule, no currency conversion, no guessed dates.
 */
import type { ExpenseRow, MeetingRow, MonthInput, Receipt, Ymd } from "./finUx";

type Row = Record<string, any>;
const day = (v: unknown): Ymd => String(v ?? "").slice(0, 10);
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = (n: number) => Math.round(n * 100) / 100;

const PREPAID = new Set(["paid_now", "paid_in_advance", "paid_from_prepayment"]);
const OPEN = new Set(["scheduled", "confirmed", "reminder_sent"]);

/** A tax row is never a regular expense (same test the forecast page uses). */
export const isTaxExpense = (e: Row) => e.category === "Tax" || !!e.tax_setting_id;
const FIXED_HINTS = ["rent", "subscription", "software", "tool", "insurance", "admin", "оренда", "подписк", "підписк"];
/** Regular cost: a repeating expense, or a category that is regular by nature (same test the costs page always used). */
export const isRecurringExpense = (e: Row) =>
  Boolean(e.is_recurring || e.template_id || e.recurrence_type) || FIXED_HINTS.some((h) => String(e.category || "").toLowerCase().includes(h));
export const isPaidExpense = (e: Row) => e.payment_status === "paid" || e.instance_status === "paid";

/**
 * D2: a paid expense belongs to the day it was actually paid; an unpaid or planned one to its
 * planned date. A paid expense without a stored payment date keeps its planned date (and is
 * counted in `paidWithoutDate`) — the date is never guessed.
 */
export function expenseDay(e: Row): Ymd {
  return isPaidExpense(e) && e.paid_date ? day(e.paid_date) : day(e.date);
}

export interface BuildArgs {
  month: string; asOf: Ymd; currency: string;
  income: Row[]; expenses: Row[]; appointments: Row[];
  /** Rows of useExpectedPayments (participant-level unpaid ledger). */
  debts: Row[];
}

export function buildMonthInput(a: BuildArgs): MonthInput & { paidWithoutDate: number; groupMeetings: number } {
  const receipts: Receipt[] = [];
  for (const i of a.income) {
    if ((i.status ?? "confirmed") !== "confirmed" || i.source === "prepayment_withdrawal" || i.is_demo) continue;
    const amount = num(i.amount);
    if (amount === 0 || !i.date) continue;
    receipts.push({
      id: String(i.id), date: day(i.date), amount: Math.abs(amount), currency: a.currency,
      kind: amount < 0 ? "refund" : "receipt",
      label: i.appointments?.clients?.name ?? i.description ?? "",
    });
  }

  const expenses: ExpenseRow[] = []; let paidWithoutDate = 0;
  for (const e of a.expenses) {
    if (e.is_template || !e.date) continue;
    const paid = isPaidExpense(e);
    if (paid && !e.paid_date && !isTaxExpense(e) && e.instance_status !== "cancelled" && day(e.date).slice(0, 7) === a.month) paidWithoutDate++;
    expenses.push({
      id: String(e.id), date: expenseDay(e), amount: num(e.amount), currency: a.currency, paid,
      category: String(e.category ?? ""), isTax: isTaxExpense(e), cancelled: e.instance_status === "cancelled",
      recurring: isRecurringExpense(e), taxAuto: !!e.tax_setting_id,
      label: e.description ?? "",
    });
  }

  const owedByMeeting = new Map<string, number>();
  for (const d of a.debts) {
    if (d.kind === "opening" || !d.appointment_id) continue;
    owedByMeeting.set(d.appointment_id, round2((owedByMeeting.get(d.appointment_id) ?? 0) + num(d.amount)));
  }

  const meetings: MeetingRow[] = []; let groupMeetings = 0;
  for (const m of a.appointments) {
    if (!m.scheduled_at) continue;
    const date = day(m.scheduled_at); const isGroup = !!m.group_session_id;
    const owed = owedByMeeting.get(m.id) ?? 0;
    const label = (isGroup ? m.group_sessions?.groups?.name : m.clients?.name) ?? m.services?.name ?? "";
    const base = { id: String(m.id), date, currency: a.currency, kind: isGroup ? "group" as const : "individual" as const, label };
    if (m.status === "completed") {
      if (isGroup && date.slice(0, 7) === a.month && date <= a.asOf) groupMeetings++;
      const price = Math.max(num(m.price), owed);
      meetings.push({ ...base, status: "completed", price, paid: round2(price - owed) });
    } else if (m.status === "cancelled" || m.status === "no-show") {
      if (owed > 0) meetings.push({ ...base, status: "cancelled_charged", price: owed, paid: 0 });
    } else if (OPEN.has(m.status)) {
      meetings.push({ ...base, status: "scheduled", price: num(m.price), paid: 0, prepaid: PREPAID.has(m.payment_status), partial: m.payment_status === "partially_paid" });
    }
  }
  return { month: a.month, asOf: a.asOf, currency: a.currency, receipts, expenses, meetings, paidWithoutDate, groupMeetings };
}

/** Received and paid totals for the months ending at `month`, same rules as the month itself. */
export function trendMonths(a: Omit<BuildArgs, "month">, month: string, count: number): Array<{ month: string; received: number; paid: number }> {
  const [y, m] = month.split("-").map(Number);
  const input = buildMonthInput({ ...a, month });
  return Array.from({ length: count }, (_, k) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - k), 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const inM = (x: { date: Ymd }) => x.date.slice(0, 7) === key && x.date <= a.asOf;
    const received = input.receipts.filter(inM).reduce((s, r) => s + (r.kind === "refund" ? -r.amount : r.amount), 0);
    const paid = input.expenses.filter((e) => inM(e) && e.paid && !e.isTax && !e.cancelled).reduce((s, e) => s + e.amount, 0);
    return { month: key, received: round2(received), paid: round2(paid) };
  });
}
