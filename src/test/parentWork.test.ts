import { describe, expect, it } from "vitest";
import { parentWorkText } from "@/i18n/parentWorkText";
import { parentReminderRow, byKind, childRhythms, dueParentMeetings, guardianRhythm, kindStats, meetingKind, meetingMoney, receiptsByMeeting, scheduleGuardians, validEvery } from "@/lib/parentWork";

const C = "child-1";
const link = (id: string, archived = false, client = C): any => ({ id, client_id: client, archived_at: archived ? "2026-01-01" : null, guardian: { full_name: id, archived_at: null } });
const LINKS = [link("mum"), link("dad"), link("gran", true), link("other", false, "child-2")];
let n = 0;
const apt = (day: string, status = "completed", who: { child?: boolean; g?: string[] } = {}, extra: any = {}) => ({
  id: `a${++n}`, client_id: C, scheduled_at: `${day}T10:00:00+00:00`, status, price: 100, payment_status: "waiting_for_payment",
  includes_child: who.child ?? true, guardian_link_ids: who.g ?? [], ...extra,
});
const child = (day: string, status = "completed", extra: any = {}) => apt(day, status, {}, extra);
const parent = (day: string, status = "completed", g = ["mum"]) => apt(day, status, { child: false, g });
const joint = (day: string, status = "completed", g = ["mum"]) => apt(day, status, { child: true, g });
const NOW = "2026-06-15T12:00:00.000Z";
const five = ["2026-05-01", "2026-05-08", "2026-05-15", "2026-05-22", "2026-05-29"].map((d) => child(d));

describe("child / parents / joint", () => {
  it("each meeting is exactly one kind, so nothing is counted twice", () => {
    const rows = [child("2026-05-01"), parent("2026-05-02"), joint("2026-05-03"), apt("2026-05-04", "completed", { g: ["mum"] }, { group_session_id: "g" })];
    expect(rows.map(meetingKind)).toEqual(["client", "guardians", "joint", "client"]);
    expect(byKind(rows, "all")).toHaveLength(4);
    expect(byKind(rows, "client").length + byKind(rows, "guardians").length + byKind(rows, "joint").length).toBe(4);
  });

  it("money comes from the recorded price and the payments linked to the meeting", () => {
    const held = (payment_status: string, price = 100) => ({ price, payment_status, status: "completed" });
    expect(meetingMoney(held("waiting_for_payment"), 0).state).toBe("unpaid");
    expect(meetingMoney(held("partially_paid"), 40)).toEqual({ price: 100, paid: 40, state: "partial" });
    expect(meetingMoney(held("waiting_for_payment"), 250)).toEqual({ price: 100, paid: 100, state: "paid" });
    expect(meetingMoney(held("paid_from_prepayment"), 0).state).toBe("paid");
    expect(meetingMoney(held("waiting_for_payment"), 0, true).state).toBe("paid");
    expect(meetingMoney(held("not_applicable", 0), 0).state).toBe("free");
  });

  it("a meeting not held yet is paid only by money linked to it, never by a label or unassigned prepayment", () => {
    const booked = (payment_status: string) => ({ price: 100, payment_status, status: "scheduled" });
    expect(meetingMoney(booked("paid_in_advance"), 100).state).toBe("paid");
    expect(meetingMoney(booked("paid_in_advance"), 0).state).toBe("unpaid"); // stale label, the money went elsewhere
    expect(meetingMoney(booked("unpaid"), 0, true).state).toBe("unpaid"); // family prepayment not assigned to it
    expect(meetingMoney(booked("partially_paid"), 30)).toEqual({ price: 100, paid: 30, state: "partial" });
  });

  it("P0: paid and prepaid parent meetings fill the totals; only held ones are held or owed", () => {
    const heldPaid = parent("2026-05-02"), heldPart = parent("2026-05-09"), heldUnpaid = parent("2026-05-16");
    const aheadPaid = parent("2026-07-01", "scheduled"), aheadPart = parent("2026-07-08", "confirmed"), aheadUnpaid = parent("2026-07-15", "scheduled");
    const cancelled = parent("2026-05-20", "cancelled"), noShow = parent("2026-05-21", "no-show");
    const free = apt("2026-05-23", "completed", { child: false, g: ["dad"] }, { price: 0 });
    const childPaidByParent = child("2026-05-30");
    const j = joint("2026-05-25"), jAhead = joint("2026-07-20", "scheduled");
    const rows = [heldPaid, heldPart, heldUnpaid, aheadPaid, aheadPart, aheadUnpaid, cancelled, noShow, free, j, jAhead, childPaidByParent, ...five];
    const alloc = { [heldPaid.id]: 100, [heldPart.id]: 30, [aheadPaid.id]: 100, [aheadPart.id]: 40, [j.id]: 100, [jAhead.id]: 100, [childPaidByParent.id]: 100 };
    expect(kindStats(rows, "guardians", alloc)).toEqual({
      held: 4, paid: 2, paidAhead: 1, partial: 2, partialAhead: 1, unpaid: 1, free: 1,
      paidAmount: 270, paidAheadAmount: 140, outstanding: 170, remainderAhead: 60,
    });
    expect(kindStats(rows, "joint", alloc)).toMatchObject({ held: 1, paid: 2, paidAhead: 1, paidAmount: 200, outstanding: 0 });
    // A child meeting stays child therapy whoever paid for it.
    expect(kindStats(rows, "client", alloc)).toMatchObject({ held: 6, paid: 1, paidAmount: 100 });
    // Nothing is counted twice: the three kinds add up to all linked money.
    const total = (["client", "guardians", "joint"] as const).reduce((s, k) => s + kindStats(rows, k, alloc).paidAmount, 0);
    expect(total).toBe(Object.values(alloc).reduce((s, v) => s + v, 0));
  });

  it("a future parent meeting alone: paid without being held, and no debt", () => {
    const aheadPaid = parent("2026-07-01", "scheduled"), aheadUnpaid = parent("2026-07-15", "scheduled");
    const s = kindStats([aheadPaid, aheadUnpaid], "guardians", { [aheadPaid.id]: 100 });
    expect(s).toMatchObject({ held: 0, paid: 1, paidAhead: 1, unpaid: 0, paidAmount: 100, outstanding: 0, remainderAhead: 0 });
  });

  it("cancelled or missed: linked money is shown, no new debt", () => {
    const fee = parent("2026-05-20", "cancelled"), missed = parent("2026-05-21", "no-show");
    expect(kindStats([fee, missed], "guardians", { [fee.id]: 100 })).toMatchObject({ held: 0, paid: 1, paidAhead: 0, paidAmount: 100, unpaid: 0, outstanding: 0 });
  });

  it("receipts: one receipt split over several meetings, legacy direct receipts, deletions", () => {
    const ok = { status: "confirmed" };
    const allocs = [
      { income_id: "r1", appointment_id: "a", allocated_amount: 60, income: ok },
      { income_id: "r1", appointment_id: "b", allocated_amount: 40, income: ok },
      { income_id: "r2", appointment_id: "b", allocated_amount: 10, income: { status: "pending" } },
    ];
    const incomes = [
      { id: "r1", amount: 100, status: "confirmed", appointment_id: "a" }, // already split above
      { id: "r3", amount: 50, status: "confirmed", appointment_id: "c", source: "appointment" }, // legacy direct receipt
      { id: "r4", amount: 0, status: "confirmed", appointment_id: "c", source: "prepayment_withdrawal" },
      { id: "r5", amount: 80, status: "confirmed", appointment_id: null }, // family prepayment, not assigned
      { id: "r6", amount: 70, status: "pending", appointment_id: "d" },
    ];
    expect(receiptsByMeeting(allocs, incomes)).toEqual({ a: 60, b: 40, c: 50 });
    expect(receiptsByMeeting([], [])).toEqual({}); // after a payment is deleted
  });
});

describe("parent-meeting reminder per guardian", () => {
  const cfg = (id: string, every: number | null, extra: any = {}) => ({ ...link(id), parent_meeting_every: every, parent_meeting_since: null, parent_meeting_joint: false, ...extra });
  const mum = (every: number | null = 5, extra: any = {}) => cfg("mum", every, extra);
  const st = (l: any, rows: any[]) => guardianRhythm(l, rows, NOW);

  it("is off unless a number is set, and for an archived contact", () => {
    expect(st(mum(null), five)).toBeNull();
    expect(st({ ...mum(5), archived_at: "2026-01-01" }, five)).toBeNull();
    expect(childRhythms(C, LINKS, five, NOW)).toEqual([]);
  });

  it("any positive N: every 2nd, 5th …", () => {
    expect(st(mum(5), five.slice(0, 3))).toMatchObject({ progress: 3, every: 5, due: false });
    expect(st(mum(5), five)).toMatchObject({ progress: 5, due: true, lastHeldAt: null });
    expect(st(mum(2), five.slice(0, 1)).due).toBe(false);
    expect(st(mum(2), five.slice(0, 2)).due).toBe(true);
    expect(st(mum(1), five.slice(0, 1)).due).toBe(true);
    expect(validEvery(0)).toBe(false); expect(validEvery(2.5)).toBe(false); expect(validEvery(104)).toBe(true);
  });

  it("only held meetings count: paid-in-advance, planned, cancelled and no-show ones do not", () => {
    const rows = [...five.slice(0, 4), child("2026-06-01", "scheduled", { payment_status: "paid_in_advance" }), child("2026-06-02", "cancelled"), child("2026-06-03", "no-show"), child("2026-06-04", "confirmed")];
    expect(st(mum(), rows)).toMatchObject({ progress: 4, due: false });
  });

  it("a planned, cancelled or missed parent meeting does not start the count again; the planned date is shown", () => {
    const rows = [...five, parent("2026-06-20", "scheduled"), parent("2026-06-05", "cancelled"), parent("2026-06-06", "no-show")];
    expect(st(mum(), rows)).toMatchObject({ progress: 5, due: true, lastHeldAt: null, nextPlannedAt: "2026-06-20T10:00:00+00:00" });
  });

  it("a held parent meeting starts the count again; cancelling it afterwards brings the count back", () => {
    const held = parent("2026-05-30");
    const rows = [...five, held, child("2026-06-05")];
    expect(st(mum(), rows)).toMatchObject({ progress: 1, due: false, lastHeldAt: held.scheduled_at });
    held.status = "cancelled";
    expect(st(mum(), rows)).toMatchObject({ progress: 6, due: true, lastHeldAt: null });
  });

  it("each guardian has an own count: a meeting with the mother resets only her, a meeting with both resets both", () => {
    const links = [mum(2), cfg("dad", 5)];
    const onlyMum = [...five, parent("2026-05-30", "completed", ["mum"])];
    expect(childRhythms(C, links, onlyMum, NOW).map((r) => [r.linkId, r.progress, r.due])).toEqual([["dad", 5, true], ["mum", 0, false]]);
    const both = [...five, parent("2026-05-30", "completed", ["mum", "dad"])];
    expect(childRhythms(C, links, both, NOW).every((r) => r.progress === 0 && !r.due)).toBe(true);
  });

  it("a contact shared by siblings is configured per child", () => {
    const sib = { ...cfg("mum-sib", 2), client_id: "child-2" };
    const rows = [...five, child("2026-05-01", "completed", { client_id: "child-2" })];
    expect(childRhythms(C, [mum(5), sib], rows, NOW).map((r) => r.linkId)).toEqual(["mum"]);
    expect(childRhythms("child-2", [mum(5), sib], rows, NOW)).toMatchObject([{ linkId: "mum-sib", every: 2, progress: 1, due: false }]);
  });

  it("a joint meeting counts only by opt-in and never as a child meeting", () => {
    const rows = [...five, joint("2026-05-30")];
    expect(st(mum(), rows)).toMatchObject({ progress: 5, due: true });
    expect(st(mum(5, { parent_meeting_joint: true }), rows)).toMatchObject({ progress: 0, due: false });
  });

  it("the count-from date is the baseline when there was no parent meeting yet", () => {
    expect(st(mum(5, { parent_meeting_since: "2026-05-15" }), five)).toMatchObject({ progress: 3, due: false });
  });

  it("group meetings and other clients' meetings are ignored", () => {
    const rows = [...five.slice(0, 4), child("2026-06-01", "completed", { group_session_id: "g" }), child("2026-06-02", "completed", { client_id: "child-2" })];
    expect(st(mum(), rows).progress).toBe(4);
  });

  it("scheduling pre-ticks the guardians who are due, else those with a reminder, else every active one", () => {
    const links = [mum(2), cfg("dad", 9)];
    expect(scheduleGuardians(C, links, childRhythms(C, links, five, NOW))).toEqual(["mum"]);
    expect(scheduleGuardians(C, links, childRhythms(C, links, [], NOW))).toEqual(["dad", "mum"]);
    expect(scheduleGuardians(C, LINKS, [])).toEqual(["dad", "mum"]);
  });
});

describe("due parent meetings: one shared list for Dashboard, Calendar and the Parents tab", () => {
  const cfg = (id: string, every: number | null, extra: any = {}) => ({ ...link(id), parent_meeting_every: every, parent_meeting_since: null, parent_meeting_joint: false, ...extra });
  const kids = [{ id: C, name: "Sofia", is_child: true, status: "active" }];
  const due = (links: any[], rows: any[], clients = kids) => dueParentMeetings(links, clients, rows, NOW);

  it("4 of 5 gives nothing; the fifth held child meeting shows one row", () => {
    expect(due([cfg("mum", 5)], five.slice(0, 4))).toEqual([]);
    expect(due([cfg("mum", 5)], five)).toEqual([{ id: C, name: "Sofia", guardians: [{ linkId: "mum", name: "mum", progress: 5, every: 5, plannedAt: null }] }]);
  });

  it("one row per child lists each due guardian with their own number", () => {
    const rows = due([cfg("mum", 5), cfg("dad", 2)], five.slice(0, 2));
    expect(rows).toHaveLength(1);
    expect(rows[0].guardians).toEqual([{ linkId: "dad", name: "dad", progress: 2, every: 2, plannedAt: null }]);
    expect(due([cfg("mum", 5), cfg("dad", 2)], five)[0].guardians.map((g) => `${g.linkId} ${g.progress}/${g.every}`).sort()).toEqual(["dad 5/2", "mum 5/5"]);
  });

  it("payment, booking, cancellation and no-show never add up", () => {
    const rows = [...five.slice(0, 4), child("2026-06-01", "scheduled", { payment_status: "paid_in_advance" }), child("2026-06-02", "cancelled"), child("2026-06-03", "no-show")];
    expect(due([cfg("mum", 5)], rows)).toEqual([]);
  });

  it("a booked parent meeting keeps the row and shows its date; a held one clears only its guardian", () => {
    const links = [cfg("mum", 5), cfg("dad", 5)];
    const booked = due(links, [...five, parent("2026-07-01", "scheduled", ["mum"])]);
    expect(Object.fromEntries(booked[0].guardians.map((g) => [g.linkId, g.plannedAt?.slice(0, 10) ?? null]))).toEqual({ mum: "2026-07-01", dad: null });
    const held = due(links, [...five, parent("2026-06-01", "completed", ["mum"])]);
    expect(held[0].guardians.map((g) => g.linkId)).toEqual(["dad"]);
    expect(due(links, [...five, parent("2026-06-01", "completed", ["mum", "dad"])])).toEqual([]);
  });

  it("joint counts only when ticked; the count-from date is respected", () => {
    const j = joint("2026-06-01", "completed", ["mum"]);
    expect(due([cfg("mum", 5)], [...five, j])).toHaveLength(1);
    expect(due([cfg("mum", 5, { parent_meeting_joint: true })], [...five, j])).toEqual([]);
    expect(due([cfg("mum", 5, { parent_meeting_since: "2026-05-10" })], five)).toEqual([]); // only 3 after the date
    expect(due([cfg("mum", 3, { parent_meeting_since: "2026-05-10" })], five)[0].guardians[0].progress).toBe(3);
  });

  it("archived child, archived link, adults and switched-off reminders give nothing", () => {
    expect(due([cfg("mum", 5)], five, [{ ...kids[0], status: "archived" }])).toEqual([]);
    expect(due([{ ...cfg("mum", 5), archived_at: "2026-01-01" }], five)).toEqual([]);
    expect(due([cfg("mum", 5)], five, [{ ...kids[0], is_child: false }])).toEqual([]);
    expect(due([cfg("mum", null)], five)).toEqual([]);
  });
});

describe("parent-meeting reminder row wording", () => {
  const day = (iso: string) => iso.slice(0, 10);
  const g = (name: string, plannedAt: string | null = null) => ({ linkId: name, name, progress: 4, every: 4, plannedAt });
  const row = (lang: string, guardians: any[]) => parentReminderRow({ id: "c", name: "Макс", guardians }, parentWorkText(lang), day);

  it("names the parent meeting and offers booking when a due contact has nothing booked", () => {
    const r = row("uk", [g("Олена")]);
    expect(r.title).toBe("Макс — потрібно запланувати зустріч з батьками");
    expect(r.action).toBe("Зустріч з батьками");
    expect(r.summary).toBe("Олена 4/4");
  });
  it("says the meeting is scheduled, without an action, when every due contact is booked", () => {
    const r = row("uk", [g("Олена", "2026-07-01T10:00:00Z")]);
    expect(r.title).toBe("Макс — зустріч з батьками запланована");
    expect(r.action).toBeUndefined();
    expect(r.summary).toBe("Олена 4/4 — Зустріч з батьками заплановано на 2026-07-01");
  });
  it("keeps booked and unbooked contacts apart when they are mixed", () => {
    const r = row("uk", [g("Олена", "2026-07-01T10:00:00Z"), g("Ігор")]);
    expect(r.title).toBe("Макс — потрібно запланувати зустріч з батьками");
    expect(r.summary).toBe("Олена 4/4 — Зустріч з батьками заплановано на 2026-07-01; Ігор 4/4 — ще не заплановано");
  });
  it("has the wording in every interface language, never the bare name", () => {
    for (const lang of ["uk", "en", "ru", "pl", "fr", "de"]) {
      const a = row(lang, [g("A")]), b = row(lang, [g("A", "2026-07-01T10:00:00Z")]);
      expect(a.title).toContain("Макс —"); expect(b.title).toContain("Макс —");
      expect(a.title).not.toBe(b.title); expect(a.action).toBeTruthy();
    }
    expect(row("en", [g("A")]).title).toBe("Макс — parent meeting to schedule");
  });
});
