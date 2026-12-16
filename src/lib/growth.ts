/**
 * ENG-01 "Celebrate your growth" — pure rules. Nothing here reads or writes data and nothing here
 * changes a money formula: the break-even view only re-reads figures src/lib/finUx.ts already
 * calculated, and achievements are derived from facts the caller verified.
 * Dates are practice wall-clock "YYYY-MM-DD" strings, months "YYYY-MM".
 */
import type { MonthFigures, Ymd } from "./finUx";

const round2 = (n: number) => Math.round(n * 100) / 100;

/* ── Break-even card ─────────────────────────────────────────────── */
export const MILESTONES = [25, 50, 75, 100, 150] as const;
export const PRAISE_STEPS = [25, 50, 75, 90, 100, 125, 150, 200] as const;
export type PraiseKey = "pr0" | "pr1" | `pr${(typeof PRAISE_STEPS)[number]}`;

export interface BreakEvenView {
  state: "missing" | "no_expenses" | "progress";
  /** Real percentage, may exceed 100; null when there is nothing to compare with. */
  pct: number | null;
  /** What the arc draws: the same percentage, never above 100. */
  arc: number;
  covered: boolean;
  /** Money received above the entered expenses, before tax; null until covered. */
  surplus: number | null;
  remaining: number | null; pending: number; remainingAfterPending: number | null;
  praise: PraiseKey | null;
  milestones: Array<{ at: number; reached: boolean }>;
}

export function breakEvenView(f: Pick<MonthFigures, "received" | "totalExpenses" | "coverage">): BreakEvenView {
  const c = f.coverage;
  if (c.state === "missing" || c.state === "no_expenses") {
    // No expenses entered: no percentage, no milestone, no praise — never a false achievement.
    return { state: c.state, pct: null, arc: 0, covered: false, surplus: null, remaining: null, pending: c.pending, remainingAfterPending: null, praise: null, milestones: MILESTONES.map((at) => ({ at, reached: false })) };
  }
  const pct = f.totalExpenses > 0 ? Math.max(0, Math.floor((f.received / f.totalExpenses) * 100)) : 0;
  const covered = c.state === "covered";
  let praise: PraiseKey = f.received > 0 ? "pr1" : "pr0";
  for (const s of PRAISE_STEPS) if (pct >= s) praise = `pr${s}`;
  return {
    state: "progress", pct, arc: Math.min(100, pct), covered,
    surplus: covered ? round2(f.received - f.totalExpenses) : null,
    remaining: c.remaining, pending: c.pending, remainingAfterPending: c.remainingAfterPending,
    praise, milestones: MILESTONES.map((at) => ({ at, reached: pct >= at })),
  };
}

/* ── Verified facts ──────────────────────────────────────────────── */
export interface MonthFact { month: string; received: number; covered: boolean; /** false for the month still running */ complete: boolean }
export interface GrowthFacts {
  today: Ymd;
  firstPaymentDate: Ymd | null;
  /** Creation day of every client card, ascending. */
  clientDates: Ymd[];
  /** Day of every completed meeting, ascending; a group meeting counts once. */
  meetingDates: Ymd[];
  firstGroupDate: Ymd | null;
  /** Consecutive months, ascending, ending with the current one. */
  months: MonthFact[];
  published: boolean; publishedOn: Ymd | null;
  /** null = visits are not measured (never treated as zero). */
  visitors: number | null; firstVisitDay: Ymd | null;
  profileNewClients: number | null; onlineBookers: number | null;
  /** Months in which the owner's own income goal was reached; null = no goal can be set. */
  goalMonths: string[] | null;
}

export type Family = "payment" | "clients" | "meetings" | "group" | "break_even" | "goal" | "record" | "streak" | "published" | "visitors" | "profile_client" | "bookers";
export type TitleKey = "aFirstPayment" | "aFirstClient" | "aClients" | "aFirstMeeting" | "aMeetings" | "aFirstGroup" | "aBreakEven" | "aGoal" | "aRecord" | "aStreak" | "aPublished" | "aFirstVisitor" | "aVisitors" | "aProfileClient" | "aBookers";
export interface Achievement {
  id: string; family: Family; title: TitleKey; arg?: number;
  /** "major" opens the dismissible celebration, "milestone" a short notice. */
  level: "major" | "milestone";
  earned: boolean; date: Ymd | null;
  /** Month the achievement belongs to; absent for lifetime ones. */
  period?: string;
  progress?: { now: number; target: number };
  /** false = the figure behind it is not available, so it can be neither earned nor missed. */
  measured: boolean;
}

export const CLIENT_TIERS = [1, 10, 50] as const;
export const MEETING_TIERS = [1, 100, 500] as const;
export const VISITOR_TIERS = [1, 10, 100, 500] as const;
export const RECORD_MIN_EARLIER_MONTHS = 3;

const lastDay = (month: string) => { const [y, m] = month.split("-").map(Number); return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };
export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

export function catalog(f: GrowthFacts): Achievement[] {
  const out: Achievement[] = [];
  const life = (id: string, family: Family, title: TitleKey, earned: boolean, date: Ymd | null, extra: Partial<Achievement> = {}) =>
    out.push({ id, family, title, level: "milestone", earned, date: earned ? date : null, measured: true, ...extra });
  const tiers = (family: Family, prefix: string, first: TitleKey, many: TitleKey, steps: readonly number[], dates: Ymd[]) => {
    for (const n of steps) life(n === 1 ? `first_${prefix}` : `${prefix}_${n}`, family, n === 1 ? first : many, dates.length >= n, dates[n - 1] ?? null, { arg: n === 1 ? undefined : n, progress: { now: Math.min(dates.length, n), target: n } });
  };

  life("first_payment", "payment", "aFirstPayment", !!f.firstPaymentDate, f.firstPaymentDate);
  tiers("clients", "clients", "aFirstClient", "aClients", CLIENT_TIERS, f.clientDates);
  tiers("meetings", "meetings", "aFirstMeeting", "aMeetings", MEETING_TIERS, f.meetingDates);
  life("first_group", "group", "aFirstGroup", !!f.firstGroupDate, f.firstGroupDate);

  // Month-based: one entry per month in which it is true today (a later correction removes it).
  let run = 0; let best = 0; let withIncome = 0;
  for (const m of f.months) {
    const day = m.complete ? lastDay(m.month) : f.today;
    if (m.covered) out.push({ id: `break_even:${m.month}`, family: "break_even", title: "aBreakEven", level: "major", earned: true, date: day, period: m.month, measured: true });
    if (m.complete) {
      run = m.covered ? run + 1 : 0;
      if (run === 3) out.push({ id: `streak3:${m.month}`, family: "streak", title: "aStreak", level: "milestone", earned: true, date: day, period: m.month, measured: true });
      // A record needs enough earlier months to compare with, and only finished months compare.
      if (withIncome >= RECORD_MIN_EARLIER_MONTHS && m.received > best) out.push({ id: `record:${m.month}`, family: "record", title: "aRecord", level: "major", earned: true, date: day, period: m.month, measured: true });
      if (m.received > 0) withIncome++;
      best = Math.max(best, m.received);
    }
  }
  if (f.goalMonths === null) out.push({ id: "goal", family: "goal", title: "aGoal", level: "major", earned: false, date: null, measured: false });
  else for (const m of f.goalMonths) out.push({ id: `goal:${m}`, family: "goal", title: "aGoal", level: "major", earned: true, date: lastDay(m) > f.today ? f.today : lastDay(m), period: m, measured: true });

  life("published", "published", "aPublished", f.published, f.publishedOn);
  const seen = f.visitors;
  for (const n of VISITOR_TIERS) {
    out.push({ id: n === 1 ? "first_visitor" : `visitors_${n}`, family: "visitors", title: n === 1 ? "aFirstVisitor" : "aVisitors", arg: n === 1 ? undefined : n, level: "milestone",
      earned: seen !== null && seen >= n, date: seen !== null && seen >= n && n === 1 ? f.firstVisitDay : null, measured: seen !== null, progress: seen === null ? undefined : { now: Math.min(seen, n), target: n } });
  }
  out.push({ id: "profile_client", family: "profile_client", title: "aProfileClient", level: "milestone", earned: (f.profileNewClients ?? 0) >= 1, date: null, measured: f.profileNewClients !== null });
  out.push({ id: "bookers_10", family: "bookers", title: "aBookers", level: "milestone", earned: (f.onlineBookers ?? 0) >= 10, date: null, measured: f.onlineBookers !== null, progress: f.onlineBookers === null ? undefined : { now: Math.min(f.onlineBookers, 10), target: 10 } });
  return out;
}

/* ── What is shown where ─────────────────────────────────────────── */
/** Earned, newest first; then the next open step of each family; then what cannot be measured. */
export function achievementLists(items: Achievement[], recorded: Record<string, Ymd> = {}) {
  const when = (a: Achievement) => a.date ?? recorded[a.id] ?? "";
  const earned = items.filter((a) => a.earned).sort((a, b) => when(b).localeCompare(when(a)));
  const open = new Map<Family, Achievement>();
  for (const a of items) if (!a.earned && a.measured && !a.period && !open.has(a.family)) open.set(a.family, a);
  const unmeasured = new Map<Family, Achievement>();
  for (const a of items) if (!a.measured && !unmeasured.has(a.family)) unmeasured.set(a.family, a);
  return { earned, next: [...open.values()], unmeasured: [...unmeasured.values()], when };
}

/* ── Remembering what was already celebrated ─────────────────────── */
export interface StoredGrowth {
  v: 1;
  /** Day the practice first met this feature; everything true on that day was recorded silently. */
  base?: Ymd;
  /** Owner switched celebrations and messages off. */
  off?: boolean;
  /** Achievement id → day it was recorded. Only ids and days: no names, amounts or client data. */
  got: Record<string, Ymd>;
}
export const emptyGrowth = (): StoredGrowth => ({ v: 1, got: {} });
export function readStoredGrowth(raw: unknown): StoredGrowth {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const got: Record<string, Ymd> = {};
  if (r.got && typeof r.got === "object") for (const [k, v] of Object.entries(r.got as object)) if (typeof v === "string") got[k] = v;
  return { v: 1, base: typeof r.base === "string" ? r.base : undefined, off: r.off === true ? true : undefined, got };
}

/** More new achievements than this in one evaluation = an import or a correction, not a moment to celebrate. */
export const BULK_LIMIT = 3;
const MAJOR_ORDER: Family[] = ["break_even", "goal", "record"];

export interface CelebrationPlan { next: StoredGrowth; changed: boolean; major: Achievement | null; notice: Achievement | null; reason: "baseline" | "none" | "off" | "bulk" | "celebrate" | "recorded" }

/**
 * Idempotent: every earned id is written to `got` once; an id already there is never celebrated
 * again, whichever device recorded it. A month-based achievement is celebrated only for the month
 * it can newly happen in (break-even and goal: the current month; record and streak: the month
 * that just ended) — anything older became true through a correction and is recorded quietly.
 */
export function planCelebrations(items: Achievement[], stored: StoredGrowth | null, today: Ymd): CelebrationPlan {
  const s = stored ?? emptyGrowth();
  const earned = items.filter((a) => a.earned);
  if (!s.base) {
    const got = { ...s.got }; for (const a of earned) got[a.id] ??= today;
    return { next: { ...s, base: today, got }, changed: true, major: null, notice: null, reason: "baseline" };
  }
  const fresh = earned.filter((a) => !(a.id in s.got));
  if (fresh.length === 0) return { next: s, changed: false, major: null, notice: null, reason: "none" };
  const got = { ...s.got }; for (const a of fresh) got[a.id] = today;
  const next = { ...s, got };
  if (s.off) return { next, changed: true, major: null, notice: null, reason: "off" };
  if (fresh.length > BULK_LIMIT) return { next, changed: true, major: null, notice: null, reason: "bulk" };
  const month = today.slice(0, 7); const prev = shiftMonth(month, -1);
  const timely = fresh.filter((a) => !a.period || ((a.family === "break_even" || a.family === "goal") ? a.period === month : a.period === prev));
  const major = MAJOR_ORDER.map((fam) => timely.find((a) => a.level === "major" && a.family === fam)).find(Boolean) ?? null;
  // Several steps of one family at once (first client and 10 clients): only the highest speaks.
  const notice = [...timely].reverse().find((a) => a.level === "milestone") ?? null;
  return { next, changed: true, major, notice, reason: major || notice ? "celebrate" : "recorded" };
}

/** One verified line for the dashboard greeting, or null to keep the usual subtitle. */
export function greetingAchievement(items: Achievement[], stored: StoredGrowth | null, today: Ymd): { kind: "covered" } | { kind: "recent"; item: Achievement } | null {
  if (!stored || stored.off) return null;
  const month = today.slice(0, 7);
  if (items.some((a) => a.earned && a.id === `break_even:${month}`)) return { kind: "covered" };
  const since = shiftDays(today, -14);
  const recent = items.filter((a) => a.earned && stored.got[a.id] && stored.got[a.id] >= since && stored.got[a.id] !== stored.base)
    .sort((a, b) => stored.got[b.id].localeCompare(stored.got[a.id]))[0];
  return recent ? { kind: "recent", item: recent } : null;
}
export function shiftDays(d: Ymd, by: number): Ymd { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + by); return x.toISOString().slice(0, 10); }
