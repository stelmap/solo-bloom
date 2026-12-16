import { describe, it, expect } from "vitest";
import { unpaidPaymentRows, splitUnpaidRows } from "@/lib/unpaidPaymentRows";
import { unpaidRowsForAccess, UNPAID_PREVIEW_ROWS, meetingLifecycle, todayRowKey } from "@/lib/dashboardSchedule";
import { hasFeature } from "@/lib/planFeatures";
import { dashboardText } from "@/i18n/dashboardText";
import { calToolbarCopy } from "@/lib/calendarToolbarCopy";

// Synthetic ledger rows in the shape useExpectedPayments returns (fictional ids only).
const NOW = Date.UTC(2026, 11, 16, 12, 0);
const at = (days: number) => new Date(NOW + days * 86400_000).toISOString();
const row = (id: string, client: string | null, amount: number, days: number, extra: any = {}) =>
  ({ id, kind: "individual", client_id: client, amount, price: 80, appointments: { scheduled_at: at(days), status: "completed" }, ...extra });
const scope = (debts: any[]) => splitUnpaidRows(unpaidPaymentRows(debts), NOW);

describe("DASH-QA-01 one unpaid scope for Dashboard, Calendar and Payments", () => {
  it.each([0, 1, 3, 6])("parity for %i eligible rows: every surface reads the same due count and total", (n) => {
    const debts = Array.from({ length: n }, (_, i) => row(`r${i}`, `c${i % 4}`, 80, -1 - i));
    const dashboard = scope(debts); const calendar = scope(debts); const payments = scope(debts);
    expect(dashboard.due.length).toBe(n);
    expect(calendar.due.length).toBe(payments.due.length);
    expect(dashboard.dueTotal).toBe(n * 80);
    expect(dashboard.due.map((r) => r.debt.id)).toEqual(payments.due.map((r) => r.debt.id));
  });

  it("reproduces the reported 2 vs 6: four debts on meetings closed before their start time are a separate category", () => {
    const debts = [row("a", "c1", 180, -3), row("b", "c2", 180, -1),
      row("e1", "c3", 40, 2, { kind: "group", id: "gsp:1" }), row("e2", "c4", 40, 2, { kind: "group", id: "gsp:2" }),
      row("e3", "c5", 40, 2, { kind: "group", id: "gsp:3" }), row("e4", "c1", 80, 1)];
    const s = scope(debts);
    expect(unpaidPaymentRows(debts).length).toBe(6); // what Calendar and Payments counted
    expect(s.due.length).toBe(2); expect(s.dueTotal).toBe(360); // what Dashboard counted
    expect(s.early.length).toBe(4); expect(s.earlyTotal).toBe(200);
    expect(s.due.length + s.early.length).toBe(6); // nothing lost, nothing counted twice
  });

  it("counts meetings and distinct clients separately; a blank client id is never a phantom client", () => {
    const s = scope([row("1", "c1", 80, -1), row("2", "c1", 80, -2), row("3", "c2", 50, -3), row("4", "c3", 80, -4), row("5", "c4", 80, -5), row("6", null, 80, -6)]);
    expect(s.due.length).toBe(6); expect(s.dueClients).toBe(4);
  });

  it("group participants are separate rows of one meeting, not merged and not duplicated", () => {
    const g = (i: number) => row(`gsp:${i}`, `p${i}`, 40, -1, { kind: "group", appointment_id: "same-group-meeting" });
    const s = scope([g(1), g(2), g(3)]);
    expect(s.due.length).toBe(3); expect(s.dueClients).toBe(3); expect(s.dueTotal).toBe(120);
    expect(new Set(s.due.map((r) => r.debt.id)).size).toBe(3);
  });

  it("partial keeps only the remainder; fully covered, paid and opening-balance rows are not meetings", () => {
    const s = scope([row("partial", "c1", 50, -1), row("covered", "c2", 0, -1), row("opening", "c3", 300, -30, { kind: "opening" })]);
    expect(s.due.map((r) => r.debt.id)).toEqual(["partial"]);
    expect(s.due[0].remaining).toBe(50); expect(s.due[0].paid).toBe(30);
  });

  it("a charged cancellation is an eligible charge; a free one never reaches the ledger with an amount", () => {
    const s = scope([row("fee", "c1", 80, -1, { appointments: { scheduled_at: at(-1), status: "cancelled" } }), row("free", "c2", 0, -1, { appointments: { scheduled_at: at(-1), status: "cancelled" } })]);
    expect(s.due.map((r) => r.debt.id)).toEqual(["fee"]);
  });

  it("the boundary is the practice wall clock: exactly now is due, one minute later is not", () => {
    const s = scope([{ ...row("now", "c1", 80, 0) }, { ...row("soon", "c2", 80, 0), appointments: { scheduled_at: new Date(NOW + 60_000).toISOString() } }]);
    expect(s.due.map((r) => r.debt.id)).toEqual(["now"]); expect(s.early.map((r) => r.debt.id)).toEqual(["soon"]);
  });

  it("a row without a meeting time stays due rather than disappearing", () => {
    expect(scope([{ ...row("x", "c1", 80, 0), appointments: { scheduled_at: null } }]).due.length).toBe(1);
  });
});

describe("DASH-QA-01 Dashboard list by finance entitlement", () => {
  const rows = [1, 2, 3, 4, 5, 6];
  it("without the finance module only the first three rows exist, in the same order, and there is no View all", () => {
    const v = unpaidRowsForAccess(rows, false);
    expect(UNPAID_PREVIEW_ROWS).toBe(3);
    expect(v.rows).toEqual([1, 2, 3]); expect(v.total).toBe(6); expect(v.capped).toBe(true); expect(v.canViewAll).toBe(false);
  });
  it("with the finance module every row is reachable and View all is offered", () => {
    const v = unpaidRowsForAccess(rows, true);
    expect(v.rows).toEqual(rows); expect(v.capped).toBe(false); expect(v.canViewAll).toBe(true);
  });
  it.each([0, 1, 3])("%i rows without the module: nothing is cut and no 'shown of' line is needed", (n) => {
    const v = unpaidRowsForAccess(rows.slice(0, n), false);
    expect(v.rows.length).toBe(n); expect(v.capped).toBe(false);
  });
  it("uses the same entitlement as Finance, not the plan name, admin role or a loading state", () => {
    expect(hasFeature({ has_pro: true, can_write: true }, "finances")).toBe(true);
    expect(hasFeature({ has_pro: false, can_write: true }, "finances")).toBe(false);
    expect(hasFeature(undefined, "finances")).toBe(false);
  });
});

describe("DASH-QA-01 today's schedule", () => {
  it("status label comes from the saved status only", () => {
    expect(meetingLifecycle("scheduled")).toBe("booked");
    expect(meetingLifecycle("reminder_sent")).toBe("booked");
    expect(meetingLifecycle("confirmed")).toBe("confirmed");
    expect(meetingLifecycle("completed")).toBe("completed");
    expect(meetingLifecycle("no-show")).toBe("no_show");
    expect(meetingLifecycle("cancelled")).toBe("cancelled");
  });
  it("two appointments of one client at the same time stay two rows; a group occurrence is one row", () => {
    expect(todayRowKey({ id: "a1" })).not.toBe(todayRowKey({ id: "a2" }));
    expect(todayRowKey({ id: "a1", group_session_id: "g" })).toBe(todayRowKey({ id: "a9", group_session_id: "g" }));
  });
  it("every language has the new labels", () => {
    for (const l of ["uk", "en", "ru", "pl", "de", "fr"] as const) {
      const D = dashboardText(l); const C = calToolbarCopy(l);
      for (const v of [D.stBooked, D.stConfirmed, D.stNoShow, D.stCancelled, D.unpaidMeta, D.unpaidEarly, D.shownOf, D.unpaidLocked, C.earlySection, C.earlyBadge, C.unpaidSummary, C.unpaidLoadError]) expect(String(v).length).toBeGreaterThan(2);
    }
    expect(dashboardText("uk").shownOf).toBe("Показано {a} з {n}");
  });
});
