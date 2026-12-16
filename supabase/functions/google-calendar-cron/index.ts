// Periodic fallback (every 15 minutes): export anything still queued and re-check
// every connected practice. Called only by the managed scheduler.
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { adminDb, processQueue, syncUser } from "../_shared/googleCalendarSync.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

Deno.serve((req) => {
  const denied = authenticateCronRequest(req);
  if (denied) return denied;

  const run = (async () => {
    const db = adminDb();
    const deadline = Date.now() + 100_000;
    const queue = await processQueue(db, { budgetMs: 45_000 });
    const { data: conns } = await db.from("google_calendar_connections").select("user_id")
      .eq("is_enabled", true).eq("reconnect_required", false).order("last_sync_at", { ascending: true, nullsFirst: true }).limit(500);
    let synced = 0;
    for (const c of conns ?? []) {
      if (Date.now() > deadline) break;
      await syncUser(db, c.user_id, { budgetMs: 5_000 });
      synced++;
    }
    console.log(`[gcal-cron] exported=${queue.processed} failed=${queue.failed} practices=${synced}/${conns?.length ?? 0}`);
  })().catch((e) => console.error("[gcal-cron] failed", e));

  EdgeRuntime.waitUntil(run);
  return new Response(JSON.stringify({ accepted: true }), { status: 202, headers: { "Content-Type": "application/json" } });
});
