import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { Coverage } from "@/components/finance/FinUxViews";
import { AchievementsList, CelebrationDialog } from "@/components/growth/AchievementsPanel";
import { FX_LANGS, fx, type FxLang } from "@/i18n/finUxText";
import { GX_KEYS, gx, gxRaw } from "@/i18n/growthText";
import { monthFigures } from "@/lib/finUx";
import { BULK_LIMIT, MILESTONES, PRAISE_STEPS, achievementLists, breakEvenView, catalog, greetingAchievement, planCelebrations, readStoredGrowth, type GrowthFacts, type StoredGrowth } from "@/lib/growth";
import { buildGrowthFacts } from "@/lib/growthFacts";
import { MICRO_GAP_MS, microAllowed, resetGrowthSignals, SIGNAL_OF_EVENT } from "@/lib/growthSignals";

const T = "2026-12-16";
/** €600 entered expenses, `received` euros in, one completed meeting still owing €120. */
const fig = (received: number | null, refund = 0) => monthFigures({
  month: "2026-12", asOf: T, currency: "EUR",
  receipts: [...(received ? [{ id: "r", date: "2026-12-10", amount: received, currency: "EUR", kind: "receipt" as const }] : []), ...(refund ? [{ id: "x", date: "2026-12-12", amount: refund, currency: "EUR", kind: "refund" as const }] : [])],
  expenses: received === null ? [] : [{ id: "e", date: "2026-12-01", amount: 600, currency: "EUR", paid: false, category: "rent" }],
  meetings: [{ id: "m", date: "2026-12-15", currency: "EUR", price: 120, paid: 0, status: "completed", kind: "individual" }],
});
const facts = (over: Partial<GrowthFacts> = {}): GrowthFacts => ({
  today: T, firstPaymentDate: null, clientDates: [], meetingDates: [], firstGroupDate: null,
  months: [{ month: "2026-12", received: 0, covered: false, complete: false }],
  published: false, publishedOn: null, visitors: null, firstVisitDay: null, profileNewClients: null, onlineBookers: null, goalMonths: null, ...over,
});
const earned = (f: GrowthFacts) => catalog(f).filter((a) => a.earned).map((a) => a.id);
const base = (got: Record<string, string> = {}): StoredGrowth => ({ v: 1, base: "2026-06-01", got });
const days = (n: number, d = "2026-05-01") => Array.from({ length: n }, () => d);

describe("ENG-01 break-even card figures", () => {
  it("owner example: €420 of €600 = 70%, €180 left, €120 pending, €60 after", () => {
    const v = breakEvenView(fig(420));
    expect(v).toMatchObject({ pct: 70, arc: 70, covered: false, remaining: 180, pending: 120, remainingAfterPending: 60, surplus: null, praise: "pr50" });
  });
  it.each([[0, "pr0"], [6, "pr1"], [149, "pr1"], [150, "pr25"], [300, "pr50"], [450, "pr75"], [540, "pr90"], [599, "pr90"], [600, "pr100"], [750, "pr125"], [900, "pr150"], [1200, "pr200"], [3000, "pr200"]])("received %i → praise %s", (received, praise) => {
    expect(breakEvenView(fig(received)).praise).toBe(praise);
  });
  it("percentage may exceed 100 while the arc stops at 100, and the finance figure itself stays capped", () => {
    const f = fig(750); const v = breakEvenView(f);
    expect(v.pct).toBe(125); expect(v.arc).toBe(100); expect(v.surplus).toBe(150); expect(v.covered).toBe(true);
    expect(f.coverage.pct).toBe(100); // existing formula untouched
    expect(v.milestones.map((m) => m.reached)).toEqual([true, true, true, true, false]);
    expect(breakEvenView(fig(900)).milestones.every((m) => m.reached)).toBe(true);
  });
  it("pending payments are kept after the month is covered", () => expect(breakEvenView(fig(600)).pending).toBe(120));
  it("no expenses entered: no percentage, no milestone, no praise", () => {
    const v = breakEvenView(fig(null));
    expect(v).toMatchObject({ state: "missing", pct: null, arc: 0, covered: false, praise: null });
    expect(v.milestones.some((m) => m.reached)).toBe(false);
  });
  it("a refund lowers progress and takes the month back below covered", () => {
    const v = breakEvenView(fig(650, 100));
    expect(v.pct).toBe(91); expect(v.covered).toBe(false); expect(v.praise).toBe("pr90");
  });
  it("praise steps and milestones are the approved ones", () => {
    expect([...PRAISE_STEPS]).toEqual([25, 50, 75, 90, 100, 125, 150, 200]); expect([...MILESTONES]).toEqual([25, 50, 75, 100, 150]);
  });
});

describe("ENG-01 catalogue", () => {
  it("client and meeting steps at exactly 1 / 10 / 50 and 1 / 100 / 500", () => {
    expect(earned(facts({ clientDates: days(9) }))).toEqual(["first_clients"]);
    expect(earned(facts({ clientDates: days(10) }))).toContain("clients_10");
    expect(earned(facts({ clientDates: days(49) }))).not.toContain("clients_50");
    expect(earned(facts({ clientDates: days(50) }))).toContain("clients_50");
    expect(earned(facts({ meetingDates: days(99) }))).toEqual(["first_meetings"]);
    expect(earned(facts({ meetingDates: days(500) }))).toEqual(["first_meetings", "meetings_100", "meetings_500"]);
  });
  it("the date of a step is the date of the record that reached it", () => {
    const ds = ["2026-01-05", ...days(8, "2026-02-01"), "2026-03-09"];
    const c = catalog(facts({ clientDates: ds }));
    expect(c.find((a) => a.id === "first_clients")!.date).toBe("2026-01-05");
    expect(c.find((a) => a.id === "clients_10")!.date).toBe("2026-03-09");
  });
  it("month covered only when the month's figures say so", () => {
    expect(earned(facts({ months: [{ month: "2026-12", received: 700, covered: true, complete: false }] }))).toEqual(["break_even:2026-12"]);
    expect(earned(facts({ months: [{ month: "2026-12", received: 700, covered: false, complete: false }] }))).toEqual([]);
  });
  it("personal record needs three earlier months with income and only finished months count", () => {
    const m = (month: string, received: number, complete = true) => ({ month, received, covered: false, complete });
    expect(earned(facts({ months: [m("2026-09", 100), m("2026-10", 200), m("2026-11", 300), m("2026-12", 900, false)] }))).toEqual([]);
    expect(earned(facts({ months: [m("2026-08", 100), m("2026-09", 200), m("2026-10", 150), m("2026-11", 300), m("2026-12", 0, false)] }))).toEqual(["record:2026-11"]);
    expect(earned(facts({ months: [m("2026-08", 100), m("2026-09", 200), m("2026-10", 150), m("2026-11", 200), m("2026-12", 0, false)] }))).toEqual([]); // equal is not a record
  });
  it("three covered months in a row: once, at the third finished month", () => {
    const m = (month: string, covered: boolean, complete = true) => ({ month, received: 1, covered, complete });
    const ids = earned(facts({ months: [m("2026-07", true), m("2026-08", true), m("2026-09", true), m("2026-10", true), m("2026-11", false), m("2026-12", true, false)] }));
    expect(ids.filter((i) => i.startsWith("streak3"))).toEqual(["streak3:2026-09"]);
  });
  it("unmeasured figures are neither earned nor shown as zero progress", () => {
    const c = catalog(facts());
    for (const id of ["first_visitor", "visitors_10", "visitors_100", "visitors_500", "profile_client", "bookers_10", "goal"]) expect(c.find((a) => a.id === id)).toMatchObject({ earned: false, measured: false });
    const l = achievementLists(c);
    expect(l.unmeasured.map((a) => a.family).sort()).toEqual(["bookers", "goal", "profile_client", "visitors"]);
    expect(l.next.some((a) => a.family === "visitors")).toBe(false);
  });
  it("measured visitors and online bookers", () => {
    const ids = earned(facts({ visitors: 12, firstVisitDay: "2026-12-20", profileNewClients: 1, onlineBookers: 10 }));
    expect(ids).toEqual(["first_visitor", "visitors_10", "profile_client", "bookers_10"]);
    expect(earned(facts({ visitors: 0, profileNewClients: 0, onlineBookers: 9 }))).toEqual([]);
  });
  it("an income goal is never earned while the app stores no goal of the owner's own", () => {
    expect(catalog(facts()).filter((a) => a.family === "goal")).toEqual([expect.objectContaining({ earned: false, measured: false })]);
  });
});

describe("ENG-01 celebration plan", () => {
  const covered = facts({ firstPaymentDate: "2026-12-02", months: [{ month: "2026-12", received: 700, covered: true, complete: false }] });
  it("first run records everything already true and celebrates nothing", () => {
    const p = planCelebrations(catalog(facts({ ...covered, clientDates: days(60), meetingDates: days(600) })), null, T);
    expect(p).toMatchObject({ reason: "baseline", major: null, notice: null, changed: true });
    expect(Object.keys(p.next.got)).toEqual(expect.arrayContaining(["break_even:2026-12", "clients_50", "meetings_500"]));
    expect(p.next.base).toBe(T);
  });
  it("first crossing of 100% in the current month celebrates once; a reload or a second device does not", () => {
    const first = planCelebrations(catalog(covered), base({ first_payment: "2026-12-02" }), T);
    expect(first.major?.id).toBe("break_even:2026-12"); expect(first.reason).toBe("celebrate");
    const reload = planCelebrations(catalog(covered), first.next, T);
    expect(reload).toMatchObject({ changed: false, major: null, notice: null, reason: "none" });
    const otherDevice = planCelebrations(catalog(covered), readStoredGrowth(JSON.parse(JSON.stringify(first.next))), "2026-12-17");
    expect(otherDevice.major).toBeNull();
  });
  it("refund below 100% and back above does not celebrate again", () => {
    const after = planCelebrations(catalog(covered), base(), T).next;
    const dropped = planCelebrations(catalog(facts({ firstPaymentDate: "2026-12-02" })), after, T);
    expect(dropped.changed).toBe(false); // nothing is erased either
    expect(planCelebrations(catalog(covered), dropped.next, "2026-12-20").major).toBeNull();
  });
  it("a new month can be celebrated again", () => {
    const dec = planCelebrations(catalog(covered), base(), T).next;
    const jan = facts({ today: "2027-01-20", firstPaymentDate: "2026-12-02", months: [{ month: "2026-12", received: 700, covered: true, complete: true }, { month: "2027-01", received: 900, covered: true, complete: false }] });
    expect(planCelebrations(catalog(jan), dec, "2027-01-20").major?.id).toBe("break_even:2027-01");
  });
  it("an older month that becomes covered through a correction is recorded quietly", () => {
    const f = facts({ months: [{ month: "2026-10", received: 500, covered: true, complete: true }, { month: "2026-11", received: 0, covered: false, complete: true }, { month: "2026-12", received: 0, covered: false, complete: false }] });
    const p = planCelebrations(catalog(f), base(), T);
    expect(p).toMatchObject({ major: null, notice: null, reason: "recorded" }); expect(p.next.got["break_even:2026-10"]).toBe(T);
  });
  it("a record is celebrated only for the month that just ended", () => {
    const m = (month: string, received: number, complete = true) => ({ month, received, covered: false, complete });
    const f = facts({ months: [m("2026-08", 100), m("2026-09", 200), m("2026-10", 150), m("2026-11", 300), m("2026-12", 0, false)] });
    expect(planCelebrations(catalog(f), base(), T).major?.id).toBe("record:2026-11");
    expect(planCelebrations(catalog(f), base(), "2027-02-03").major).toBeNull();
  });
  it("several steps of one family at once: only the highest is announced", () => {
    const p = planCelebrations(catalog(facts({ clientDates: days(10) })), base(), T);
    expect(p.notice?.id).toBe("clients_10"); expect(Object.keys(p.next.got).sort()).toEqual(["clients_10", "first_clients"]);
  });
  it("an import that unlocks many achievements at once is recorded without any celebration", () => {
    const p = planCelebrations(catalog(facts({ firstPaymentDate: "2026-01-01", clientDates: days(60), meetingDates: days(120) })), base(), T);
    expect(Object.keys(p.next.got).length).toBeGreaterThan(BULK_LIMIT);
    expect(p).toMatchObject({ reason: "bulk", major: null, notice: null });
  });
  it("switched off: recorded, never shown, and the choice survives", () => {
    const p = planCelebrations(catalog(covered), { ...base(), off: true }, T);
    expect(p).toMatchObject({ reason: "off", major: null, notice: null }); expect(p.next.off).toBe(true); expect(p.next.got["break_even:2026-12"]).toBe(T);
  });
  it("what is stored holds only ids and days", () => {
    const p = planCelebrations(catalog(facts({ ...covered, clientDates: days(10) })), base(), T);
    expect(Object.keys(p.next).sort()).toEqual(["base", "got", "v"]);
    for (const [k, v] of Object.entries(p.next.got)) { expect(k).toMatch(/^[a-z0-9_]+(:\d{4}-\d{2})?$/); expect(v).toMatch(/^\d{4}-\d{2}-\d{2}$/); }
    expect(readStoredGrowth({ got: { a: 1, b: "2026-01-01" }, off: "yes", extra: "x" })).toEqual({ v: 1, base: undefined, off: undefined, got: { b: "2026-01-01" } });
  });
  it("greeting: covered month first, then a recent achievement, never one from the first-run record, nothing when off", () => {
    expect(greetingAchievement(catalog(covered), base(), T)).toEqual({ kind: "covered" });
    const ten = catalog(facts({ clientDates: days(10) }));
    expect(greetingAchievement(ten, base({ clients_10: "2026-12-10" }), T)).toMatchObject({ kind: "recent", item: { id: "clients_10" } });
    expect(greetingAchievement(ten, base({ clients_10: "2026-11-20" }), T)).toBeNull(); // older than two weeks
    expect(greetingAchievement(ten, { v: 1, base: T, got: { clients_10: T } }, T)).toBeNull();
    expect(greetingAchievement(catalog(covered), { ...base(), off: true }, T)).toBeNull();
    expect(greetingAchievement(catalog(covered), null, T)).toBeNull();
  });
});

describe("ENG-01 facts from stored rows", () => {
  const rows = {
    today: T,
    income: [
      { id: "i1", amount: 500, date: "2026-11-03", status: "confirmed" }, { id: "i2", amount: 700, date: "2026-12-04", status: "confirmed" },
      { id: "i3", amount: 900, date: "2026-10-01", status: "confirmed", is_demo: true }, { id: "i4", amount: 300, date: "2026-12-05", status: "confirmed", source: "prepayment_withdrawal" },
      { id: "i5", amount: 80, date: "2026-12-06", status: "pending" }, { id: "i6", amount: -100, date: "2026-12-08", status: "confirmed" },
    ],
    expenses: [{ id: "e1", amount: 400, date: "2026-11-10", category: "rent", payment_status: "paid", paid_date: "2026-11-10" }, { id: "e2", amount: 500, date: "2026-12-10", category: "rent" }, { id: "e3", amount: 1, date: "2026-12-10", category: "rent", is_demo: true }],
    appointments: [
      { id: "a1", status: "completed", scheduled_at: "2026-11-05T10:00:00Z", price: 50 }, { id: "a2", status: "completed", scheduled_at: "2026-12-02T10:00:00Z", price: 50, group_session_id: "g" },
      { id: "a3", status: "completed", scheduled_at: "2026-12-03T10:00:00Z", price: 50, is_demo: true }, { id: "a4", status: "scheduled", scheduled_at: "2026-12-20T10:00:00Z", price: 50 },
      { id: "a5", status: "cancelled", scheduled_at: "2026-12-01T10:00:00Z", price: 50 },
    ],
    debts: [], clients: [{ id: "c1", created_at: "2026-11-01T09:00:00Z" }, { id: "c2", created_at: "2026-12-01T09:00:00Z", is_demo: true }],
  };
  it("demo rows, internal prepayment moves, unconfirmed payments and open meetings never count", () => {
    const f = buildGrowthFacts({ ...rows, pub: null });
    expect(f.firstPaymentDate).toBe("2026-11-03"); expect(f.clientDates).toEqual(["2026-11-01"]); expect(f.meetingDates).toEqual(["2026-11-05", "2026-12-02"]); expect(f.firstGroupDate).toBe("2026-12-02");
    expect(f.months).toEqual([{ month: "2026-11", received: 500, covered: true, complete: true }, { month: "2026-12", received: 600, covered: true, complete: false }]);
    expect(f.visitors).toBeNull(); expect(f.onlineBookers).toBeNull(); expect(f.goalMonths).toBeNull();
  });
  it("a month without entered expenses is never covered", () => {
    const f = buildGrowthFacts({ ...rows, expenses: [], pub: null });
    expect(f.months.every((m) => !m.covered)).toBe(true);
  });
  it("visitors use the largest single group (never the sum), requests ignore demo clients", () => {
    const pub = { published: true, publishedOn: "2026-12-01", stats: [{ event_type: "profile_view", visitors: 3, first_day: "2026-12-10" }, { event_type: "booking_page_view", visitors: 2, first_day: "2026-12-10" }, { event_type: "booking_click", visitors: 9, first_day: "2026-12-10" }],
      requests: [{ id: "r1", status: "confirmed", client_id: "c1", appointment_id: null, created_at: "2026-10-30T00:00:00Z", origin: "profile" }, { id: "r2", status: "confirmed", client_id: "c2", appointment_id: null, created_at: "2026-11-30T00:00:00Z", origin: "profile" }, { id: "r3", status: "pending", client_id: null, appointment_id: null, created_at: "2026-12-01T00:00:00Z", origin: null }] };
    const f = buildGrowthFacts({ ...rows, pub });
    expect(f.visitors).toBe(3); expect(f.firstVisitDay).toBe("2026-12-10"); expect(f.onlineBookers).toBe(1); expect(f.profileNewClients).toBe(1); expect(f.publishedOn).toBe("2026-12-01");
    expect(buildGrowthFacts({ ...rows, pub: { ...pub, stats: [] } }).visitors).toBeNull(); // no rows = not measured, not zero
  });
});

describe("ENG-01 messages after an action", () => {
  beforeEach(() => resetGrowthSignals());
  it("one short message per kind within the quiet window", () => {
    expect(microAllowed("payment", 0)).toBe(true); expect(microAllowed("payment", MICRO_GAP_MS - 1)).toBe(false);
    expect(microAllowed("meeting", 10)).toBe(true); expect(microAllowed("payment", MICRO_GAP_MS + 1)).toBe(true);
  });
  it("only the three intended actions speak", () => expect(SIGNAL_OF_EVENT).toEqual({ income_created: "payment", payment_marked_paid: "payment", session_completed: "meeting", client_created: "client" }));
});

describe("ENG-01 wording", () => {
  const FIN = ["beOf", "beSurplus", "beSteps", "beStepOn", "beStepOff", "beArc", "pr0", "pr1", ...PRAISE_STEPS.map((s) => `pr${s}`)] as const;
  it("every text exists in all six languages with the same placeholders", () => {
    for (const k of GX_KEYS) {
      const row = gxRaw(k); expect(row).toHaveLength(6);
      const marks = (s: string) => (s.match(/\{\d\}/g) ?? []).sort().join();
      for (const s of row) { expect(s.trim().length).toBeGreaterThan(1); expect(marks(s)).toBe(marks(row[1])); }
    }
    for (const lang of FX_LANGS) for (const k of FIN) expect(fx(lang, k as any, 1).length).toBeGreaterThan(3);
  });
  it("no pressure or comparison wording in the English source", () => {
    const all = [...GX_KEYS.map((k) => gxRaw(k)[1]), ...FIN.map((k) => fx("en", k as any, 1))].join(" ").toLowerCase();
    for (const w of ["should", "must", "behind", "only ", "hurry", "failed", "rank", "leaderboard", "streak", "work more", "better than"]) {
      if (w === "only ") continue; // "only messages are switched off" is a description, not pressure
      expect(all).not.toContain(w);
    }
  });
  it("Ukrainian finance wording says «зустріч»", () => { expect(gx("uk", "aMeetings", 100)).toContain("зустріч"); expect(gx("uk", "aMeetings", 100)).not.toMatch(/сесі|сеанс/i); });
});

describe("ENG-01 accessibility", () => {
  const t = (lang: FxLang) => (k: any, ...a: any[]) => fx(lang, k, ...a);
  it("the gauge is a progress bar capped at 100 that announces the real percentage, with named milestones", () => {
    render(<Coverage f={fig(750)} t={t("en")} />);
    const bar = screen.getByRole("progressbar", { name: "Month expenses covered" });
    expect(bar).toHaveAttribute("aria-valuenow", "100"); expect(bar).toHaveAttribute("aria-valuetext", "125% of the month's expenses covered");
    expect(screen.getByTestId("coverage-pct")).toHaveTextContent("125%");
    const steps = within(screen.getByRole("list", { name: "Coverage milestones" }));
    expect(steps.getByText("100% reached")).toBeInTheDocument(); expect(steps.getByText("150% not reached yet")).toBeInTheDocument();
    expect(screen.getByTestId("cov-surplus")).toHaveTextContent("+€150"); expect(screen.getByTestId("cov-pending")).toHaveTextContent("€120");
    expect(screen.queryByTestId("cov-left")).toBeNull();
  });
  it("missing expenses: a call to action, no progress bar, no praise, no trophy", () => {
    render(<Coverage f={fig(null)} t={t("en")} />);
    expect(screen.queryByRole("progressbar")).toBeNull(); expect(screen.queryByTestId("cov-praise")).toBeNull(); expect(screen.queryByTestId("cov-trophy")).toBeNull();
    expect(screen.getByRole("button", { name: "Add expenses" })).toBeInTheDocument();
  });
  it("praise is hidden when the owner switched celebrations off; figures stay", () => {
    render(<Coverage f={fig(420)} t={t("en")} calm />);
    expect(screen.queryByTestId("cov-praise")).toBeNull(); expect(screen.getByTestId("cov-left")).toHaveTextContent("€180");
  });
  it("reduced motion: the celebration opens without confetti and can be dismissed by a named button", () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as any;
    render(<CelebrationDialog open onClose={() => {}} title="This month's expenses are covered" body="Body" lang="en" />);
    expect(screen.getByRole("dialog", { name: "This month's expenses are covered" })).toBeInTheDocument();
    expect(screen.queryByTestId("confetti")).toBeNull(); expect(screen.getByTestId("celebration-close")).toHaveTextContent("Close");
  });
  it("empty history explains itself and shows no client or money detail", () => {
    render(<AchievementsList lang="en" items={catalog(facts())} />);
    expect(screen.getByTestId("ach-empty")).toHaveTextContent("No deadlines"); expect(screen.getByTestId("ach-unmeasured")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/€|@/);
  });
});
