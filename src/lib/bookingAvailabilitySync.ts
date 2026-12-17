import { supabase } from "@/integrations/supabase/client";
import { bookingSharedSettings, validBookingBreak, validBookingDuration } from "@/lib/bookingDuration";

// working_schedule.day_of_week: 1=Mon..7=Sun
// booking_availability.weekday: 0=Sun..6=Sat
export const dowToWeekday = (dow: number) => (dow === 7 ? 0 : dow);

export type ScheduleDay = {
  day_of_week: number;
  is_working: boolean;
  start_time: string;
  end_time: string;
};

const t = (s: string) => (s && s.length === 5 ? `${s}:00` : s);

/** The saved Calendar Settings default duration, read fresh so a save never relies on a stale copy. */
async function savedDefaultDuration(userId: string): Promise<number | null> {
  const { data, error } = await supabase.from("profiles").select("default_duration").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return validBookingDuration((data as any)?.default_duration);
}

/**
 * Brings the duration stored with the booking availability rows in line with the
 * Calendar Settings default. Touches that one value only: hours, weekdays, intervals,
 * notice, horizon and the break stay exactly as saved. Does nothing when already equal.
 */
export async function syncBookingDuration(userId: string, defaultDuration?: number | null): Promise<boolean> {
  const duration = validBookingDuration(defaultDuration) ?? (await savedDefaultDuration(userId));
  if (!duration) return false;
  const { data: stale, error: readError } = await supabase
    .from("booking_availability").select("id").eq("user_id", userId).neq("session_duration_minutes", duration).limit(1);
  if (readError) throw readError;
  if (!stale || stale.length === 0) return false;
  const { error } = await supabase
    .from("booking_availability").update({ session_duration_minutes: duration } as any)
    .eq("user_id", userId).neq("session_duration_minutes", duration);
  if (error) throw error;
  return true;
}

/**
 * Saves a break the owner changed to every availability row of the practice. Touches that
 * one value only. "none" means there are no rows to carry it yet (first setup).
 * A write that changes no row is reported as an error, never as success.
 */
export async function syncBookingBreak(userId: string, breakMinutes: number): Promise<"changed" | "same" | "none"> {
  const minutes = validBookingBreak(breakMinutes);
  if (minutes === null) throw new Error("INVALID_BREAK");
  const { data: rows, error: readError } = await supabase
    .from("booking_availability").select("id, buffer_minutes").eq("user_id", userId);
  if (readError) throw readError;
  if (!rows || rows.length === 0) return "none";
  if ((rows as any[]).every((r) => r.buffer_minutes === minutes)) return "same";
  const { data: written, error } = await supabase
    .from("booking_availability").update({ buffer_minutes: minutes } as any)
    .eq("user_id", userId).neq("buffer_minutes", minutes).select("id");
  if (error) throw error;
  if (!written || written.length === 0) throw new Error("SESSION_EXPIRED");
  return "changed";
}

export async function syncBookingAvailabilityFromSchedule(
  userId: string,
  schedule: ScheduleDay[],
  defaultDuration?: number | null,
  /** Only when the owner changed the break in the same save; otherwise the saved one is kept. */
  breakMinutes?: number | null,
) {
  // Make sure the session is still valid and belongs to this user, otherwise
  // row-level security would silently reject the writes below.
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!auth?.user || auth.user.id !== userId) {
    throw new Error("SESSION_EXPIRED");
  }

  const { data: existing, error: readError } = await supabase
    .from("booking_availability")
    .select("*")
    .eq("user_id", userId);
  if (readError) throw readError;

  const first = (existing && (existing as any[])[0]) as any | undefined;
  const profileDuration = validBookingDuration(defaultDuration) ?? (await savedDefaultDuration(userId));
  const shared = {
    ...bookingSharedSettings(first, profileDuration),
    ...(validBookingBreak(breakMinutes) !== null ? { buffer_minutes: validBookingBreak(breakMinutes) as number } : {}),
    min_notice_hours: first?.min_notice_hours ?? 24,
    max_horizon_days: first?.max_horizon_days ?? 30,
  };

  const rows = schedule.map((day) => ({
    user_id: userId,
    weekday: dowToWeekday(day.day_of_week),
    is_enabled: day.is_working,
    start_time: t(day.start_time),
    end_time: t(day.end_time),
    sort_order: 0,
    ...shared,
  }));

  // Delete the old rows FIRST: they share (user_id, weekday, sort_order) with
  // the new ones, which collides with the unique index, and their intervals
  // trip the "intervals overlap for this weekday" trigger.
  const staleIds = ((existing as any[]) ?? []).map((r) => r.id).filter(Boolean);
  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("booking_availability")
      .delete()
      .eq("user_id", userId)
      .in("id", staleIds);
    if (deleteError) throw deleteError;
  }

  if (rows.length > 0) {
    const { error: insertError } = await supabase
      .from("booking_availability")
      .insert(rows as any);
    if (insertError) throw insertError;
  }
}

const INHERIT_KEY = (uid: string) => `bk_inherit_schedule:${uid}`;

export function getInheritFlag(uid: string | undefined): boolean {
  if (!uid || typeof window === "undefined") return true;
  const v = window.localStorage.getItem(INHERIT_KEY(uid));
  return v === null ? true : v === "1";
}

export function setInheritFlag(uid: string, on: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(INHERIT_KEY(uid), on ? "1" : "0");
}
