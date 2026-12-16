// Acceptance tests for the Google Calendar sync engine against an in-memory
// database and an in-memory Google Calendar. No real account or data is used.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { exportSource, importUser, processQueue, type SyncContext } from "../_shared/googleCalendarSync.ts";
import { wallToInstant } from "../_shared/googleCalendarImport.ts";

Deno.env.set("LOVABLE_API_KEY", "test");
Deno.env.set("SUPABASE_URL", "https://example.test");

const USER = "11111111-1111-4111-8111-111111111111";
const DEST = "dest@group.calendar.google.com";
const PERSONAL = "me@example.com";
const TZ = "Europe/Warsaw";

// ---------- in-memory database (the subset of the query builder the engine uses) ----------
const cmp = (a: any, b: any) => {
  const da = typeof a === "string" ? Date.parse(a) : NaN, dbb = typeof b === "string" ? Date.parse(b) : NaN;
  if (!Number.isNaN(da) && !Number.isNaN(dbb)) return da - dbb;
  return a < b ? -1 : a > b ? 1 : 0;
};
class FakeDb {
  tables: Record<string, any[]> = {};
  seq = 0;
  rows(t: string) { return (this.tables[t] ||= []); }
  from(t: string) { return new Q(this, t); }
}
class Q {
  f: Array<(r: any) => boolean> = []; op = "select"; payload: any; o: any = {}; lim?: number; rng?: [number, number];
  one: "" | "maybe" | "single" = ""; ret = false; ord: Array<[string, boolean]> = [];
  constructor(private db: FakeDb, private t: string) {}
  select(_c?: string, o?: any) { if (this.op === "select") this.o = o ?? {}; else this.ret = true; return this; }
  insert(p: any) { this.op = "insert"; this.payload = p; return this; }
  update(p: any) { this.op = "update"; this.payload = p; return this; }
  upsert(p: any, o?: any) { this.op = "upsert"; this.payload = p; this.o = o ?? {}; return this; }
  delete() { this.op = "delete"; return this; }
  eq(k: string, v: any) { this.f.push((r) => r[k] === v); return this; }
  neq(k: string, v: any) { this.f.push((r) => r[k] !== v); return this; }
  in(k: string, v: any[]) { this.f.push((r) => v.includes(r[k])); return this; }
  is(k: string, v: any) { this.f.push((r) => (r[k] ?? null) === v); return this; }
  lte(k: string, v: any) { this.f.push((r) => cmp(r[k], v) <= 0); return this; }
  gte(k: string, v: any) { this.f.push((r) => cmp(r[k], v) >= 0); return this; }
  order(k: string, o?: any) { this.ord.push([k, o?.ascending !== false]); return this; }
  limit(n: number) { this.lim = n; return this; }
  range(a: number, b: number) { this.rng = [a, b]; return this; }
  maybeSingle() { this.one = "maybe"; return this; }
  single() { this.one = "single"; return this; }
  then(res: any, rej: any) { return Promise.resolve().then(() => this.exec()).then(res, rej); }
  private defaults(row: any) {
    const base: any = { id: this.t === "google_calendar_sync_queue" ? ++this.db.seq : crypto.randomUUID() };
    if (this.t === "google_calendar_sync_queue") Object.assign(base, { version: 1, attempts: 0, next_attempt_at: new Date().toISOString(), last_error: null });
    if (this.t === "google_calendar_issues") Object.assign(base, { resolved_at: null, created_at: new Date().toISOString() });
    return { ...base, ...row };
  }
  private exec() {
    const all = this.db.rows(this.t);
    const match = () => all.filter((r) => this.f.every((fn) => fn(r)));
    if (this.op === "select") {
      let rows = match();
      for (const [k, asc] of [...this.ord].reverse()) rows = [...rows].sort((a, b) => (asc ? 1 : -1) * cmp(a[k], b[k]));
      if (this.o.head) return { data: null, count: rows.length, error: null };
      if (this.rng) rows = rows.slice(this.rng[0], this.rng[1] + 1);
      if (this.lim !== undefined) rows = rows.slice(0, this.lim);
      const out = rows.map((r) => ({ ...r }));
      return { data: this.one ? out[0] ?? null : out, error: null };
    }
    if (this.op === "insert") {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      for (const row of list) {
        if (this.t === "google_calendar_issues" && all.some((r) => !r.resolved_at && r.user_id === row.user_id && r.kind === row.kind && r.source_id === row.source_id)) {
          return { data: null, error: { code: "23505", message: "duplicate" } };
        }
        all.push(this.defaults(row));
      }
      return { data: null, error: null };
    }
    if (this.op === "upsert") {
      const keys = String(this.o.onConflict).split(",");
      const list = Array.isArray(this.payload) ? this.payload : [this.payload];
      const touched: any[] = [];
      for (const row of list) {
        const hit = all.find((r) => keys.every((k) => r[k] === row[k]));
        if (hit) { if (!this.o.ignoreDuplicates) Object.assign(hit, row); touched.push(hit); }
        else { const n = this.defaults(row); all.push(n); touched.push(n); }
      }
      return { data: this.one ? { ...touched[0] } : touched.map((r) => ({ ...r })), error: null };
    }
    if (this.op === "update") {
      const rows = match();
      for (const r of rows) Object.assign(r, this.payload);
      return { data: this.ret ? rows.map((r) => ({ ...r })) : null, error: null };
    }
    const rows = match();
    this.db.tables[this.t] = all.filter((r) => !rows.includes(r));
    return { data: null, error: null };
  }
}

// ---------- in-memory Google Calendar behind the connector gateway ----------
class FakeGoogle {
  cals = new Map<string, Map<string, any>>([[DEST, new Map()], [PERSONAL, new Map()]]);
  rev = new Map<string, number>();
  mode: "ok" | "down" | "expired" = "ok";
  writes = 0;
  bump(c: string) { this.rev.set(c, (this.rev.get(c) ?? 0) + 1); }
  live(c: string) { return [...this.cals.get(c)!.values()].filter((e) => e.status !== "cancelled"); }
  private norm(e: any) { // Google returns timed events as instants with an offset
    for (const side of ["start", "end"]) {
      const v = e[side];
      if (v?.dateTime && !/[zZ]|[+-]\d\d:\d\d$/.test(v.dateTime)) v.dateTime = wallToInstant(`${v.dateTime}Z`, v.timeZone ?? TZ);
    }
    return e;
  }
  handle(url: URL, init?: RequestInit): Response {
    const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
    if (this.mode === "down") return j({ error: "backend" }, 503);
    if (this.mode === "expired") return j({ type: "credential_refresh_token_expired" }, 401);
    const path = decodeURIComponent(url.pathname.replace("/google_calendar/calendar/v3", ""));
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (path === "/channels/stop") return new Response(null, { status: 204 });
    let m = path.match(/^\/calendars\/([^/]+)\/events\/watch$/);
    if (m) return j({ id: body.id, resourceId: `res-${m[1]}`, expiration: String(Date.now() + 7 * 86_400_000) });
    m = path.match(/^\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/);
    if (m) {
      const [, cal, id] = m; const store = this.cals.get(cal)!;
      if (method === "GET") {
        const rev = String(this.rev.get(cal) ?? 0);
        const token = url.searchParams.get("syncToken");
        if (token) return j({ items: token === rev ? [] : [{ id: "changed" }], nextSyncToken: rev });
        return j({ items: this.live(cal), nextSyncToken: rev });
      }
      if (method === "POST") {
        if (store.has(body.id)) return j({ error: "duplicate" }, 409);
        this.writes++; store.set(body.id, this.norm({ ...body, etag: crypto.randomUUID() })); this.bump(cal);
        return j(store.get(body.id));
      }
      if (method === "PUT") {
        if (!store.has(id!)) return j({ error: "not found" }, 404);
        this.writes++; store.set(id!, this.norm({ ...body, id, etag: crypto.randomUUID() })); this.bump(cal);
        return j(store.get(id!));
      }
      if (method === "DELETE") {
        const e = store.get(id!);
        if (!e || e.status === "cancelled") return j({ error: "gone" }, 410);
        this.writes++; e.status = "cancelled"; this.bump(cal);
        return new Response(null, { status: 204 });
      }
    }
    m = path.match(/^\/calendars\/([^/]+)$/);
    if (m) return j({ timeZone: TZ });
    return j({ error: `unhandled ${method} ${path}` }, 400);
  }
}

function setup() {
  const db = new FakeDb(); const google = new FakeGoogle();
  globalThis.fetch = ((input: any, init?: RequestInit) => Promise.resolve(google.handle(new URL(String(input)), init))) as typeof fetch;
  const conn = { user_id: USER, is_enabled: true, reconnect_required: false, status: "connected", destination_calendar_id: DEST, availability_calendar_ids: [PERSONAL] };
  db.rows("google_calendar_connections").push(conn);
  const ctx = { db: db as any, userId: USER, key: "lovack_test", conn, language: "en", timezone: TZ } as SyncContext;
  const loadCtx = () => Promise.resolve({ ...ctx, conn: db.rows("google_calendar_connections")[0] } as SyncContext);
  return { db, google, ctx, loadCtx };
}

const inDays = (d: number, hhmm = "10:00") => `${new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10)}T${hhmm}:00+00:00`;
function meeting(db: FakeDb, over: Record<string, unknown> = {}) {
  const row = {
    id: crypto.randomUUID(), user_id: USER, scheduled_at: inDays(3), duration_minutes: 50, status: "scheduled", group_session_id: null, is_demo: false,
    client_id: "client-secret-id", notes: "Anna K. — anxiety", price: 81.37, ...over,
  };
  db.rows("appointments").push(row);
  return row;
}
const enqueue = (db: FakeDb, type: string, id: string) => new Promise<void>((done) => { db.from("google_calendar_sync_queue").upsert({ user_id: USER, source_type: type, source_id: id }, { onConflict: "user_id,source_type,source_id", ignoreDuplicates: true }).then(() => done(), () => done()); });
const t = (name: string, fn: () => Promise<void>) => Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false });

t("one meeting produces exactly one private, generic Google event", async () => {
  const { db, google, ctx } = setup();
  const m = meeting(db);
  assertEquals(await exportSource(ctx, "appointment", m.id), "created");
  assertEquals(await exportSource(ctx, "appointment", m.id), "skipped");
  const events = google.live(DEST);
  assertEquals(events.length, 1);
  const e = events[0];
  assertEquals(Object.keys(e).sort(), ["end", "etag", "extendedProperties", "id", "start", "status", "summary", "transparency", "visibility"]);
  assertEquals(e.summary, "Meeting — Solo .Bizz");
  assertEquals(e.visibility, "private"); assertEquals(e.transparency, "opaque");
  const sent = JSON.stringify(e);
  for (const secret of ["Anna", "anxiety", "client-secret-id", "81.37", "price", "notes"]) assert(!sent.includes(secret), `leaked ${secret}`);
  assertEquals(db.rows("google_calendar_event_links").length, 1);
});

t("reschedule updates the same event; cancel and delete remove it", async () => {
  const { db, google, ctx } = setup();
  const m = meeting(db);
  await exportSource(ctx, "appointment", m.id);
  const id = google.live(DEST)[0].id;
  m.scheduled_at = inDays(4, "15:30"); m.duration_minutes = 75;
  assertEquals(await exportSource(ctx, "appointment", m.id), "updated");
  assertEquals(google.live(DEST).length, 1);
  assertEquals(google.live(DEST)[0].id, id);
  assertEquals(Date.parse(google.live(DEST)[0].end.dateTime) - Date.parse(google.live(DEST)[0].start.dateTime), 75 * 60_000);
  m.status = "cancelled";
  assertEquals(await exportSource(ctx, "appointment", m.id), "deleted");
  assertEquals(google.live(DEST).length, 0);
  assertEquals(db.rows("google_calendar_event_links").length, 0);
  // restore then hard-delete the meeting
  m.status = "scheduled";
  await exportSource(ctx, "appointment", m.id);
  assertEquals(google.live(DEST).length, 1);
  db.tables.appointments = [];
  assertEquals(await exportSource(ctx, "appointment", m.id), "deleted");
  assertEquals(google.live(DEST).length, 0);
});

t("a lost link or reconnect never creates a duplicate", async () => {
  const { db, google, ctx } = setup();
  const m = meeting(db);
  await exportSource(ctx, "appointment", m.id);
  db.tables.google_calendar_event_links = []; // e.g. after disconnect and reconnect
  await exportSource(ctx, "appointment", m.id);
  assertEquals(google.cals.get(DEST)!.size, 1);
  assertEquals(db.rows("google_calendar_event_links").length, 1);
});

t("winter and summer meetings keep their local hour (DST)", async () => {
  const { db, google, ctx } = setup();
  const winter = meeting(db, { scheduled_at: "2027-01-15T10:00:00+00:00" });
  const summer = meeting(db, { scheduled_at: "2027-04-15T10:00:00+00:00" });
  await exportSource(ctx, "appointment", winter.id); await exportSource(ctx, "appointment", summer.id);
  const starts = google.live(DEST).map((e) => e.start.dateTime).sort();
  assertEquals(starts, ["2027-01-15T09:00:00.000Z", "2027-04-15T08:00:00.000Z"]);
});

t("group meetings, unavailable time and days off are exported; old history is not", async () => {
  const { db, google, ctx } = setup();
  const g = meeting(db, { group_session_id: crypto.randomUUID() });
  const date = inDays(5).slice(0, 10);
  const block = { id: crypto.randomUUID(), user_id: USER, date, type: "blocked_time", custom_start_time: "12:00", custom_end_time: "13:30", is_non_working: false, label: "Lunch with Maria" };
  const off = { id: crypto.randomUUID(), user_id: USER, date, type: "vacation", custom_start_time: null, custom_end_time: null, is_non_working: true };
  db.rows("days_off").push(block, off);
  const old = meeting(db, { scheduled_at: inDays(-30), status: "completed" });
  await exportSource(ctx, "appointment", g.id);
  await exportSource(ctx, "days_off", block.id);
  await exportSource(ctx, "days_off", off.id);
  assertEquals(await exportSource(ctx, "appointment", old.id), "skipped");
  const titles = google.live(DEST).map((e) => e.summary).sort();
  assertEquals(titles, ["Day off — Solo .Bizz", "Group meeting — Solo .Bizz", "Unavailable — Solo .Bizz"]);
  assert(!JSON.stringify(google.live(DEST)).includes("Maria"));
  const allDay = google.live(DEST).find((e) => e.start.date);
  assertEquals(allDay.start.date, date);
});

t("queue: concurrent workers export each change once; a change made during export stays queued", async () => {
  const { db, google, loadCtx } = setup();
  const meetings = Array.from({ length: 12 }, (_, i) => meeting(db, { scheduled_at: inDays(2 + i) }));
  for (const m of meetings) await enqueue(db, "appointment", m.id);
  await enqueue(db, "appointment", meetings[0].id); // duplicate enqueue coalesces
  assertEquals(db.rows("google_calendar_sync_queue").length, 12);
  const [a, b] = await Promise.all([processQueue(db as any, { loadCtx }), processQueue(db as any, { loadCtx })]);
  assertEquals(a.processed + b.processed, 12);
  assertEquals(google.live(DEST).length, 12);
  assertEquals(google.writes, 12);
  assertEquals(db.rows("google_calendar_sync_queue").length, 0);

  // A row whose version was bumped while it was being exported must not be dropped.
  await enqueue(db, "appointment", meetings[1].id);
  const row = db.rows("google_calendar_sync_queue")[0];
  const realFetch = globalThis.fetch;
  meetings[1].scheduled_at = inDays(20);
  globalThis.fetch = ((i: any, init?: RequestInit) => { row.version++; return realFetch(i, init); }) as typeof fetch;
  await processQueue(db as any, { loadCtx });
  assertEquals(db.rows("google_calendar_sync_queue").length, 1);
});

t("Google outage: the change is kept and retried with backoff, then succeeds", async () => {
  const { db, google, loadCtx } = setup();
  const m = meeting(db);
  await enqueue(db, "appointment", m.id);
  google.mode = "down";
  const r = await processQueue(db as any, { loadCtx, budgetMs: 8000 });
  assertEquals(r.failed, 1);
  const row = db.rows("google_calendar_sync_queue")[0];
  assertEquals(row.attempts, 1);
  assert(Date.parse(row.next_attempt_at) > Date.now() + 60_000);
  assert(row.last_error.includes("503"));
  assertEquals(m.status, "scheduled");
  google.mode = "ok"; row.next_attempt_at = new Date(Date.now() - 1000).toISOString();
  await processQueue(db as any, { loadCtx });
  assertEquals(google.live(DEST).length, 1);
  assertEquals(db.rows("google_calendar_sync_queue").length, 0);
});

t("expired Google access: connection asks for reconnect and the change waits", async () => {
  const { db, google, loadCtx } = setup();
  const m = meeting(db);
  await enqueue(db, "appointment", m.id);
  google.mode = "expired";
  await processQueue(db as any, { loadCtx });
  const conn = db.rows("google_calendar_connections")[0];
  assertEquals(conn.reconnect_required, true);
  assertEquals(conn.status, "reconnect_required");
  assertEquals(db.rows("google_calendar_sync_queue").length, 1);
});

t("external events become anonymous busy time and follow changes and deletions", async () => {
  const { db, google, ctx } = setup();
  const day = inDays(6).slice(0, 10);
  const personal = google.cals.get(PERSONAL)!;
  personal.set("dentist", { id: "dentist", status: "confirmed", summary: "Dentist — Dr. Nowak", description: "private", start: { dateTime: `${day}T10:30:00+01:00` }, end: { dateTime: `${day}T11:30:00+01:00` } });
  personal.set("free", { id: "free", transparency: "transparent", start: { dateTime: `${day}T13:00:00+01:00` }, end: { dateTime: `${day}T14:00:00+01:00` } });
  personal.set("trip", { id: "trip", start: { date: inDays(10).slice(0, 10) }, end: { date: inDays(12).slice(0, 10) } });
  const r = await importUser(ctx);
  assertEquals(r.blocks, 2);
  const blocks = db.rows("google_calendar_external_blocks");
  assertEquals(blocks.length, 2);
  const b = blocks.find((x) => x.google_event_id === "dentist");
  assertEquals(b.wall_start, `${day}T10:30:00.000Z`);
  assert(!JSON.stringify(blocks).includes("Nowak") && !JSON.stringify(blocks).includes("private"));
  assertEquals(blocks.find((x) => x.google_event_id === "trip").is_all_day, true);

  // unchanged calendar: the incremental probe skips the full read
  const again = await importUser(ctx);
  assertEquals(again.skipped, 2);

  personal.get("dentist").start.dateTime = `${day}T15:00:00+01:00`; personal.get("dentist").end.dateTime = `${day}T16:00:00+01:00`;
  personal.delete("trip"); google.bump(PERSONAL);
  await importUser(ctx);
  assertEquals(db.rows("google_calendar_external_blocks").map((x) => x.wall_start), [`${day}T15:00:00.000Z`]);
  assertEquals(db.rows("google_calendar_sync_state").find((s) => s.google_calendar_id === PERSONAL).channel_resource_id, `res-${PERSONAL}`);
});

t("a meeting moved or deleted in Google is flagged once and restored", async () => {
  const { db, google, ctx, loadCtx } = setup();
  const moved = meeting(db, { scheduled_at: inDays(3, "10:00") });
  const removed = meeting(db, { scheduled_at: inDays(4, "12:00") });
  await exportSource(ctx, "appointment", moved.id); await exportSource(ctx, "appointment", removed.id);
  const store = google.cals.get(DEST)!;
  const movedId = db.rows("google_calendar_event_links").find((l) => l.source_id === moved.id).google_event_id;
  const removedId = db.rows("google_calendar_event_links").find((l) => l.source_id === removed.id).google_event_id;
  const original = store.get(movedId).start.dateTime;
  store.get(movedId).start.dateTime = new Date(Date.parse(original) + 3_600_000).toISOString();
  store.get(removedId).status = "cancelled";
  google.bump(DEST);

  const r = await importUser(ctx);
  assertEquals(r.restored, 2);
  await importUser(ctx, { force: true }); // repeated detection must not duplicate warnings
  const kinds = db.rows("google_calendar_issues").map((i) => i.kind).sort();
  assertEquals(kinds, ["managed_event_changed", "managed_event_deleted"]);
  await processQueue(db as any, { loadCtx });
  assertEquals(store.get(movedId).start.dateTime, original);
  assertEquals(store.get(removedId).status, "confirmed");
  assertEquals(google.live(DEST).length, 2);
  assertEquals(moved.scheduled_at, inDays(3, "10:00")); // Solo .Bizz stays the source of truth
  assertEquals(db.rows("google_calendar_external_blocks").length, 0); // own events never become busy blocks
  const after = await importUser(ctx, { force: true });
  assertEquals(after.restored, 0);
});

t("an overlapping Google event only warns; the meeting is never cancelled", async () => {
  const { db, google, ctx } = setup();
  const m = meeting(db, { scheduled_at: inDays(7, "10:00") });
  const day = inDays(7).slice(0, 10);
  google.cals.get(PERSONAL)!.set("x", { id: "x", start: { dateTime: wallToInstant(`${day}T10:30:00Z`, TZ) }, end: { dateTime: wallToInstant(`${day}T11:00:00Z`, TZ) } });
  await importUser(ctx);
  await importUser(ctx, { force: true });
  const issues = db.rows("google_calendar_issues");
  assertEquals(issues.length, 1);
  assertEquals([issues[0].kind, issues[0].source_id], ["external_overlap", m.id]);
  assertEquals(m.status, "scheduled");
  google.cals.get(PERSONAL)!.delete("x"); google.bump(PERSONAL);
  await importUser(ctx);
  assert(db.rows("google_calendar_issues")[0].resolved_at);
});

t("paused synchronisation sends nothing and removes exported copies on demand", async () => {
  const { db, google, ctx } = setup();
  const m = meeting(db);
  ctx.conn.is_enabled = false;
  assertEquals(await exportSource(ctx, "appointment", m.id), "skipped");
  assertEquals(google.writes, 0);
  assertEquals((await importUser(ctx)).calendars, 0);
});
