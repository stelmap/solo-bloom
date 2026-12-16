import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { fetchAllPages } from "@/lib/fetchAllPages";
import { bookingFigures, isMissingFunction, publicVisits, type BookingRequestLite, type PublicVisits, type VisitStatRow, type VisitTotals } from "@/lib/publicPageStats";
import { PUBLIC_PAGE_TRACKING_READY } from "@/lib/publicPageTracking";

export type { PublicVisits };

/**
 * The owner's public page for one month ("YYYY-MM", UTC month): publication state, requests made
 * through the booking link (own rows only), and — once tracking is switched on — measured visits.
 * `visits` is null while visits are not measured; it is never reported as zero.
 */
export function usePublicPageMonth(month: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["public-page-month", user?.id, month, PUBLIC_PAGE_TRACKING_READY],
    enabled: !!user,
    queryFn: async () => {
      const [y, m] = month.split("-").map(Number);
      const from = `${month}-01T00:00:00Z`; const to = new Date(Date.UTC(y, m, 1)).toISOString();
      const cols = `id,status,client_id,appointment_id,created_at${PUBLIC_PAGE_TRACKING_READY ? ",origin" : ""}`;
      const requests = await fetchAllPages<BookingRequestLite>((a, b) =>
        (supabase as any).from("session_booking_requests").select(cols).gte("created_at", from).lt("created_at", to)
          .order("created_at", { ascending: true }).order("id", { ascending: true }).range(a, b));
      const ids = [...new Set(requests.filter((r) => r.status === "confirmed" && r.client_id).map((r) => r.client_id!))];
      const created = new Map<string, string>();
      for (let i = 0; i < ids.length; i += 100) {
        const { data, error } = await supabase.from("clients").select("id, created_at").in("id", ids.slice(i, i + 100));
        if (error) throw error;
        for (const c of data ?? []) created.set(c.id, c.created_at as string);
      }
      const { data: page, error: pageError } = await (supabase as any).from("therapist_public_profiles").select("is_published, slug").maybeSingle();
      if (pageError) throw pageError;

      let visits: PublicVisits | null = null;
      if (PUBLIC_PAGE_TRACKING_READY) {
        const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
        const { data, error } = await (supabase as any).rpc("get_my_public_page_stats", { p_from: `${month}-01`, p_to: last });
        if (error) throw error;
        // Exact unique visitors come from one totals row; until that function is installed only a lower bound is known.
        const exact = await (supabase as any).rpc("get_my_public_page_totals", { p_from: `${month}-01`, p_to: last });
        if (exact.error && !isMissingFunction(exact.error)) throw exact.error;
        const totals = exact.error ? null : (((Array.isArray(exact.data) ? exact.data[0] : exact.data) ?? null) as VisitTotals | null);
        visits = publicVisits((data ?? []) as VisitStatRow[], totals);
      }
      return {
        published: !!page?.is_published, slug: (page?.slug as string | null) ?? null, visits,
        all: bookingFigures(requests, created),
        byOrigin: PUBLIC_PAGE_TRACKING_READY ? { profile: bookingFigures(requests, created, "profile"), direct: bookingFigures(requests, created, "direct") } : null,
      };
    },
  });
}
