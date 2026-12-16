// Google Calendar push notifications. Google sends no body: the channel id and the
// secret token set when the channel was created identify and authenticate the sender.
import { adminDb, syncUser } from "../_shared/googleCalendarSync.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const channelId = req.headers.get("x-goog-channel-id") ?? "";
  const token = req.headers.get("x-goog-channel-token") ?? "";
  const state = req.headers.get("x-goog-resource-state") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(channelId) || !token) return new Response("Unauthorized", { status: 401 });

  const db = adminDb();
  const { data: row } = await db.from("google_calendar_sync_state")
    .select("user_id, google_calendar_id, channel_token_hash").eq("channel_id", channelId).maybeSingle();
  if (!row || !row.channel_token_hash || row.channel_token_hash !== await sha256(token)) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (state !== "sync") { // "sync" is only Google's confirmation that the channel exists
    EdgeRuntime.waitUntil(
      syncUser(db, row.user_id, { force: true, onlyCalendar: row.google_calendar_id, budgetMs: 5_000 })
        .catch((e) => console.error("[gcal-webhook] sync failed", e)),
    );
  }
  return new Response("ok", { status: 200 });
});
