import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAllExpenses, useAllIncome, useAppointments, useClients, useExpectedPayments, useProfile } from "@/hooks/useData";
import { useLanguage } from "@/i18n/LanguageContext";
import { growthLang } from "@/i18n/growthText";
import { practiceClock } from "@/lib/calendarClock";
import { fetchAllPages } from "@/lib/fetchAllPages";
import { catalog, readStoredGrowth, type StoredGrowth } from "@/lib/growth";
import { buildGrowthFacts, type PublicFacts } from "@/lib/growthFacts";
import type { BookingRequestLite } from "@/lib/publicPageStats";

/** Public page facts for achievements: owner-scoped reads only; a part that fails stays "not measured". */
function useGrowthPublic(today: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["growth-public", user?.id, today],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<PublicFacts> => {
      const page = await (supabase as any).from("therapist_public_profiles").select("is_published, published_at").maybeSingle();
      const stats = await (supabase as any).rpc("get_my_public_page_stats", { p_from: "2000-01-01", p_to: today });
      let requests: BookingRequestLite[] | null = null;
      try {
        requests = await fetchAllPages<BookingRequestLite>((a, b) => (supabase as any).from("session_booking_requests")
          .select("id,status,client_id,appointment_id,created_at,origin").order("created_at", { ascending: true }).order("id", { ascending: true }).range(a, b));
      } catch { requests = null; }
      return {
        published: !page.error && !!page.data?.is_published,
        publishedOn: page.data?.published_at ? String(page.data.published_at).slice(0, 10) : null,
        stats: stats.error ? null : ((stats.data ?? []) as PublicFacts["stats"]),
        requests,
      };
    },
  });
}

/**
 * Achievements of the signed-in practice, derived on every load from the same rows the finance
 * and client screens use. Nothing is stored here; `stored` is only what was already celebrated.
 */
export function useGrowth() {
  const { user } = useAuth();
  const { lang: appLang } = useLanguage();
  const lang = growthLang(appLang);
  const profileQ = useProfile();
  const incomeQ = useAllIncome(); const expensesQ = useAllExpenses(); const apptsQ = useAppointments(); const debtsQ = useExpectedPayments(); const clientsQ = useClients();
  const today = practiceClock((profileQ.data as any)?.timezone).dateKey;
  const pubQ = useGrowthPublic(today);

  const loading = profileQ.isLoading || incomeQ.isLoading || expensesQ.isLoading || apptsQ.isLoading || debtsQ.isLoading || clientsQ.isLoading || pubQ.isLoading;
  const error = profileQ.error || incomeQ.error || expensesQ.error || apptsQ.error || debtsQ.error || clientsQ.error;
  const ready = !!user && !loading && !error && !!profileQ.data;

  const facts = useMemo(() => (ready ? buildGrowthFacts({
    today, income: (incomeQ.data ?? []) as any[], expenses: (expensesQ.data ?? []) as any[], appointments: (apptsQ.data ?? []) as any[],
    debts: (debtsQ.data ?? []) as any[], clients: (clientsQ.data ?? []) as any[], pub: pubQ.data ?? null,
  }) : null), [ready, today, incomeQ.data, expensesQ.data, apptsQ.data, debtsQ.data, clientsQ.data, pubQ.data]);
  const items = useMemo(() => (facts ? catalog(facts) : []), [facts]);
  const raw = (profileQ.data as any)?.onboarding_state?.growth;
  const stored: StoredGrowth | null = useMemo(() => (raw === undefined ? null : readStoredGrowth(raw)), [raw]);

  return { userId: user?.id ?? null, lang, today, ready, loading, error: !!error, facts, items, stored, off: !!stored?.off };
}
