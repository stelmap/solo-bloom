/**
 * FIN-UX-03 — one calculation for the annual forecast chart, the twelve month cards and the
 * year charts on the costs page. Pure: built on the MonthInput and monthFigures of finUx.ts,
 * so a month here always agrees with the monthly screens. No currency conversion, no guessed dates.
 */
import { monthFigures, type ExpenseRow, type MonthFigures, type MonthInput, type Ymd } from "./finUx";

export interface TaxRule {
  id: string; name: string;
  type: "percentage" | "fixed"; rate: number; fixed: number;
  frequency: "monthly" | "quarterly";
  /** What a percentage is applied to. */
  on: "income" | "profit";
  /** First day the rule applies ("YYYY-MM-DD"); empty = always. */
  start?: string | null;
}
export type MonthKind = "past" | "current" | "future";
export interface TaxLine { id: string; name: string; amount: number; quarterly: boolean }
export interface TaxDue { id: string; name: string; amount: number; period: string }
export interface YearMonth {
  month: string; kind: MonthKind; f: MonthFigures;
  income: { received: number; pending: number; scheduled: number; total: number };
  expenses: { paid: number; planned: number; averaged: number; total: number; averagedRows: Array<{ category: string; amount: number }>; unpaidPast: number };
  taxes: { accrued: number; lines: TaxLine[]; manual: number; due: TaxDue[] };
  net: number;
  meetings: { completed: number; scheduled: number; total: number };
  /** Completed meetings of a past month that are still unpaid: listed, never added to the month. */
  stillUnpaid: number;
  partlyPaid: { count: number; amount: number };
}
export interface YearModel {
  year: number; months: YearMonth[];
  totals: { income: number; expenses: number; taxes: number; net: number; meetings: number };
  /** Months the non-recurring average is taken from, and those of them without any expense entry. */
  average: { window: string[]; used: string[]; missing: string[]; byCategory: Array<{ category: string; amount: number }> };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const key = (y: number, m0: number) => { const d = new Date(Date.UTC(y, m0, 1)); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
const shift = (month: string, by: number) => { const [y, m] = month.split("-").map(Number); return key(y, m - 1 + by); };
const lastDay = (month: string): Ymd => { const [y, m] = month.split("-").map(Number); return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };
const quarterOf = (month: string) => `${month.slice(0, 4)}-Q${Math.floor((Number(month.slice(5, 7)) - 1) / 3) + 1}`;
const live = (e: ExpenseRow, currency: string) => !e.cancelled && e.currency === currency;

/** A rule applies from its start month (monthly) or from the quarter its start date falls in (quarterly). */
export function taxApplies(rule: TaxRule, month: string): boolean {
  const s = rule.start?.slice(0, 7);
  if (!s || !/^\d{4}-\d{2}$/.test(s)) return true;
  return rule.frequency === "quarterly" ? quarterOf(month) >= quarterOf(s) : month >= s;
}

/**
 * Tax estimated for the month it is earned in (accrual). A quarterly percentage is spread over
 * the quarter's months by each month's own income; a quarterly fixed amount is a third per month.
 */
export function accruedTaxes(rules: TaxRule[], month: string, income: number, expenses: number): TaxLine[] {
  const out: TaxLine[] = [];
  for (const rule of rules) {
    if (!taxApplies(rule, month)) continue;
    const quarterly = rule.frequency === "quarterly";
    const base = rule.on === "profit" ? Math.max(0, income - expenses) : Math.max(0, income);
    const amount = rule.type === "percentage" ? base * (rule.rate / 100) : quarterly ? rule.fixed / 3 : rule.fixed;
    if (r2(amount) !== 0) out.push({ id: rule.id, name: rule.name, amount: r2(amount), quarterly });
  }
  return out;
}

export function yearModel(input: MonthInput, opts: { year: number; today: Ymd; rules: TaxRule[]; averageMonths?: number }): YearModel {
  const { year, today, rules } = opts;
  const current = today.slice(0, 7);
  const cur = input.currency;
  const costs = input.expenses.filter((e) => live(e, cur) && !e.isTax);

  // Average of non-recurring costs: the complete months just before the current one.
  const window = Array.from({ length: opts.averageMonths ?? 3 }, (_, i) => shift(current, -(i + 1))).reverse();
  const used = window.filter((m) => costs.some((e) => e.date.slice(0, 7) === m));
  const sums = new Map<string, number>();
  for (const e of costs) if (!e.recurring && used.includes(e.date.slice(0, 7))) sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
  const byCategory = [...sums.entries()].map(([category, s]) => ({ category, amount: r2(s / used.length) })).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);

  const cache = new Map<string, YearMonth>();
  const build = (month: string): YearMonth => {
    const hit = cache.get(month); if (hit) return hit;
    const kind: MonthKind = month < current ? "past" : month === current ? "current" : "future";
    const f = monthFigures({ ...input, month, asOf: kind === "past" ? lastDay(month) : today });
    const income = kind === "past"
      ? { received: f.received, pending: 0, scheduled: 0, total: f.received }
      : { received: f.received, pending: f.pending.amount, scheduled: f.expectedFuture.amount, total: r2(f.received + f.pending.amount + f.expectedFuture.amount) };

    // The average is added only for a category with no entry of its own in that month.
    const known = new Set(costs.filter((e) => e.date.slice(0, 7) === month).map((e) => e.category));
    const averagedRows = kind === "past" ? [] : byCategory.filter((c) => !known.has(c.category));
    const averaged = r2(averagedRows.reduce((s, c) => s + c.amount, 0));
    const planned = kind === "past" ? 0 : f.unpaidExpenses;
    const expenses = { paid: f.paidExpenses, planned, averaged, total: r2(f.paidExpenses + planned + averaged), averagedRows, unpaidPast: kind === "past" ? f.unpaidExpenses : 0 };

    const lines = accruedTaxes(rules, month, income.total, expenses.total);
    const manual = r2(input.expenses.filter((e) => live(e, cur) && e.isTax && !e.taxAuto && e.date.slice(0, 7) === month).reduce((s, e) => s + e.amount, 0));
    const accrued = r2(lines.reduce((s, l) => s + l.amount, 0) + manual);

    const inM = input.meetings.filter((m) => m.currency === cur && m.date.slice(0, 7) === month);
    const open = kind === "past" ? [] : inM.filter((m) => m.status === "scheduled" && m.date >= today);
    const partial = open.filter((m) => m.partial && !m.prepaid);
    const row: YearMonth = {
      month, kind, f, income, expenses,
      taxes: { accrued, lines, manual, due: [] },
      net: r2(income.total - expenses.total - accrued),
      meetings: { completed: f.completedMeetings, scheduled: open.length, total: f.completedMeetings + open.length },
      stillUnpaid: kind === "past" ? f.pending.amount : 0,
      partlyPaid: { count: partial.length, amount: r2(partial.reduce((s, m) => s + m.price, 0)) },
    };
    cache.set(month, row);
    return row;
  };

  const months = Array.from({ length: 12 }, (_, i) => build(key(year, i)));
  // Payment schedule: a quarterly tax falls due in the month after its quarter. Shown for information
  // only — the money was already counted in the months it was earned, so it is never subtracted twice.
  for (const m of months) {
    if ((Number(m.month.slice(5, 7)) - 1) % 3 !== 0) continue;
    const prev = [3, 2, 1].map((b) => build(shift(m.month, -b)));
    for (const rule of rules.filter((x) => x.frequency === "quarterly")) {
      const amount = r2(prev.reduce((s, p) => s + (p.taxes.lines.find((l) => l.id === rule.id)?.amount ?? 0), 0));
      if (amount > 0) m.taxes.due.push({ id: rule.id, name: rule.name, amount, period: quarterOf(prev[0].month) });
    }
  }
  const sum = (f: (m: YearMonth) => number) => r2(months.reduce((s, m) => s + f(m), 0));
  return {
    year, months,
    totals: { income: sum((m) => m.income.total), expenses: sum((m) => m.expenses.total), taxes: sum((m) => m.taxes.accrued), net: sum((m) => m.net), meetings: months.reduce((s, m) => s + m.meetings.total, 0) },
    average: { window, used, missing: window.filter((m) => !used.includes(m)), byCategory },
  };
}

/* ── Year charts on the costs page ───────────────────────────────── */
export interface CostYear {
  rows: Array<{ month: string; all: number; paid: number; completed: number; perMeeting: number | null; elapsed: boolean }>;
  elapsedMonths: number;
  fixedPerMonth: number; variablePerMeeting: number | null;
  /** All costs of the elapsed months as a share of the money received in them; null without income. */
  costShare: number | null; costs: number; received: number;
  pressure: "low" | "moderate" | "high" | "critical" | null;
}
export function costYear(input: MonthInput, model: YearModel): CostYear {
  const rows = model.months.map((m) => ({
    month: m.month, all: m.f.totalExpenses, paid: m.f.paidExpenses, completed: m.f.completedMeetings,
    perMeeting: m.f.costPerMeeting, elapsed: m.kind !== "future",
  }));
  const elapsed = new Set(rows.filter((r) => r.elapsed).map((r) => r.month));
  const costs = input.expenses.filter((e) => live(e, input.currency) && !e.isTax && elapsed.has(e.date.slice(0, 7)));
  const fixed = costs.filter((e) => e.recurring).reduce((s, e) => s + e.amount, 0);
  const variable = costs.filter((e) => !e.recurring).reduce((s, e) => s + e.amount, 0);
  const completed = rows.filter((r) => r.elapsed).reduce((s, r) => s + r.completed, 0);
  const received = r2(model.months.filter((m) => m.kind !== "future").reduce((s, m) => s + m.f.received, 0));
  const total = r2(fixed + variable);
  const share = received > 0 ? r2((total / received) * 100) : null;
  return {
    rows, elapsedMonths: elapsed.size,
    fixedPerMonth: elapsed.size > 0 ? r2(fixed / elapsed.size) : 0,
    variablePerMeeting: completed > 0 ? r2(variable / completed) : null,
    costShare: share, costs: total, received,
    pressure: share === null ? null : share < 40 ? "low" : share < 60 ? "moderate" : share < 80 ? "high" : "critical",
  };
}
/** Cost of one meeting at each level of occupancy: regular monthly costs spread over the meetings, plus the variable cost. */
export function occupancyCurve(fixedPerMonth: number, variablePerMeeting: number, capacity: number): Array<{ occupancy: number; meetings: number; cost: number }> {
  if (capacity <= 0) return [];
  return Array.from({ length: 10 }, (_, i) => {
    const occupancy = (i + 1) * 10; const meetings = Math.max((capacity * occupancy) / 100, 1);
    return { occupancy, meetings: Math.round(meetings), cost: r2(fixedPerMonth / meetings + variablePerMeeting) };
  });
}

/* ── Bookings through the public link ────────────────────────────── */
export interface BookingRequestLite { id: string; status: string; client_id: string | null; appointment_id: string | null; created_at: string; origin?: string | null }
export interface BookingFigures { requests: number; waiting: number; cancelled: number; confirmedMeetings: number; confirmedClients: number; newClients: number; existingClients: number }
/**
 * Requests made in the period. A client is "new" when the client card did not exist before
 * that client's first request in the period; waiting and cancelled requests are counted apart.
 */
export function bookingFigures(requests: BookingRequestLite[], clientCreatedAt: Map<string, string>, origin?: "profile" | "direct"): BookingFigures {
  const rows = origin ? requests.filter((r) => r.origin === origin) : requests;
  const confirmed = rows.filter((r) => r.status === "confirmed" && r.client_id);
  const first = new Map<string, string>();
  for (const r of confirmed) { const at = first.get(r.client_id!); if (!at || r.created_at < at) first.set(r.client_id!, r.created_at); }
  let fresh = 0;
  for (const [id, at] of first) { const made = clientCreatedAt.get(id); if (made && made >= at) fresh++; }
  return {
    requests: rows.length,
    waiting: rows.filter((r) => r.status === "pending" || r.status === "needs_linking").length,
    cancelled: rows.filter((r) => r.status.startsWith("cancelled") || r.status === "declined").length,
    confirmedMeetings: confirmed.length, confirmedClients: first.size, newClients: fresh, existingClients: first.size - fresh,
  };
}
