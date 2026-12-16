/**
 * FIN-UX-01 — pure display calculations for the proposed Practice Overview,
 * month-end forecast, cost and acquisition screens. Nothing here reads or
 * writes the database; the existing finance pages are not wired to it yet.
 * Dates are practice wall-clock "YYYY-MM-DD" strings, compared as text.
 */
export type Ymd = string;

export interface Receipt { id: string; date: Ymd; amount: number; currency: string; kind: "receipt" | "refund"; label?: string }
export interface ExpenseRow {
  id: string; date: Ymd; amount: number; currency: string; paid: boolean; category: string; isTax?: boolean; cancelled?: boolean; label?: string;
  /** Repeating or regular cost (rent, subscriptions); used only by the year views. */
  recurring?: boolean;
  /** Tax row created by a tax rule: the rule already estimates it, so it is never added again. */
  taxAuto?: boolean;
}
export interface MeetingRow {
  id: string; date: Ymd; currency: string; price: number; paid: number;
  status: "completed" | "scheduled" | "cancelled_charged" | "cancelled";
  kind: "individual" | "group"; participants?: number;
  /** Money was received earlier (prepayment) and is not owed again. */
  prepaid?: boolean; label?: string;
  /** Marked partly paid while still scheduled; the paid part is not stored, so the full price is expected. */
  partial?: boolean;
}
export interface MonthInput {
  month: string; // "YYYY-MM"
  asOf: Ymd;
  currency: string;
  receipts: Receipt[]; expenses: ExpenseRow[]; meetings: MeetingRow[];
  /** Owner stated there are no expenses this month (distinguishes "none" from "not entered"). */
  expensesConfirmedNone?: boolean;
}

const inMonth = (d: Ymd, m: string) => d.slice(0, 7) === m;
const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = <T,>(xs: T[], f: (x: T) => number) => round2(xs.reduce((s, x) => s + f(x), 0));
const outstanding = (m: MeetingRow) => (m.prepaid ? 0 : Math.max(0, round2(m.price - m.paid)));

export type CoverageState = "missing" | "no_expenses" | "in_progress" | "covered";

export interface MonthFigures {
  received: number; refunds: number;
  paidExpenses: number; unpaidExpenses: number; totalExpenses: number;
  difference: number;
  coverage: { state: CoverageState; pct: number | null; remaining: number | null; pending: number; remainingAfterPending: number | null };
  pending: { amount: number; meetings: MeetingRow[] };
  cancellationCharges: { amount: number; meetings: MeetingRow[] };
  expectedFuture: { amount: number; meetings: MeetingRow[] };
  forecast: number;
  taxes: number;
  completedMeetings: number; groupAttendances: number;
  costPerMeeting: number | null;
  categories: Array<{ category: string; paid: number; unpaid: number }>;
  /** Amounts in other currencies are listed, never converted or added. */
  otherCurrencies: Array<{ currency: string; received: number; expenses: number }>;
  rows: { receipts: Receipt[]; paid: ExpenseRow[]; unpaid: ExpenseRow[]; completed: MeetingRow[] };
}

export function monthFigures(input: MonthInput): MonthFigures {
  const { month, asOf, currency } = input;
  const mine = <T extends { currency: string }>(x: T) => x.currency === currency;

  const receipts = input.receipts.filter((r) => mine(r) && inMonth(r.date, month) && r.date <= asOf);
  const refunds = sum(receipts.filter((r) => r.kind === "refund"), (r) => r.amount);
  const received = round2(sum(receipts.filter((r) => r.kind === "receipt"), (r) => r.amount) - refunds);

  const live = input.expenses.filter((e) => !e.cancelled && inMonth(e.date, month));
  const exp = live.filter((e) => mine(e) && !e.isTax);
  const paid = exp.filter((e) => e.paid);
  const unpaid = exp.filter((e) => !e.paid);
  const paidExpenses = sum(paid, (e) => e.amount);
  const unpaidExpenses = sum(unpaid, (e) => e.amount);
  const totalExpenses = round2(paidExpenses + unpaidExpenses);
  const taxes = sum(live.filter((e) => mine(e) && e.isTax), (e) => e.amount);

  const meetings = input.meetings.filter((m) => mine(m) && inMonth(m.date, month));
  const completed = meetings.filter((m) => m.status === "completed" && m.date <= asOf);
  const pendingMeetings = completed.filter((m) => outstanding(m) > 0);
  const pending = sum(pendingMeetings, outstanding);
  const charged = meetings.filter((m) => m.status === "cancelled_charged" && outstanding(m) > 0);
  // A meeting still open today is expected money too; open meetings from past days are not guessed.
  const future = meetings.filter((m) => m.status === "scheduled" && m.date >= asOf && outstanding(m) > 0);
  const expectedFuture = sum(future, outstanding);

  const difference = round2(received - paidExpenses);
  const forecast = round2(difference + pending + expectedFuture - unpaidExpenses);

  let state: CoverageState;
  if (exp.length === 0) state = input.expensesConfirmedNone ? "no_expenses" : "missing";
  else state = received >= totalExpenses ? "covered" : "in_progress";
  const hasTotal = state === "in_progress" || state === "covered";
  const remaining = hasTotal ? Math.max(0, round2(totalExpenses - received)) : null;

  const cats = new Map<string, { category: string; paid: number; unpaid: number }>();
  for (const e of exp) {
    const c = cats.get(e.category) ?? { category: e.category, paid: 0, unpaid: 0 };
    if (e.paid) c.paid = round2(c.paid + e.amount); else c.unpaid = round2(c.unpaid + e.amount);
    cats.set(e.category, c);
  }

  const others = new Map<string, { currency: string; received: number; expenses: number }>();
  const other = (c: string) => { if (!others.has(c)) others.set(c, { currency: c, received: 0, expenses: 0 }); return others.get(c)!; };
  for (const r of input.receipts) if (!mine(r) && inMonth(r.date, month) && r.date <= asOf) other(r.currency).received = round2(other(r.currency).received + (r.kind === "refund" ? -r.amount : r.amount));
  for (const e of live) if (!mine(e) && !e.isTax) other(e.currency).expenses = round2(other(e.currency).expenses + e.amount);

  return {
    received, refunds, paidExpenses, unpaidExpenses, totalExpenses, difference,
    coverage: {
      state,
      // Only money actually received fills the bar; expected money never does.
      pct: hasTotal ? Math.min(100, Math.floor((received / totalExpenses) * 100)) : null,
      remaining, pending,
      remainingAfterPending: remaining === null ? null : Math.max(0, round2(remaining - pending)),
    },
    pending: { amount: pending, meetings: pendingMeetings },
    cancellationCharges: { amount: sum(charged, outstanding), meetings: charged },
    expectedFuture: { amount: expectedFuture, meetings: future },
    forecast, taxes,
    completedMeetings: completed.length,
    groupAttendances: completed.reduce((s, m) => s + (m.kind === "group" ? m.participants ?? 0 : 1), 0),
    costPerMeeting: completed.length > 0 ? round2(paidExpenses / completed.length) : null,
    categories: [...cats.values()].sort((a, b) => b.paid + b.unpaid - (a.paid + a.unpaid)),
    otherCurrencies: [...others.values()],
    rows: { receipts, paid, unpaid, completed },
  };
}

/* ── Where new clients come from ─────────────────────────────────── */
export interface NewClient { id: string; createdOn: Ymd; sourceId: string | null }
export interface SourceShare { sourceId: string | null; count: number; pct: number }

/** Unique client cards created in the range, grouped by their current source. */
export function sourceDistribution(clients: NewClient[], from: Ymd, to: Ymd): { total: number; rows: SourceShare[] } {
  const seen = new Map<string, NewClient>();
  for (const c of clients) if (c.createdOn >= from && c.createdOn <= to) seen.set(c.id, c);
  const counts = new Map<string | null, number>();
  for (const c of seen.values()) counts.set(c.sourceId, (counts.get(c.sourceId) ?? 0) + 1);
  const total = seen.size;
  const rows = [...counts.entries()]
    .map(([sourceId, count]) => ({ sourceId, count, pct: total ? Math.round((count / total) * 100) : 0 }))
    .sort((a, b) => (a.sourceId === null ? 1 : b.sourceId === null ? -1 : b.count - a.count));
  return { total, rows };
}

/* ── My public page ──────────────────────────────────────────────── */
export interface FunnelInput {
  /** null = not measured for this period (never shown as zero). */
  visitors: number | null; pageViews: number | null; bookingClicks: number | null;
  requests: number | null; confirmedClients: number | null; newClients: number | null;
}
/** A rate exists only when both steps were measured for the same linked group. */
export function rate(part: number | null, whole: number | null): number | null {
  if (part === null || whole === null || whole <= 0) return null;
  return Math.round((part / whole) * 100);
}
export function funnelRates(f: FunnelInput) {
  return {
    clickRate: rate(f.bookingClicks, f.visitors),
    requestRate: rate(f.requests, f.bookingClicks),
    confirmRate: rate(f.confirmedClients, f.requests),
    overall: rate(f.confirmedClients, f.visitors),
  };
}
