/**
 * CHILD-07 (packages 3+4): child / parent / joint views and the parent-meeting rhythm.
 * Everything here is derived from the meetings and payments that already exist: no stored
 * counters, no second ledger. "Held" is the saved status "completed" only — a payment,
 * a prepayment, a booking, a cancellation or a no-show never counts. Money is separate from "held":
 * a meeting paid ahead is paid, and still not held.
 */
import { sortedActiveLinks, type GuardianLink } from "@/lib/childGuardians";
import { familyKind, participantsOf, type FamilyKind } from "@/lib/familyParticipants";

export type MeetingKind = FamilyKind; // "client" (child alone) | "guardians" (parents only) | "joint"
export type KindFilter = "all" | MeetingKind;

/** Group meetings stay what they are; only individual meetings can be parent or joint ones. */
export const meetingKind = (a: any): MeetingKind => (a?.group_session_id ? "client" : familyKind(participantsOf(a)));
export const byKind = <T,>(rows: T[], kind: KindFilter): T[] => (kind === "all" ? rows : rows.filter((a) => meetingKind(a) === kind));

export const isHeld = (a: any) => a?.status === "completed";
const ACTIVE = new Set(["scheduled", "confirmed", "reminder_sent"]);
export const isPlanned = (a: any, nowIso: string) => ACTIVE.has(a?.status) && String(a?.scheduled_at) >= nowIso;
const FULLY_PAID = new Set(["paid_now", "paid_in_advance", "paid_from_prepayment"]);

const CLOSED = new Set(["cancelled", "no-show"]);
/**
 * Where a meeting stands for money. "held" = completed; "ahead" = booked and not held yet;
 * "closed" = cancelled or missed. A payment never moves a meeting into "held".
 */
export type MoneyPhase = "held" | "ahead" | "closed";
export const moneyPhase = (a: any): MoneyPhase | null =>
  isHeld(a) ? "held" : ACTIVE.has(a?.status) ? "ahead" : CLOSED.has(a?.status) ? "closed" : null;

export type PayState = "free" | "paid" | "partial" | "unpaid";
/**
 * One meeting's money from its own recorded price and the payments already linked to it.
 * A held meeting also accepts the card's own coverage (saved "paid" status, prepaid balance).
 * A meeting not held yet is paid only by money actually linked to it: its saved status can be stale
 * once the prepaid balance was spent on another meeting, and unassigned family prepayment is nobody's yet.
 */
export function meetingMoney(a: any, allocated: number, covered = false): { price: number; paid: number; state: PayState } {
  const price = Math.max(0, Number(a?.price || 0));
  if (price <= 0) return { price: 0, paid: 0, state: "free" };
  const full = isHeld(a) && (covered || FULLY_PAID.has(String(a?.payment_status)));
  const paid = full ? price : Math.min(price, Math.max(0, Number(allocated || 0)));
  return { price, paid, state: paid + 0.001 >= price ? "paid" : paid > 0 ? "partial" : "unpaid" };
}

/**
 * Confirmed money per meeting: allocations, plus a legacy receipt saved straight on a meeting with no
 * allocation row. Each receipt is split by its allocations, so one receipt covering several meetings
 * is never counted twice; zero-amount prepayment withdrawal records carry no money of their own.
 */
export function receiptsByMeeting(allocations: any[], incomes: any[]): Record<string, number> {
  const out: Record<string, number> = {};
  const allocatedIncome = new Set<string>();
  for (const r of allocations ?? []) {
    if (r?.income_id) allocatedIncome.add(r.income_id);
    const amount = Number(r?.allocated_amount || 0);
    if (r?.income?.status !== "confirmed" || !r?.appointment_id || amount <= 0) continue;
    out[r.appointment_id] = (out[r.appointment_id] || 0) + amount;
  }
  for (const i of incomes ?? []) {
    const amount = Number(i?.amount || 0);
    if (!i?.appointment_id || amount <= 0 || (i.status ?? "confirmed") !== "confirmed") continue;
    if (i.source === "prepayment_withdrawal" || allocatedIncome.has(i.id)) continue;
    out[i.appointment_id] = (out[i.appointment_id] || 0) + amount;
  }
  return out;
}

export interface KindStats {
  /** Meetings actually held (status "completed"). Payments never change this. */
  held: number;
  /** Fully covered meetings, held or not; `paidAhead` of them are not held yet. */
  paid: number; paidAhead: number;
  /** Partly covered meetings; `partialAhead` of them are not held yet. */
  partial: number; partialAhead: number;
  /** Held meetings with no money at all. A booked unpaid meeting is not a debt and is not counted. */
  unpaid: number;
  free: number;
  /** Money linked to these meetings; `paidAheadAmount` of it is for meetings not held yet. */
  paidAmount: number; paidAheadAmount: number;
  /** Owed now: remainders of held meetings only. */
  outstanding: number;
  /** Still to come for partly prepaid meetings that are not held yet. Not a debt. */
  remainderAhead: number;
}
/**
 * Totals for one kind. Each meeting is in exactly one kind, so nothing is counted twice.
 * Cancelled and missed meetings add only money actually linked to them and never a debt here;
 * what they owe stays with the card's own balance.
 */
export function kindStats(rows: any[], kind: MeetingKind, paidByApt: Record<string, number>, coveredIds: Set<string> = new Set()): KindStats {
  const s: KindStats = { held: 0, paid: 0, paidAhead: 0, partial: 0, partialAhead: 0, unpaid: 0, free: 0, paidAmount: 0, paidAheadAmount: 0, outstanding: 0, remainderAhead: 0 };
  for (const a of rows) {
    const phase = moneyPhase(a);
    if (!phase || meetingKind(a) !== kind) continue;
    const m = meetingMoney(a, paidByApt[a.id] ?? 0, coveredIds.has(a.id));
    if (phase === "held") {
      s.held++; s[m.state]++; s.paidAmount += m.paid; s.outstanding += m.price - m.paid;
      continue;
    }
    if (m.paid <= 0) continue;
    s[m.state as "paid" | "partial"]++; s.paidAmount += m.paid;
    if (phase === "ahead") {
      s.paidAheadAmount += m.paid;
      if (m.state === "paid") s.paidAhead++; else { s.partialAhead++; s.remainderAhead += m.price - m.paid; }
    }
  }
  for (const k of ["paidAmount", "paidAheadAmount", "outstanding", "remainderAhead"] as const) s[k] = Math.round(s[k] * 100) / 100;
  return s;
}

export const validEvery = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 104;

export interface GuardianRhythm {
  linkId: string; every: number;
  /** Held child-only meetings since the last held meeting with this guardian (or the "count from" date). */
  progress: number;
  due: boolean;
  lastHeldAt: string | null;
  /** A meeting with this guardian already in the calendar. It is shown, but only a held one starts the count again. */
  nextPlannedAt: string | null;
}

/**
 * The reminder of one child–guardian link; null when it is off or the link is archived.
 * Set on the link, so a contact shared by siblings has its own number for each child.
 * `rows`: the child's meetings in any order. Derived every time, so a cancellation or a reopened meeting corrects itself.
 */
export function guardianRhythm(link: GuardianLink, rows: any[], nowIso: string): GuardianRhythm | null {
  const every = link.parent_meeting_every;
  if (link.archived_at || !link.guardian || link.guardian.archived_at || every == null || !validEvery(every)) return null;
  const mine = rows.filter((a) => a && !a.group_session_id && (a.client_id == null || a.client_id === link.client_id));
  let lastHeldAt: string | null = null, nextPlannedAt: string | null = null;
  for (const a of mine) {
    const kind = meetingKind(a);
    if (kind === "client" || (kind === "joint" && !link.parent_meeting_joint)) continue;
    if (!participantsOf(a).guardian_link_ids.includes(link.id)) continue;
    const at = String(a.scheduled_at);
    if (isHeld(a) && (!lastHeldAt || at > lastHeldAt)) lastHeldAt = at;
    if (isPlanned(a, nowIso) && (!nextPlannedAt || at < nextPlannedAt)) nextPlannedAt = at;
  }
  const since = link.parent_meeting_since || null;
  const progress = mine.filter((a) => meetingKind(a) === "client" && isHeld(a)
    && (!lastHeldAt || String(a.scheduled_at) > lastHeldAt) && (!since || String(a.scheduled_at).slice(0, 10) >= since)).length;
  return { linkId: link.id, every, progress, due: progress >= every, lastHeldAt, nextPlannedAt };
}

/** Every switched-on reminder of one child, primary contact first. */
export function childRhythms(clientId: string, links: GuardianLink[], rows: any[], nowIso: string): GuardianRhythm[] {
  return sortedActiveLinks(links.filter((l) => l.client_id === clientId)).map((l) => guardianRhythm(l, rows, nowIso)).filter((r): r is GuardianRhythm => !!r);
}

/** Guardians to pre-tick when scheduling a parent meeting: those due, else those with a reminder, else every active one. */
export function scheduleGuardians(clientId: string, links: GuardianLink[], rhythms: GuardianRhythm[]): string[] {
  const due = rhythms.filter((r) => r.due).map((r) => r.linkId);
  if (due.length) return due;
  if (rhythms.length) return rhythms.map((r) => r.linkId);
  return sortedActiveLinks(links.filter((l) => l.client_id === clientId && l.guardian && !l.guardian.archived_at)).map((l) => l.id);
}

export interface ParentMeetingDue {
  /** The child's client id. */
  id: string; name: string;
  /** Guardians whose meeting is due, primary contact first. */
  guardians: Array<{ linkId: string; name: string; progress: number; every: number; plannedAt: string | null }>;
}
/**
 * Every active child with at least one due parent-meeting reminder, one entry per child.
 * The single source for the Dashboard, the Calendar list and (through `childRhythms`) the Parents tab,
 * so the three can never disagree. Archived children, guardians and links give nothing.
 */
export function dueParentMeetings(links: GuardianLink[], clients: any[], appointments: any[], nowIso: string): ParentMeetingDue[] {
  const configured = (links ?? []).filter((l) => l.parent_meeting_every != null && !l.archived_at);
  if (configured.length === 0) return [];
  const children = new Map((clients ?? []).filter((c) => c.is_child && (c.status ?? "active") === "active").map((c) => [c.id, c]));
  const ids = [...new Set(configured.map((l) => l.client_id))].filter((id) => children.has(id));
  if (ids.length === 0) return [];
  const byClient = new Map<string, any[]>(ids.map((id) => [id, []]));
  for (const a of appointments ?? []) byClient.get(a.client_id)?.push(a);
  const byLink = new Map(links.map((l) => [l.id, l]));
  const out: ParentMeetingDue[] = [];
  for (const id of ids) {
    const due = childRhythms(id, links, byClient.get(id)!, nowIso).filter((r) => r.due);
    if (due.length === 0) continue;
    out.push({ id, name: children.get(id).name, guardians: due.map((r) => ({
      linkId: r.linkId, name: byLink.get(r.linkId)?.guardian?.full_name ?? "", progress: r.progress, every: r.every, plannedAt: r.nextPlannedAt,
    })) });
  }
  return out.sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/** Texts the Dashboard row of a due parent meeting needs (a slice of parentWorkText, passed in so this stays pure). */
export interface ParentReminderWords {
  rowNeeds: (name: string) => string; rowPlanned: (name: string) => string; rowAction: string; notPlanned: string; plannedOn: (date: string) => string;
}
/**
 * Wording of one child's parent-meeting reminder row. The title names the parent meeting, so the row never reads
 * as "this child needs an ordinary meeting". `action` is set only while a due contact has nothing booked; when
 * some contacts are booked and others are not, the unbooked ones are marked so the two stay apart.
 */
export function parentReminderRow(d: ParentMeetingDue, T: ParentReminderWords, day: (iso: string) => string) {
  const needsBooking = d.guardians.some((g) => !g.plannedAt);
  const mixed = needsBooking && d.guardians.some((g) => g.plannedAt);
  return {
    needsBooking,
    title: needsBooking ? T.rowNeeds(d.name) : T.rowPlanned(d.name),
    action: needsBooking ? T.rowAction : undefined,
    summary: d.guardians.map((g) => `${g.name} ${g.progress}/${g.every}${g.plannedAt ? ` — ${T.plannedOn(day(g.plannedAt))}` : mixed ? ` — ${T.notPlanned}` : ""}`).join("; "),
  };
}
