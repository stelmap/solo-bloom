// In-memory stand-in for the Supabase client used by agreement tests: tables, filters, inserts,
// updates, deletes, a log of writes and one-shot failures. Frontend tests never call the live backend.
type Row = Record<string, any>;
type Op = "select" | "insert" | "update" | "delete";

export function createFakeDb(seed: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = JSON.parse(JSON.stringify(seed));
  const writes: Array<{ table: string; op: Op; rows: Row[]; patch?: Row }> = [];
  const failures: Array<{ table: string; op: Op }> = [];
  let seq = 0;
  let clock = Date.UTC(2026, 11, 17, 16, 0, 0);

  function query(table: string, op: Op = "select", payload?: any) {
    const filters: Array<(r: Row) => boolean> = [];
    let one: "single" | "maybe" | null = null;
    let order: { col: string; asc: boolean } | null = null;
    let limit: number | null = null;
    let head = false;
    const run = async () => {
      const fi = failures.findIndex((f) => f.table === table && f.op === op);
      if (fi >= 0) { failures.splice(fi, 1); return { data: null, error: { message: `${table} ${op} failed` }, count: null }; }
      const all = (tables[table] ||= []);
      let rows: Row[];
      if (op === "insert") {
        rows = (Array.isArray(payload) ? payload : [payload]).map((p) => {
          clock += 1000;
          return { id: `${table}-${++seq}`, created_at: new Date(clock).toISOString(), ...JSON.parse(JSON.stringify(p)) };
        });
        all.push(...rows);
        writes.push({ table, op, rows: JSON.parse(JSON.stringify(rows)) });
      } else {
        rows = all.filter((r) => filters.every((f) => f(r)));
        if (op === "update") { rows.forEach((r) => Object.assign(r, JSON.parse(JSON.stringify(payload)))); writes.push({ table, op, rows: JSON.parse(JSON.stringify(rows)), patch: payload }); }
        if (op === "delete") { tables[table] = all.filter((r) => !rows.includes(r)); writes.push({ table, op, rows: JSON.parse(JSON.stringify(rows)) }); }
      }
      if (order) { const { col, asc } = order; rows = [...rows].sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (asc ? 1 : -1)); }
      if (limit != null) rows = rows.slice(0, limit);
      const out = JSON.parse(JSON.stringify(rows));
      if (head) return { data: null, error: null, count: out.length };
      if (one) {
        if (one === "single" && out.length !== 1) return { data: null, error: { message: "no rows" }, count: null };
        return { data: out[0] ?? null, error: null, count: null };
      }
      return { data: out, error: null, count: out.length };
    };
    const q: any = {
      select: (_cols?: string, opts?: { head?: boolean }) => { if (opts?.head) head = true; return q; },
      eq: (c: string, v: any) => { filters.push((r) => r[c] === v); return q; },
      is: (c: string, v: any) => { filters.push((r) => (r[c] ?? null) === v); return q; },
      in: (c: string, v: any[]) => { filters.push((r) => v.includes(r[c])); return q; },
      order: (col: string, o?: { ascending?: boolean }) => { order = { col, asc: o?.ascending !== false }; return q; },
      limit: (n: number) => { limit = n; return q; },
      single: () => { one = "single"; return q; },
      maybeSingle: () => { one = "maybe"; return q; },
      insert: (p: any) => query(table, "insert", p),
      update: (p: any) => query(table, "update", p),
      delete: () => query(table, "delete"),
      then: (res: any, rej: any) => run().then(res, rej),
    };
    return q;
  }

  return {
    tables,
    writes,
    from: (table: string) => query(table),
    /** The next matching operation fails once. */
    failNext: (table: string, op: Op) => { failures.push({ table, op }); },
    rows: (table: string) => (tables[table] ||= []),
  };
}
export type FakeDb = ReturnType<typeof createFakeDb>;
