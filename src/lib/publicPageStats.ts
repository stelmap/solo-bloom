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
