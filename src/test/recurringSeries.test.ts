import { describe, it, expect } from "vitest";
import { convertAppointmentToSeries, dayBefore, generateRecurringAppointments, markSeriesFilled, repeatDayOf, ruleAfterSeriesEdit, seriesHorizon } from "@/lib/recurringSeries";

/** Tiny in-memory stand-in for the database client: just what the conversion uses. */
function fakeDb(seed: { appointments: any[]; recurring_rules?: any[] }, fail: Record<string, any> = {}) {
  const tables: Record<string, any[]> = { appointments: seed.appointments.map(r => ({ ...r })), recurring_rules: (seed.recurring_rules ?? []).map(r => ({ ...r })) };
  let nextId = 1;
  const calls: string[] = [];
  const from = (table: string) => {
    const state: any = { op: "select", filters: [] as ((r: any) => boolean)[], payload: null, returning: false, mode: "many" };
    const run = () => {
      const key = `${table}.${state.op}`;
      calls.push(key);
      const failure = typeof fail[key] === "function" ? fail[key](state) : fail[key];
      if (failure) return { data: null, error: failure };
      const match = (r: any) => state.filters.every((f: any) => f(r));
      let rows: any[] = [];
      if (state.op === "select") rows = tables[table].filter(match);
      if (state.op === "insert") {
        rows = (Array.isArray(state.payload) ? state.payload : [state.payload]).map((r: any) => ({ id: `${table}-${nextId++}`, recurring_rule_id: null, ...r }));
        tables[table].push(...rows);
      }
      if (state.op === "update") { rows = tables[table].filter(match); rows.forEach(r => Object.assign(r, state.payload)); }
      if (state.op === "delete") { rows = tables[table].filter(match); tables[table] = tables[table].filter(r => !rows.includes(r)); }
      const data = state.mode === "many" ? rows : (rows[0] ?? null);
      return { data: state.op === "select" || state.returning ? data : null, error: null };
    };
    const q: any = {
      select: () => { if (state.op !== "select") state.returning = true; return q; },
      insert: (p: any) => { state.op = "insert"; state.payload = p; return q; },
      update: (p: any) => { state.op = "update"; state.payload = p; return q; },
      delete: () => { state.op = "delete"; return q; },
      eq: (c: string, v: any) => { state.filters.push((r: any) => r[c] === v); return q; },
      neq: (c: string, v: any) => { state.filters.push((r: any) => r[c] !== v); return q; },
      is: (c: string, v: any) => { state.filters.push((r: any) => (r[c] ?? null) === v); return q; },
      single: () => { state.mode = "one"; return Promise.resolve(run()); },
      maybeSingle: () => { state.mode = "one"; return Promise.resolve(run()); },
      then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  return { from, tables: () => tables, calls };
}

// Thursday 17 Dec 2026, 18:00 practice wall clock (stored with a UTC label).
const original = () => ({
  id: "apt-1", user_id: "owner", client_id: "c1", service_id: "s1",
  scheduled_at: "2026-12-17T18:00:00+00:00", duration_minutes: 50, price: 180,
  notes: "private note", status: "scheduled", payment_status: "paid_in_advance",
  recurring_rule_id: null, group_session_id: null,
});
const weekly = (over: any = {}) => ({
  client_id: "c1", service_id: "s1", time: "18:00", duration_minutes: 50, price: 180,
  recurrence_type: "weekly", interval_weeks: 1, days_of_week: [4], start_date: "2026-12-17", ...over,
});
const TODAY = new Date(2026, 11, 22);
const convert = (db: any, rule = weekly()) => convertAppointmentToSeries(db, { appointmentId: "apt-1", userId: "owner", rule, today: TODAY });

describe("turning a one-off meeting into a repeating one", () => {
  it("keeps the original as the first meeting and adds only the following weeks", async () => {
    const db = fakeDb({ appointments: [original()] });
    const result = await convert(db, weekly({ end_date: "2027-01-14" }));
    const { appointments, recurring_rules } = db.tables();
    expect(recurring_rules).toHaveLength(1);
    expect(result).toMatchObject({ count: 5, alreadySeries: false, ruleId: recurring_rules[0].id });
    expect(appointments.map(a => a.scheduled_at.slice(0, 16)).sort()).toEqual([
      "2026-12-17T18:00", "2026-12-24T18:00", "2026-12-31T18:00", "2027-01-07T18:00", "2027-01-14T18:00",
    ]);
    expect(appointments.every(a => a.recurring_rule_id === result.ruleId)).toBe(true);
    // The original row is the same row: id, notes and payment state untouched.
    expect(appointments.filter(a => a.scheduled_at.startsWith("2026-12-17"))).toEqual([
      { ...original(), recurring_rule_id: result.ruleId },
    ]);
  });

  it("new meetings carry no notes, payment state or price-override reason", async () => {
    const db = fakeDb({ appointments: [{ ...original(), price_override_reason: "discount" }] });
    await convert(db);
    const added = db.tables().appointments.filter(a => a.id !== "apt-1");
    expect(added.length).toBeGreaterThan(0);
    for (const row of added) {
      expect(row.notes).toBeNull();
      expect(row).not.toHaveProperty("payment_status");
      expect(row).not.toHaveProperty("price_override_reason");
      expect(row).toMatchObject({ client_id: "c1", service_id: "s1", duration_minutes: 50, price: 180, user_id: "owner" });
    }
    expect(db.tables().recurring_rules[0].notes ?? null).toBeNull();
  });

  it("keeps the same wall-clock hour across the daylight-saving change", async () => {
    const db = fakeDb({ appointments: [{ ...original(), scheduled_at: "2027-03-18T18:00:00+00:00" }] });
    await convert(db, weekly({ start_date: "2027-03-18", end_date: "2027-04-08" }));
    expect(db.tables().appointments.map(a => a.scheduled_at.slice(0, 16)).sort()).toEqual([
      "2027-03-18T18:00", "2027-03-25T18:00", "2027-04-01T18:00", "2027-04-08T18:00",
    ]);
  });

  it("without an end date continues through next year, like a series made in Create", async () => {
    const db = fakeDb({ appointments: [original()] });
    const result = await convert(db);
    expect(result.count).toBe(55); // 17 Dec 2026 … 30 Dec 2027
    const sameAsCreate = generateRecurringAppointments({ ...weekly(), id: "x" }, "owner", TODAY).map(a => a.scheduled_at);
    expect(sameAsCreate).toHaveLength(55);
  });

  it("saving again does not build a second series or duplicate meetings", async () => {
    const db = fakeDb({ appointments: [original()] });
    const first = await convert(db);
    const before = db.tables().appointments.length;
    const second = await convert(db);
    expect(second).toEqual({ ruleId: first.ruleId, count: 0, alreadySeries: true });
    expect(db.tables().appointments).toHaveLength(before);
    expect(db.tables().recurring_rules).toHaveLength(1);
  });

  it("two saves at the same moment end with one series", async () => {
    const db = fakeDb({ appointments: [original()] });
    const [a, b] = await Promise.all([convert(db), convert(db)]);
    expect([a.alreadySeries, b.alreadySeries].sort()).toEqual([false, true]);
    expect(db.tables().recurring_rules).toHaveLength(1);
    expect(db.tables().appointments).toHaveLength(55);
    expect(a.ruleId).toBe(b.ruleId);
  });

  it("a failure while adding the following meetings leaves the meeting a one-off", async () => {
    const db = fakeDb({ appointments: [original()] }, { "appointments.insert": { message: "overlap" } });
    await expect(convert(db)).rejects.toMatchObject({ message: "overlap" });
    expect(db.tables().appointments).toEqual([original()]);
    expect(db.tables().recurring_rules).toEqual([]);
  });

  it("a failure while linking the original removes the unused rule", async () => {
    const db = fakeDb({ appointments: [original()] }, { "appointments.update": { message: "denied" } });
    await expect(convert(db)).rejects.toMatchObject({ message: "denied" });
    expect(db.tables().appointments).toEqual([original()]);
    expect(db.tables().recurring_rules).toEqual([]);
  });

  it("a failure creating the rule changes nothing", async () => {
    const db = fakeDb({ appointments: [original()] }, { "recurring_rules.insert": { message: "nope" } });
    await expect(convert(db)).rejects.toMatchObject({ message: "nope" });
    expect(db.tables().appointments).toEqual([original()]);
  });

  it("never deletes the rule while the original is still linked to it", async () => {
    let updates = 0;
    const db = fakeDb({ appointments: [original()] }, {
      "appointments.insert": { message: "overlap" },
      "appointments.update": () => (++updates === 2 ? { message: "offline" } : null),
    });
    await expect(convert(db)).rejects.toMatchObject({ message: "overlap" });
    const { appointments, recurring_rules } = db.tables();
    expect(appointments).toHaveLength(1);
    expect(recurring_rules).toHaveLength(1);
    expect(appointments[0].recurring_rule_id).toBe(recurring_rules[0].id);
  });

  it("leaves an existing series and group meetings alone", async () => {
    const inSeries = fakeDb({ appointments: [{ ...original(), recurring_rule_id: "rule-old" }], recurring_rules: [{ id: "rule-old" }] });
    expect(await convert(inSeries)).toEqual({ ruleId: "rule-old", count: 0, alreadySeries: true });
    expect(inSeries.calls).toEqual(["appointments.select"]);
    const group = fakeDb({ appointments: [{ ...original(), group_session_id: "g1" }] });
    await expect(convert(group)).rejects.toThrow();
    expect(group.calls).toEqual(["appointments.select"]);
  });

  it("other meetings of the practice are not touched", async () => {
    const other = { ...original(), id: "apt-2", client_id: "c2", scheduled_at: "2026-12-24T18:00:00+00:00", notes: "other" };
    const db = fakeDb({ appointments: [original(), other] });
    await convert(db);
    expect(db.tables().appointments.find(a => a.id === "apt-2")).toEqual(other);
  });

  it("extra weekdays and every-second-week follow the shared series rules", async () => {
    const db = fakeDb({ appointments: [original()] });
    await convert(db, weekly({ days_of_week: [2, 4], interval_weeks: 2, end_date: "2027-01-14" }));
    expect(db.tables().appointments.map(a => a.scheduled_at.slice(0, 10)).sort()).toEqual([
      "2026-12-17", "2026-12-29", "2026-12-31", "2027-01-12", "2027-01-14",
    ]);
  });

  it("default weekday is the meeting's own day", () => {
    expect(repeatDayOf("2026-12-17")).toBe(4);
    expect(repeatDayOf("2026-12-20")).toBe(7);
    expect(repeatDayOf("2026-12-21")).toBe(1);
  });
});

describe("open-ended series continue past the year's end (CAL-YEAR-01)", () => {
  const dec22 = new Date(2026, 11, 22);
  const dates = (rule: any, today: Date) => generateRecurringAppointments({ id: "r", ...rule }, "owner", today).map(a => a.scheduled_at.slice(0, 16));

  it("fills at least twelve months, and from October the whole of next year", () => {
    const iso = (d: Date) => seriesHorizon(d).toISOString().slice(0, 10);
    expect(iso(dec22)).toBe("2027-12-31");
    expect(iso(new Date(2027, 0, 15))).toBe("2028-01-15");
    expect(iso(new Date(2027, 8, 30))).toBe("2028-09-30");
    expect(iso(new Date(2027, 9, 1))).toBe("2028-12-31");
    expect(iso(new Date(2028, 1, 29))).toBe("2029-02-28");
  });

  it("a weekly series started in December 2026 runs through all of 2027", () => {
    const all = dates(weekly(), dec22);
    expect(all[0]).toBe("2026-12-17T18:00");
    expect(all).toContain("2026-12-31T18:00");
    expect(all).toContain("2027-01-07T18:00");
    expect(all[all.length - 1]).toBe("2027-12-30T18:00");
    expect(all).toHaveLength(55);
    expect(new Set(all).size).toBe(all.length);
  });

  it("a series started in January 2027 reaches January 2028", () => {
    const all = dates(weekly({ start_date: "2027-01-14" }), new Date(2027, 0, 14));
    expect(all[all.length - 1]).toBe("2028-01-13T18:00");
  });

  it("keeps the every-2-weeks and every-4-weeks rhythm and the wall-clock hour across clock changes", () => {
    for (const interval of [2, 4]) {
      const all = dates(weekly({ interval_weeks: interval }), dec22);
      const days = all.map(a => Date.parse(a + ":00Z") / 86_400_000);
      expect(days.slice(1).every((d, i) => d - days[i] === interval * 7)).toBe(true);
      expect(all.every(a => a.endsWith("T18:00"))).toBe(true); // March and October 2027 included
      expect(all.some(a => a.startsWith("2027-04")) && all.some(a => a.startsWith("2027-11"))).toBe(true);
    }
  });

  it("a chosen end date is respected exactly", () => {
    expect(dates(weekly({ end_date: "2027-01-14" }), dec22)).toEqual(["2026-12-17T18:00", "2026-12-24T18:00", "2026-12-31T18:00", "2027-01-07T18:00", "2027-01-14T18:00"]);
    expect(dates(weekly({ end_date: "2026-12-24" }), dec22)).toHaveLength(2);
  });

  it("records how far a new open-ended series was filled, and nothing for a series with an end date", async () => {
    const updates: any[] = [];
    const db = { from: () => ({ update: (p: any) => ({ eq: async () => { updates.push(p); return { error: null }; } }) }) };
    await markSeriesFilled(db, { id: "r", start_date: "2026-12-17", end_date: null }, dec22);
    await markSeriesFilled(db, { id: "r", start_date: "2026-12-17", end_date: "2027-03-01" }, dec22);
    expect(updates).toEqual([{ generated_until: "2027-12-31" }]);
  });

  it("ending a series from a meeting on gives the day before as its end date", () => {
    expect(dayBefore("2027-03-01T10:00:00+00:00")).toBe("2027-02-28");
    expect(dayBefore("2027-01-01T00:30:00+00:00")).toBe("2026-12-31");
  });

  it("moving or changing the whole series updates the rule the continuation uses", () => {
    expect(ruleAfterSeriesEdit({ days_of_week: [1] }, { price: 200 })).toEqual({ price: 200 });
    expect(ruleAfterSeriesEdit({ days_of_week: [1] }, {}, { from: "2027-01-04T10:00:00Z", to: "2027-01-04T11:30:00Z" })).toEqual({ time: "11:30" });
    expect(ruleAfterSeriesEdit({ days_of_week: [1, 4] }, {}, { from: "2027-01-04T10:00:00Z", to: "2027-01-05T09:00:00Z" })).toEqual({ time: "09:00", days_of_week: [2, 5] });
    expect(ruleAfterSeriesEdit({ days_of_week: [1] }, {}, { from: "2027-01-04T10:00:00Z", to: "2027-01-03T10:00:00Z" })).toEqual({ time: "10:00", days_of_week: [7] });
    expect(ruleAfterSeriesEdit({ days_of_week: [3] }, {}, { from: "2027-01-06T10:00:00Z", to: "2027-01-13T10:00:00Z" })).toEqual({ time: "10:00" });
  });
});
