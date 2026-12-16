/** FIN-UX-03 — requests that came through the public booking link. Pure counting, no money rules. */
export interface BookingRequestLite { id: string; status: string; client_id: string | null; appointment_id: string | null; created_at: string; origin?: string | null }
export interface BookingFigures { requests: number; waiting: number; cancelled: number; confirmedMeetings: number; confirmedClients: number; newClients: number; existingClients: number }
/**
 * Requests made in the period. A client is "new" when the client card did not exist before
 * that client's first request in the period; waiting and cancelled requests are counted apart.
 */
export function bookingFigures(requests: BookingRequestLite[], clientCreatedAt: Map<string, string>, origin?: "profile" | "direct"): BookingFigures {
  const rows = origin ? requests.filter((r) => r.origin === origin) : requests;
  const confirmed = rows.filter((r) => r.status === "confirmed" && r.client_id);
  const first = new Map<string, string>();
  for (const r of confirmed) { const at = first.get(r.client_id!); if (!at || r.created_at < at) first.set(r.client_id!, r.created_at); }
  let fresh = 0;
  for (const [id, at] of first) { const made = clientCreatedAt.get(id); if (made && made >= at) fresh++; }
  return {
    requests: rows.length,
    waiting: rows.filter((r) => r.status === "pending" || r.status === "needs_linking").length,
    cancelled: rows.filter((r) => r.status.startsWith("cancelled") || r.status === "declined").length,
    confirmedMeetings: confirmed.length, confirmedClients: first.size, newClients: fresh, existingClients: first.size - fresh,
  };
}

/* ── Measured visits (CRIT-FIX-01 / BUG-06) ──────────────────────── */
export interface VisitStatRow { origin?: string; event_type: string; visitors: number; views: number; first_day: string | null }
/** One row from get_my_public_page_totals: each practice-scoped anonymous browser key counted once. */
export interface VisitTotals { visitors: number; views: number; click_visitors: number; first_day: string | null }
export interface PublicVisits { visitors: number; /** false = only a lower bound is known */ visitorsExact: boolean; views: number; clicks: number; firstDay: string | null }
const PAGE_VIEWS = new Set(["profile_view", "booking_page_view"]);
/**
 * The per-page rows list the same browser once per page and origin, so they are never added up
 * into "visitors". With the totals row the figure is exact; without it (function not installed
 * yet) the largest single group is shown as a lower bound. Page views and clicks are unchanged.
 */
export function publicVisits(rows: VisitStatRow[], totals: VisitTotals | null): PublicVisits {
  const n = (v: unknown) => Number(v) || 0;
  const pages = rows.filter((r) => PAGE_VIEWS.has(r.event_type));
  const views = pages.reduce((s, r) => s + n(r.views), 0);
  const clickRows = rows.filter((r) => r.event_type === "booking_click");
  const firstDay = totals?.first_day ?? rows[0]?.first_day ?? null;
  if (totals) return { visitors: n(totals.visitors), visitorsExact: true, views, clicks: n(totals.click_visitors), firstDay };
  return { visitors: pages.reduce((m, r) => Math.max(m, n(r.visitors)), 0), visitorsExact: pages.length <= 1, views, clicks: clickRows.reduce((s, r) => s + n(r.visitors), 0), firstDay };
}
/** The data API answers PGRST202 (HTTP 404) when a database function is not installed. */
export function isMissingFunction(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  return !!error && (error.code === "PGRST202" || /could not find the function/i.test(error.message ?? ""));
}
