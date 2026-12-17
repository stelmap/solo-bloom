import { describe, it, expect } from "vitest";
import { convertAppointmentToSeries, generateRecurringAppointments, repeatDayOf } from "@/lib/recurringSeries";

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
const convert = (db: any, rule = weekly()) => convertAppointmentToSeries(db, { appointmentId: "apt-1", userId: "owner", rule });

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

  it("without an end date stops at the end of the year, like a series made in Create", async () => {
    const db = fakeDb({ appointments: [original()] });
    const result = await convert(db);
    expect(result.count).toBe(3); // 17, 24, 31 December
    const sameAsCreate = generateRecurringAppointments({ ...weekly(), id: "x" }, "owner").map(a => a.scheduled_at);
    expect(sameAsCreate).toHaveLength(3);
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
    expect(db.tables().appointments).toHaveLength(3);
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
