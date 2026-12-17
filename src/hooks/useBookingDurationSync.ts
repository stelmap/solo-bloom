import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useData";
import { useDemoMode } from "@/hooks/useDemoWorkspace";
import { syncBookingDuration } from "@/lib/bookingAvailabilitySync";
import { validBookingDuration } from "@/lib/bookingDuration";

/**
 * Once per sign-in and per saved default duration: if the booking availability rows still
 * carry an older duration, bring that one value in line with Calendar Settings, so the owner
 * never has to resave the booking link. Reads first and writes only when a row differs.
 */
export function useBookingDurationSync() {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { isDemoMode } = useDemoMode();
  const qc = useQueryClient();
  const done = useRef<string>("");
  const duration = validBookingDuration((profile as any)?.default_duration);

  useEffect(() => {
    if (!user?.id || !duration || isDemoMode) return;
    const key = `${user.id}:${duration}`;
    if (done.current === key) return;
    done.current = key;
    syncBookingDuration(user.id, duration)
      .then((changed) => {
        if (!changed) return;
        qc.invalidateQueries({ queryKey: ["booking_availability", user.id] });
        qc.invalidateQueries({ queryKey: ["booking-availability-rules", user.id] });
      })
      .catch(() => { done.current = ""; });
  }, [user?.id, duration, isDemoMode, qc]);
}
