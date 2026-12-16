// Google Calendar sync engine (server-only).
// Solo .Bizz is the source of truth: meetings and unavailable time are exported
// as generic events; external events are imported as anonymous busy ranges only.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { appUserReconnectRequired, callAsAppUser } from "./appUserConnector.ts";
import { getConnectionKeyForUser } from "./appUserConnections.ts";
import { GOOGLE_CALENDAR_SCOPES } from "./appUserScopes.ts";
import { buildGoogleEvent, googleEventId, type GoogleEventLanguage } from "./googleCalendarEvent.ts";
import {
  backoffMinutes, externalBusyFromEvent, isManagedEvent, managedEventDiffers, overlappingMeetingIds,
  syncWindow, type GoogleListedEvent,
} from "./googleCalendarImport.ts";

export const GATEWAY_BASE_URL = "https://connector-gateway.lovable.dev";
export const CONNECTOR_ID = "google_calendar";
const API = "/calendar/v3";
const LANGS = ["uk", "en", "ru", "pl", "fr", "de"];

export class ReconnectRequired extends Error {}
export type QueueType = "appointment" | "days_off";
type Db = SupabaseClient<any, any, any>;

export function adminDb(): Db {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

export type SyncContext = {
  db: Db;
  userId: string;
  key: string;
  conn: any;
  language: GoogleEventLanguage;
  timezone: string;
};

const enc = encodeURIComponent;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Google call as the user; retries rate limits and server errors; a dead grant throws ReconnectRequired. */
export async function gcal(key: string, path: string, init?: RequestInit): Promise<Response> {
  let res!: Response;
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await callAsAppUser({
      gatewayBaseUrl: GATEWAY_BASE_URL, connectionAPIKey: key, connectorId: CONNECTOR_ID,
      path: `${API}${path}`, init, requiredScopes: GOOGLE_CALENDAR_SCOPES,
    });
    if (await appUserReconnectRequired(res)) throw new ReconnectRequired("Google access must be renewed");
    if (res.status !== 429 && res.status < 500) return res;
    if (attempt < 2) { await res.body?.cancel(); await sleep(400 * 2 ** attempt); }
  }
  return res;
}

const jsonInit = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

async function fail(res: Response, what: string): Promise<never> {
  const text = (await res.text()).slice(0, 300);
  throw new Error(`${what} failed [${res.status}]: ${text}`);
}

export async function listCalendars(key: string) {
  const out: Array<{ id: string; name: string; primary: boolean; canWrite: boolean; timeZone: string | null }> = [];
  let pageToken = "";
  do {
    const res = await gcal(key, `/users/me/calendarList?maxResults=250&fields=${enc("items(id,summary,summaryOverride,primary,accessRole,timeZone,deleted),nextPageToken")}${pageToken ? `&pageToken=${enc(pageToken)}` : ""}`);
    if (!res.ok) await fail(res, "Listing calendars");
    const body = await res.json();
    for (const c of body.items ?? []) {
      if (c.deleted) continue;
      out.push({
        id: c.id, name: c.summaryOverride || c.summary || c.id, primary: !!c.primary,
        canWrite: c.accessRole === "owner" || c.accessRole === "writer", timeZone: c.timeZone ?? null,
      });
    }
    pageToken = body.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

export async function loadContext(db: Db, userId: string): Promise<SyncContext | null> {
  const { data: conn } = await db.from("google_calendar_connections").select("*").eq("user_id", userId).maybeSingle();
  if (!conn) return null;
  const key = await getConnectionKeyForUser(userId, CONNECTOR_ID);
  if (!key) return null;
  const { data: profile } = await db.from("profiles").select("language, timezone").eq("user_id", userId).maybeSingle();
  let timezone: string | null = profile?.timezone ?? null;
  if (!timezone && conn.destination_calendar_id) {
    // No practice timezone saved: use the destination calendar's own timezone.
    const res = await gcal(key, `/calendars/${enc(conn.destination_calendar_id)}?fields=timeZone`);
    if (res.ok) timezone = (await res.json()).timeZone ?? null; else await res.body?.cancel();
  }
  const language = (profile && LANGS.includes(profile.language) ? profile.language : "en") as GoogleEventLanguage;
  return { db, userId, key, conn, language, timezone: timezone || "UTC" };
}

export async function markReconnect(db: Db, userId: string) {
  await db.from("google_calendar_connections").update({
    reconnect_required: true, status: "reconnect_required", updated_at: new Date().toISOString(),
  }).eq("user_id", userId);
}

async function raiseIssue(db: Db, userId: string, kind: string, sourceType: string | null, sourceId: string | null, detail: string | null) {
  const { error } = await db.from("google_calendar_issues").insert({ user_id: userId, kind, source_type: sourceType, source_id: sourceId, detail });
  if (error && error.code !== "23505") console.error("[gcal] issue insert failed", error.message); // 23505 = already open
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const hhmm = (v: string) => String(v).slice(0, 5);

/** The Google event a source should have right now, or null when it should have none. */
function expectedFromRow(ctx: SyncContext, type: QueueType, row: any, isGroup = false): Record<string, any> | null {
  if (!row) return null;
  let event: Record<string, any> | null = null;
  if (type === "appointment") {
    if (row.is_demo || row.status === "cancelled") return null;
    event = buildGoogleEvent({
      type: isGroup || row.group_session_id ? "group_session" : "appointment", id: row.id,
      wallStart: row.scheduled_at, durationMinutes: row.duration_minutes, timezone: ctx.timezone, language: ctx.language,
    });
  } else if (row.type === "blocked_time" && row.custom_start_time && row.custom_end_time) {
    const wallStart = `${row.date}T${hhmm(row.custom_start_time)}:00Z`;
    const minutes = (Date.parse(`${row.date}T${hhmm(row.custom_end_time)}:00Z`) - Date.parse(wallStart)) / 60_000;
    if (!(minutes > 0)) return null;
    event = buildGoogleEvent({ type: "blocked_time", id: row.id, wallStart, durationMinutes: minutes, timezone: ctx.timezone, language: ctx.language });
  } else if (row.is_non_working) {
    event = buildGoogleEvent({ type: "day_off", id: row.id, date: row.date, timezone: ctx.timezone, language: ctx.language });
  }
  if (event) event.id = googleEventId(type === "appointment" ? "appointment" : "blocked_time", row.id);
  return event;
}

const APPT_COLS = "id, user_id, scheduled_at, duration_minutes, status, group_session_id, is_demo";
const DAYOFF_COLS = "id, user_id, date, type, custom_start_time, custom_end_time, is_non_working";

function eventEndMs(event: Record<string, any>): number {
  return Date.parse(event.end?.date ? `${event.end.date}T00:00:00Z` : `${event.end.dateTime}Z`);
}

/** Export one source. Idempotent: one link and one deterministic Google event id per source. */
export async function exportSource(ctx: SyncContext, type: QueueType, id: string): Promise<"created" | "updated" | "deleted" | "skipped"> {
  const { db, userId } = ctx;
  const dest: string | null = ctx.conn.destination_calendar_id;
  const { data: linkRow } = await db.from("google_calendar_event_links").select("*")
    .eq("user_id", userId).eq("source_type", type).eq("source_id", id).maybeSingle();
  let link = linkRow;

  let event: Record<string, any> | null = null;
  if (ctx.conn.is_enabled && dest) {
    if (type === "appointment") {
      const { data: row } = await db.from("appointments").select(APPT_COLS).eq("id", id).eq("user_id", userId).maybeSingle();
      let isGroup = false;
      if (row && !row.group_session_id) {
        const { data: gs } = await db.from("group_sessions").select("id").eq("appointment_id", id).limit(1);
        isGroup = !!gs?.length;
      }
      event = expectedFromRow(ctx, type, row, isGroup);
    } else {
      const { data: row } = await db.from("days_off").select(DAYOFF_COLS).eq("id", id).eq("user_id", userId).maybeSingle();
      event = expectedFromRow(ctx, type, row);
    }
  }

  const removeRemote = async (calendarId: string, eventId: string) => {
    const res = await gcal(ctx.key, `/calendars/${enc(calendarId)}/events/${enc(eventId)}`, { method: "DELETE" });
    if (!res.ok && res.status !== 404 && res.status !== 410) await fail(res, "Deleting event");
    await res.body?.cancel();
  };

  // Destination calendar changed: remove the copy in the old calendar first.
  if (link && dest && link.google_calendar_id !== dest) {
    await removeRemote(link.google_calendar_id, link.google_event_id);
    await db.from("google_calendar_event_links").delete().eq("id", link.id);
    link = null;
  }

  if (!event) {
    if (!link) return "skipped";
    await removeRemote(link.google_calendar_id, link.google_event_id);
    await db.from("google_calendar_event_links").delete().eq("id", link.id);
    return "deleted";
  }

  // Never back-fill history: a past item is only updated if it was exported before.
  if (!link && eventEndMs(event) < Date.now() - 86_400_000) return "skipped";

  if (link) event.id = link.google_event_id;
  const hash = await sha256(JSON.stringify(event));
  if (link && link.payload_hash === hash) return "skipped";

  const body = { ...event, status: "confirmed" };
  const base = `/calendars/${enc(dest!)}/events`;
  let res: Response;
  let outcome: "created" | "updated" = "updated";
  if (link) {
    res = await gcal(ctx.key, `${base}/${enc(event.id)}`, jsonInit("PUT", body));
    if (res.status === 404 || res.status === 410) { await res.body?.cancel(); res = await gcal(ctx.key, base, jsonInit("POST", body)); outcome = "created"; }
  } else {
    res = await gcal(ctx.key, base, jsonInit("POST", body));
    outcome = "created";
  }
  // The deterministic id already exists (earlier export or a deleted copy): update it instead of duplicating.
  if (res.status === 409) { await res.body?.cancel(); res = await gcal(ctx.key, `${base}/${enc(event.id)}`, jsonInit("PUT", body)); outcome = "updated"; }
  if (!res.ok) await fail(res, "Saving event");
  const saved = await res.json();

  const { error } = await db.from("google_calendar_event_links").upsert({
    user_id: userId, source_type: type, source_id: id, google_calendar_id: dest, google_event_id: event.id,
    payload_hash: hash, google_etag: saved.etag ?? null, last_synced_at: new Date().toISOString(),
  }, { onConflict: "user_id,source_type,source_id" });
  if (error) throw new Error(`Saving event link failed: ${error.message}`);
  return outcome;
}

/** Queue every upcoming meeting and unavailable time of a user (first connect, new destination). */
export async function enqueueAllUpcoming(db: Db, userId: string): Promise<number> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  let total = 0;
  const push = async (type: QueueType, ids: string[]) => {
    for (let i = 0; i < ids.length; i += 500) {
      const rows = ids.slice(i, i + 500).map((source_id) => ({ user_id: userId, source_type: type, source_id }));
      const { error } = await db.from("google_calendar_sync_queue").upsert(rows, { onConflict: "user_id,source_type,source_id", ignoreDuplicates: true });
      if (error) throw new Error(`Queueing failed: ${error.message}`);
      total += rows.length;
    }
  };
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("appointments").select("id").eq("user_id", userId).eq("is_demo", false)
      .neq("status", "cancelled").gte("scheduled_at", since).order("scheduled_at").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    await push("appointment", (data ?? []).map((r: any) => r.id));
    if (!data || data.length < 1000) break;
  }
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("days_off").select("id").eq("user_id", userId)
      .gte("date", since.slice(0, 10)).order("date").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    await push("days_off", (data ?? []).map((r: any) => r.id));
    if (!data || data.length < 1000) break;
  }
  return total;
}

export type QueueResult = { processed: number; failed: number; remaining: boolean };

/** Process due queue rows. Each row is claimed atomically; a row re-queued during export stays queued. */
export async function processQueue(
  db: Db,
  opts: { userId?: string; budgetMs?: number; loadCtx?: (db: Db, userId: string) => Promise<SyncContext | null> } = {},
): Promise<QueueResult> {
  const load = opts.loadCtx ?? loadContext;
  const deadline = Date.now() + (opts.budgetMs ?? 20_000);
  const contexts = new Map<string, SyncContext | null>();
  const blocked = new Set<string>();
  const result: QueueResult = { processed: 0, failed: 0, remaining: false };

  while (Date.now() < deadline) {
    const now = new Date().toISOString();
    let q = db.from("google_calendar_sync_queue").select("id").lte("next_attempt_at", now).order("next_attempt_at").limit(20);
    if (opts.userId) q = q.eq("user_id", opts.userId);
    const { data: due } = await q;
    if (!due?.length) return result;
    const { data: claimed } = await db.from("google_calendar_sync_queue")
      .update({ next_attempt_at: new Date(Date.now() + 5 * 60_000).toISOString() })
      .in("id", due.map((r: any) => r.id)).lte("next_attempt_at", now).select("*");
    if (!claimed?.length) continue;

    const work = async (row: any) => {
      if (blocked.has(row.user_id)) return;
      if (!contexts.has(row.user_id)) {
        try { contexts.set(row.user_id, await load(db, row.user_id)); }
        catch (e) { if (e instanceof ReconnectRequired) { await markReconnect(db, row.user_id); blocked.add(row.user_id); return; } throw e; }
      }
      const ctx = contexts.get(row.user_id);
      if (!ctx) { // disconnected: nothing to export
        await db.from("google_calendar_sync_queue").delete().eq("user_id", row.user_id);
        blocked.add(row.user_id);
        return;
      }
      if (ctx.conn.reconnect_required) { blocked.add(row.user_id); return; }
      try {
        await exportSource(ctx, row.source_type, row.source_id);
        await db.from("google_calendar_sync_queue").delete().eq("id", row.id).eq("version", row.version);
        result.processed++;
      } catch (e) {
        if (e instanceof ReconnectRequired) { await markReconnect(db, row.user_id); blocked.add(row.user_id); return; }
        result.failed++;
        const attempts = (row.attempts ?? 0) + 1;
        const message = String((e as Error).message ?? e).slice(0, 300);
        console.error(`[gcal] export failed user=${row.user_id} ${row.source_type}=${row.source_id} attempt=${attempts}: ${message}`);
        await db.from("google_calendar_sync_queue").update({
          attempts, last_error: message, next_attempt_at: new Date(Date.now() + backoffMinutes(attempts) * 60_000).toISOString(),
        }).eq("id", row.id).eq("version", row.version);
        if (attempts >= 5) await raiseIssue(db, row.user_id, "export_failed", row.source_type, row.source_id, message);
      }
    };
    for (let i = 0; i < claimed.length; i += 4) await Promise.all(claimed.slice(i, i + 4).map(work));
  }
  result.remaining = true;
  return result;
}

const LIST_FIELDS = enc("items(id,status,transparency,eventType,start,end,attendees(self,responseStatus),extendedProperties/private),nextPageToken,nextSyncToken");

async function listWindow(ctx: SyncContext, calendarId: string) {
  const { timeMin, timeMax } = syncWindow(Date.now());
  const items: GoogleListedEvent[] = [];
  let pageToken = ""; let syncToken: string | null = null;
  do {
    const res = await gcal(ctx.key, `/calendars/${enc(calendarId)}/events?singleEvents=true&showDeleted=false&maxResults=2500&timeMin=${enc(timeMin)}&timeMax=${enc(timeMax)}&fields=${LIST_FIELDS}${pageToken ? `&pageToken=${enc(pageToken)}` : ""}`);
    if (!res.ok) await fail(res, "Listing events");
    const body = await res.json();
    items.push(...(body.items ?? []));
    pageToken = body.nextPageToken ?? "";
    syncToken = body.nextSyncToken ?? syncToken;
  } while (pageToken);
  return { items, syncToken, timeMin, timeMax };
}

/** Incremental probe: true when Google reports no change since the stored token. */
async function unchangedSince(ctx: SyncContext, calendarId: string, token: string): Promise<{ unchanged: boolean; token: string | null }> {
  let pageToken = ""; let changed = false; let next: string | null = null;
  do {
    const res = await gcal(ctx.key, `/calendars/${enc(calendarId)}/events?singleEvents=true&maxResults=250&fields=${enc("items(id),nextPageToken,nextSyncToken")}&syncToken=${enc(token)}${pageToken ? `&pageToken=${enc(pageToken)}` : ""}`);
    if (res.status === 410 || res.status === 400) { await res.body?.cancel(); return { unchanged: false, token: null }; }
    if (!res.ok) await fail(res, "Checking for changes");
    const body = await res.json();
    if (body.items?.length) changed = true;
    pageToken = body.nextPageToken ?? "";
    next = body.nextSyncToken ?? next;
  } while (pageToken);
  return { unchanged: !changed, token: next };
}

async function ensureWatch(ctx: SyncContext, calendarId: string, state: any) {
  const expires = state?.channel_expires_at ? Date.parse(state.channel_expires_at) : 0;
  if (expires > Date.now() + 86_400_000) return;
  if (state?.channel_id && state?.channel_resource_id) {
    const stop = await gcal(ctx.key, "/channels/stop", jsonInit("POST", { id: state.channel_id, resourceId: state.channel_resource_id }));
    await stop.body?.cancel();
  }
  const token = crypto.randomUUID() + crypto.randomUUID();
  const res = await gcal(ctx.key, `/calendars/${enc(calendarId)}/events/watch`, jsonInit("POST", {
    id: crypto.randomUUID(), type: "web_hook", token,
    address: `${Deno.env.get("SUPABASE_URL")}/functions/v1/google-calendar-webhook`,
    params: { ttl: "604800" },
  }));
  if (!res.ok) { // push is optional; the periodic check still covers this calendar
    console.warn(`[gcal] push not available user=${ctx.userId} [${res.status}]: ${(await res.text()).slice(0, 200)}`);
    await ctx.db.from("google_calendar_sync_state").update({ channel_id: null, channel_resource_id: null, channel_token_hash: null, channel_expires_at: null })
      .eq("user_id", ctx.userId).eq("google_calendar_id", calendarId);
    return;
  }
  const ch = await res.json();
  await ctx.db.from("google_calendar_sync_state").update({
    channel_id: ch.id, channel_resource_id: ch.resourceId, channel_token_hash: await sha256(token),
    channel_expires_at: new Date(Number(ch.expiration) || Date.now() + 6 * 86_400_000).toISOString(),
  }).eq("user_id", ctx.userId).eq("google_calendar_id", calendarId);
}

export async function stopWatches(ctx: SyncContext, onlyCalendars?: string[]) {
  let q = ctx.db.from("google_calendar_sync_state").select("*").eq("user_id", ctx.userId);
  if (onlyCalendars) q = q.in("google_calendar_id", onlyCalendars.length ? onlyCalendars : ["-"]);
  const { data } = await q;
  for (const s of data ?? []) {
    if (!s.channel_id || !s.channel_resource_id) continue;
    try {
      const res = await gcal(ctx.key, "/channels/stop", jsonInit("POST", { id: s.channel_id, resourceId: s.channel_resource_id }));
      await res.body?.cancel();
    } catch (e) { console.warn("[gcal] stop channel failed", (e as Error).message); }
  }
}

async function pageAll(build: (from: number) => any): Promise<any[]> {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from).range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

/** Managed events moved or deleted in Google: record it and restore the Solo .Bizz state. */
async function reconcileManaged(ctx: SyncContext, listed: GoogleListedEvent[], timeMin: string, timeMax: string) {
  const { db, userId } = ctx;
  const dest = ctx.conn.destination_calendar_id;
  const byId = new Map(listed.filter(isManagedEvent).map((e) => [e.id, e]));
  const links = await pageAll(() => db.from("google_calendar_event_links").select("*").eq("user_id", userId).eq("google_calendar_id", dest).order("id"));
  if (!links.length) return 0;
  const pending = new Set((await pageAll(() => db.from("google_calendar_sync_queue").select("source_type, source_id").eq("user_id", userId).order("id")))
    .map((r) => `${r.source_type}:${r.source_id}`));

  const rows = new Map<string, any>();
  for (const type of ["appointment", "days_off"] as QueueType[]) {
    const ids = links.filter((l) => l.source_type === type).map((l) => l.source_id);
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await db.from(type === "appointment" ? "appointments" : "days_off")
        .select(type === "appointment" ? APPT_COLS : DAYOFF_COLS).in("id", ids.slice(i, i + 200));
      for (const r of data ?? []) rows.set(`${type}:${(r as any).id}`, r);
    }
  }

  let restored = 0;
  const lo = Date.parse(timeMin) + 3_600_000, hi = Date.parse(timeMax) - 3_600_000;
  for (const link of links) {
    const k = `${link.source_type}:${link.source_id}`;
    if (pending.has(k)) continue; // our own change is still on its way
    const expected = expectedFromRow(ctx, link.source_type, rows.get(k));
    if (!expected) continue;
    const startMs = Date.parse(expected.start.date ? `${expected.start.date}T00:00:00Z` : `${expected.start.dateTime}Z`);
    if (startMs < lo || eventEndMs(expected) > hi) continue; // outside the listed window
    const found = byId.get(link.google_event_id);
    if (!managedEventDiffers(expected, found, ctx.timezone)) continue;
    await raiseIssue(db, userId, found ? "managed_event_changed" : "managed_event_deleted", link.source_type, link.source_id, null);
    await db.from("google_calendar_event_links").update({ payload_hash: null }).eq("id", link.id);
    await db.from("google_calendar_sync_queue").upsert(
      { user_id: userId, source_type: link.source_type, source_id: link.source_id },
      { onConflict: "user_id,source_type,source_id", ignoreDuplicates: true },
    );
    restored++;
  }
  return restored;
}

/** Warn about meetings that overlap external busy time. Meetings are never cancelled or moved. */
async function refreshOverlapWarnings(ctx: SyncContext) {
  const { db, userId } = ctx;
  const nowWall = new Date(Date.now() - 86_400_000).toISOString();
  const blocks = await pageAll(() => db.from("google_calendar_external_blocks").select("wall_start, wall_end").eq("user_id", userId).order("id"));
  const meetings = blocks.length ? await pageAll(() => db.from("appointments").select("id, scheduled_at, duration_minutes")
    .eq("user_id", userId).eq("is_demo", false).in("status", ["scheduled", "confirmed"]).gte("scheduled_at", nowWall).order("scheduled_at").order("id")) : [];
  const overlapping = new Set(overlappingMeetingIds(
    meetings.map((m) => ({ id: m.id, wallStart: m.scheduled_at, durationMinutes: m.duration_minutes })),
    blocks.map((b) => ({ wallStart: b.wall_start, wallEnd: b.wall_end })),
  ));
  const { data: open } = await db.from("google_calendar_issues").select("id, source_id")
    .eq("user_id", userId).eq("kind", "external_overlap").is("resolved_at", null);
  const openIds = new Set((open ?? []).map((o: any) => o.source_id));
  const stale = (open ?? []).filter((o: any) => !overlapping.has(o.source_id)).map((o: any) => o.id);
  if (stale.length) await db.from("google_calendar_issues").update({ resolved_at: new Date().toISOString() }).in("id", stale);
  for (const id of overlapping) if (!openIds.has(id)) await raiseIssue(db, userId, "external_overlap", "appointment", id, null);
  return overlapping.size;
}

export type ImportResult = { calendars: number; skipped: number; blocks: number; restored: number; overlaps: number };

/** Import busy time, detect changed managed events, keep push channels alive. */
export async function importUser(ctx: SyncContext, opts: { force?: boolean; onlyCalendar?: string } = {}): Promise<ImportResult> {
  const { db, userId, conn } = ctx;
  const out: ImportResult = { calendars: 0, skipped: 0, blocks: 0, restored: 0, overlaps: 0 };
  if (!conn.is_enabled || conn.reconnect_required) return out;
  const availability: string[] = conn.availability_calendar_ids ?? [];
  const wanted = [...new Set([...availability, ...(conn.destination_calendar_id ? [conn.destination_calendar_id] : [])])];

  // Calendars no longer selected: drop their busy time and push channel.
  const { data: states } = await db.from("google_calendar_sync_state").select("*").eq("user_id", userId);
  const gone = (states ?? []).map((s: any) => s.google_calendar_id).filter((id: string) => !wanted.includes(id));
  if (gone.length) {
    await stopWatches(ctx, gone);
    await db.from("google_calendar_sync_state").delete().eq("user_id", userId).in("google_calendar_id", gone);
  }
  const { data: strayCals } = await db.from("google_calendar_external_blocks").select("google_calendar_id").eq("user_id", userId).limit(1000);
  const stray = [...new Set((strayCals ?? []).map((r: any) => r.google_calendar_id))].filter((id) => !availability.includes(id));
  if (stray.length) await db.from("google_calendar_external_blocks").delete().eq("user_id", userId).in("google_calendar_id", stray);

  for (const calendarId of wanted) {
    if (opts.onlyCalendar && opts.onlyCalendar !== calendarId) continue;
    let state = (states ?? []).find((s: any) => s.google_calendar_id === calendarId);
    if (!state) {
      const { data } = await db.from("google_calendar_sync_state").upsert({ user_id: userId, google_calendar_id: calendarId }, { onConflict: "user_id,google_calendar_id" }).select("*").single();
      state = data;
    }
    out.calendars++;
    try {
      if (state?.sync_token && !opts.force) {
        const probe = await unchangedSince(ctx, calendarId, state.sync_token);
        if (probe.unchanged) {
          await db.from("google_calendar_sync_state").update({ sync_token: probe.token ?? state.sync_token, updated_at: new Date().toISOString() })
            .eq("user_id", userId).eq("google_calendar_id", calendarId);
          out.skipped++;
          await ensureWatch(ctx, calendarId, state);
          continue;
        }
      }
      const { items, syncToken, timeMin, timeMax } = await listWindow(ctx, calendarId);

      if (availability.includes(calendarId)) {
        const busy = items.map((e) => externalBusyFromEvent(e, ctx.timezone)).filter(Boolean) as NonNullable<ReturnType<typeof externalBusyFromEvent>>[];
        const now = new Date().toISOString();
        for (let i = 0; i < busy.length; i += 500) {
          const { error } = await db.from("google_calendar_external_blocks").upsert(busy.slice(i, i + 500).map((b) => ({
            user_id: userId, google_calendar_id: calendarId, google_event_id: b.googleEventId,
            starts_at: b.startsAt, ends_at: b.endsAt, wall_start: b.wallStart, wall_end: b.wallEnd, is_all_day: b.isAllDay, updated_at: now,
          })), { onConflict: "user_id,google_calendar_id,google_event_id" });
          if (error) throw new Error(`Saving busy time failed: ${error.message}`);
        }
        const keep = new Set(busy.map((b) => b.googleEventId));
        const existing = await pageAll(() => db.from("google_calendar_external_blocks").select("id, google_event_id").eq("user_id", userId).eq("google_calendar_id", calendarId).order("id"));
        const remove = existing.filter((r) => !keep.has(r.google_event_id)).map((r) => r.id);
        for (let i = 0; i < remove.length; i += 200) await db.from("google_calendar_external_blocks").delete().in("id", remove.slice(i, i + 200));
        out.blocks += busy.length;
      }
      if (calendarId === conn.destination_calendar_id) out.restored += await reconcileManaged(ctx, items, timeMin, timeMax);

      await db.from("google_calendar_sync_state").update({ sync_token: syncToken, last_full_sync_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq("user_id", userId).eq("google_calendar_id", calendarId);
      await ensureWatch(ctx, calendarId, state);
    } catch (e) {
      if (e instanceof ReconnectRequired) throw e;
      console.error(`[gcal] import failed user=${userId}: ${(e as Error).message}`);
      throw e;
    }
  }
  out.overlaps = await refreshOverlapWarnings(ctx);
  return out;
}

/** One full pass for a user: export what is queued, then import. Records status for the settings card. */
export async function syncUser(db: Db, userId: string, opts: { force?: boolean; budgetMs?: number; onlyCalendar?: string; importFirst?: boolean } = {}) {
  let ctx: SyncContext | null = null;
  try {
    ctx = await loadContext(db, userId);
    if (!ctx) return { ok: false as const, reason: "not_connected" };
    if (ctx.conn.reconnect_required) return { ok: false as const, reason: "reconnect_required" };
    if (!ctx.conn.is_enabled) return { ok: false as const, reason: "disabled" };
    // importFirst: busy time must not wait behind a long first export of upcoming meetings.
    const early = opts.importFirst ? await importUser(ctx, opts) : null;
    const queue = await processQueue(db, { userId, budgetMs: opts.budgetMs ?? 20_000 });
    const imported = early ?? await importUser(ctx, opts);
    // Anything the import asked to restore is exported straight away.
    const restore = imported.restored ? await processQueue(db, { userId, budgetMs: 10_000 }) : null;
    await db.from("google_calendar_connections").update({
      last_sync_at: new Date().toISOString(), last_error: null, status: "connected", updated_at: new Date().toISOString(),
    }).eq("user_id", userId);
    return { ok: true as const, queue, imported, restore };
  } catch (e) {
    if (e instanceof ReconnectRequired) { await markReconnect(db, userId); return { ok: false as const, reason: "reconnect_required" }; }
    const message = String((e as Error).message ?? e).slice(0, 300);
    console.error(`[gcal] sync failed user=${userId}: ${message}`);
    await db.from("google_calendar_connections").update({ last_error: message, status: "error", updated_at: new Date().toISOString() }).eq("user_id", userId);
    return { ok: false as const, reason: "error", message };
  }
}
