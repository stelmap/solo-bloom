// Owner actions for the Google Calendar integration: connect, choose calendars,
// sync now, disconnect. Every action runs as the signed-in practice owner.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authorizeAppUserOAuth, disconnectAppUser, exchangeAppUserOAuthCode } from "../_shared/appUserConnector.ts";
import { deleteConnectionKeyForUser, getConnectionKeyForUser, saveConnectionKeyForUser } from "../_shared/appUserConnections.ts";
import { GOOGLE_CALENDAR_SCOPES } from "../_shared/appUserScopes.ts";
import {
  adminDb, CONNECTOR_ID, enqueueAllUpcoming, GATEWAY_BASE_URL, listCalendars, loadContext, markReconnect,
  processQueue, ReconnectRequired, stopWatches, syncUser,
} from "../_shared/googleCalendarSync.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), origin: z.string().url().max(200) }),
  z.object({ action: z.literal("complete"), code: z.string().min(8).max(2000) }),
  z.object({ action: z.literal("status"), withCalendars: z.boolean().optional() }),
  z.object({
    action: z.literal("settings"),
    destinationCalendarId: z.string().min(1).max(300).nullable(),
    availabilityCalendarIds: z.array(z.string().min(1).max(300)).max(30),
    isEnabled: z.boolean(),
  }),
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("flush") }),
  z.object({ action: z.literal("resolveIssue"), id: z.string().uuid() }),
  z.object({ action: z.literal("disconnect") }),
]);

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function allowedOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    const h = u.hostname;
    if (h === "localhost") return true;
    if (u.protocol !== "https:") return false;
    return h === "solo-bizz.com" || h === "www.solo-bizz.com" || h.endsWith(".lovable.app") || h.endsWith(".lovableproject.com") || h.endsWith(".lovable.dev");
  } catch { return false; }
}

async function statusPayload(db: ReturnType<typeof adminDb>, userId: string, withCalendars: boolean) {
  const { data: conn } = await db.from("google_calendar_connections").select("*").eq("user_id", userId).maybeSingle();
  if (!conn) return { connected: false };
  const [{ count: pending }, { data: issues }] = await Promise.all([
    db.from("google_calendar_sync_queue").select("id", { count: "exact", head: true }).eq("user_id", userId),
    db.from("google_calendar_issues").select("id, kind, source_type, source_id, created_at")
      .eq("user_id", userId).is("resolved_at", null).order("created_at", { ascending: false }).limit(30),
  ]);
  // Show when the affected meeting is, so the owner can find it. No client data.
  const ids = (issues ?? []).filter((i: any) => i.source_type === "appointment" && i.source_id).map((i: any) => i.source_id);
  const when = new Map<string, string>();
  if (ids.length) {
    const { data } = await db.from("appointments").select("id, scheduled_at").eq("user_id", userId).in("id", ids);
    for (const a of data ?? []) when.set(a.id, a.scheduled_at);
  }
  let calendars: Awaited<ReturnType<typeof listCalendars>> | null = null;
  let reconnectRequired = !!conn.reconnect_required;
  if (withCalendars && !reconnectRequired) {
    try {
      const key = await getConnectionKeyForUser(userId, CONNECTOR_ID);
      if (!key) reconnectRequired = true; else calendars = await listCalendars(key);
    } catch (e) {
      if (e instanceof ReconnectRequired) { await markReconnect(db, userId); reconnectRequired = true; }
      else throw e;
    }
  }
  return {
    connected: true,
    reconnectRequired,
    isEnabled: conn.is_enabled,
    status: reconnectRequired ? "reconnect_required" : conn.status,
    accountEmail: conn.google_account_email,
    destinationCalendarId: conn.destination_calendar_id,
    destinationCalendarName: conn.destination_calendar_name,
    availabilityCalendarIds: conn.availability_calendar_ids ?? [],
    lastSyncAt: conn.last_sync_at,
    hasError: conn.status === "error",
    pending: pending ?? 0,
    issues: (issues ?? []).map((i: any) => ({ id: i.id, kind: i.kind, createdAt: i.created_at, meetingAt: when.get(i.source_id) ?? null })),
    calendars,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: "Sign in required" }, 401);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const input = parsed.data;
    const db = adminDb();
    const userId = user.id;

    if (input.action === "start") {
      if (!allowedOrigin(input.origin)) return json({ error: "Origin not allowed" }, 400);
      const clientAPIKey = Deno.env.get("GOOGLE_CALENDAR_APP_USER_CONNECTOR_CLIENT_API_KEY");
      if (!clientAPIKey) return json({ error: "Google Calendar is not configured" }, 500);
      const { authorizationUrl } = await authorizeAppUserOAuth({
        gatewayBaseUrl: GATEWAY_BASE_URL, connectorId: CONNECTOR_ID, appUserId: userId, clientAPIKey,
        returnUrl: new URL("/oauth/google-calendar/return", input.origin).toString(),
        credentialsConfiguration: { scopes: GOOGLE_CALENDAR_SCOPES },
      });
      return json({ authorizationUrl });
    }

    if (input.action === "complete") {
      const { connectionAPIKey, connectorId } = await exchangeAppUserOAuthCode(GATEWAY_BASE_URL, input.code);
      if (connectorId !== CONNECTOR_ID) return json({ error: "Wrong connector" }, 400);
      await saveConnectionKeyForUser(userId, CONNECTOR_ID, connectionAPIKey);
      const calendars = await listCalendars(connectionAPIKey);
      const primary = calendars.find((c) => c.primary);
      const { data: existing } = await db.from("google_calendar_connections").select("user_id").eq("user_id", userId).maybeSingle();
      const now = new Date().toISOString();
      if (existing) {
        await db.from("google_calendar_connections").update({
          reconnect_required: false, status: "connected", last_error: null, google_account_email: primary?.id ?? null, updated_at: now,
        }).eq("user_id", userId);
        EdgeRuntime.waitUntil(syncUser(db, userId, { force: true }).catch((e) => console.error("[gcal] sync after reconnect", e)));
      } else {
        // Nothing is exported or imported until the owner picks calendars and saves.
        const { error } = await db.from("google_calendar_connections").insert({
          user_id: userId, is_enabled: true, status: "connected", google_account_email: primary?.id ?? null,
          destination_calendar_id: null, availability_calendar_ids: [],
        });
        if (error) throw new Error(error.message);
      }
      return json({ ok: true });
    }

    if (input.action === "status") return json(await statusPayload(db, userId, !!input.withCalendars));

    if (input.action === "resolveIssue") {
      await db.from("google_calendar_issues").update({ resolved_at: new Date().toISOString() }).eq("id", input.id).eq("user_id", userId);
      return json({ ok: true });
    }

    if (input.action === "flush") {
      const { data: conn } = await db.from("google_calendar_connections").select("is_enabled, reconnect_required").eq("user_id", userId).maybeSingle();
      if (!conn?.is_enabled || conn.reconnect_required) return json({ ok: true, processed: 0 });
      const r = await processQueue(db, { userId, budgetMs: 15_000 });
      return json({ ok: true, ...r });
    }

    if (input.action === "sync") {
      const result = await syncUser(db, userId, { force: true, budgetMs: 25_000 });
      return json({ result, status: await statusPayload(db, userId, false) });
    }

    if (input.action === "settings") {
      const ctx = await loadContext(db, userId).catch(async (e) => {
        if (e instanceof ReconnectRequired) { await markReconnect(db, userId); return null; }
        throw e;
      });
      if (!ctx) return json({ error: "Not connected", reconnectRequired: true }, 409);
      let calendars;
      try { calendars = await listCalendars(ctx.key); }
      catch (e) {
        if (e instanceof ReconnectRequired) { await markReconnect(db, userId); return json({ error: "Reconnect required", reconnectRequired: true }, 409); }
        throw e;
      }
      const byId = new Map(calendars.map((c) => [c.id, c]));
      const dest = input.destinationCalendarId ? byId.get(input.destinationCalendarId) : null;
      if (input.destinationCalendarId && (!dest || !dest.canWrite)) return json({ error: { destinationCalendarId: ["Calendar is not writable"] } }, 400);
      const availability = [...new Set(input.availabilityCalendarIds)];
      if (availability.some((id) => !byId.has(id))) return json({ error: { availabilityCalendarIds: ["Unknown calendar"] } }, 400);

      const changedDest = (ctx.conn.destination_calendar_id ?? null) !== (dest?.id ?? null);
      const turnedOn = input.isEnabled && !ctx.conn.is_enabled;
      const { error } = await db.from("google_calendar_connections").update({
        destination_calendar_id: dest?.id ?? null, destination_calendar_name: dest?.name ?? null,
        availability_calendar_ids: availability, is_enabled: input.isEnabled, updated_at: new Date().toISOString(),
      }).eq("user_id", userId);
      if (error) throw new Error(error.message);

      let queued = 0;
      if (input.isEnabled && dest && (changedDest || turnedOn)) queued = await enqueueAllUpcoming(db, userId);
      // Import busy time before answering, so the Calendar has it as soon as Save returns.
      // A long first import keeps running in the background and the app reloads again shortly.
      let syncCompleted = !input.isEnabled;
      if (input.isEnabled) {
        const run = syncUser(db, userId, { force: true, budgetMs: 90_000, importFirst: true })
          .then((r) => r.ok).catch((e) => { console.error("[gcal] sync after settings", e); return false; });
        EdgeRuntime.waitUntil(run);
        syncCompleted = await Promise.race([run, new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 25_000))]);
      }
      return json({ ok: true, queued, syncCompleted, status: await statusPayload(db, userId, false) });
    }

    // disconnect: stop syncing and remove imported busy time. Meetings stay untouched,
    // and nothing is deleted from Google (neither exported copies nor the user's own events).
    const key = await getConnectionKeyForUser(userId, CONNECTOR_ID);
    if (key) {
      try {
        const ctx = await loadContext(db, userId);
        if (ctx) await stopWatches(ctx);
      } catch (e) { console.warn("[gcal] stop channels on disconnect", (e as Error).message); }
      try { await disconnectAppUser({ gatewayBaseUrl: GATEWAY_BASE_URL, connectionAPIKey: key, connectorId: CONNECTOR_ID }); }
      catch (e) { console.warn("[gcal] gateway disconnect", (e as Error).message); }
    }
    for (const table of ["google_calendar_external_blocks", "google_calendar_sync_queue", "google_calendar_sync_state", "google_calendar_event_links", "google_calendar_issues", "google_calendar_connections"]) {
      const { error } = await db.from(table).delete().eq("user_id", userId);
      if (error) { console.error("[google-calendar] disconnect cleanup failed", table, error.code ?? ""); throw new Error("disconnect_failed"); }
    }
    await deleteConnectionKeyForUser(userId, CONNECTOR_ID);
    return json({ ok: true });
  } catch (e) {
    // Details stay in the server log; the caller only gets a short code.
    console.error("[google-calendar] failed", e);
    const code = String((e as Error)?.message ?? "");
    return json({ error: /^[a-z0-9_]{1,48}$/.test(code) ? code : "internal_error" }, 500);
  }
});
