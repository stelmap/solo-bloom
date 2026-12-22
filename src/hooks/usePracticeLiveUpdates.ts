import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export const LIVE_TABLES = ["appointments", "session_booking_requests", "group_sessions", "income"] as const;

export function usePracticeLiveUpdates() {
  const { user } = useAuth();
  const qc = useQueryClient();
  useEffect(() => {
    if (!user?.id) return;
    const refresh = () => {
      for (const key of ["appointments", "client-appointments", "dashboard-stats", "booking-requests", "booking-requests-count", "income", "income-all", "expected-payments", "invoices", "group-sessions", "group-attendance", "group-all-attendance", "group-session-payments-all"])
        void qc.invalidateQueries({ queryKey: [key] });
    };
    // One channel per table: the server refuses a whole channel when any one of its tables is not
    // enabled for live updates, which would silence new meetings and booking requests as well.
    const channels = LIVE_TABLES.map((table) =>
      supabase.channel(`practice-live:${table}:${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table, filter: `user_id=eq.${user.id}` }, refresh)
        .subscribe());
    return () => { for (const channel of channels) void supabase.removeChannel(channel); };
  }, [user?.id, qc]);
}