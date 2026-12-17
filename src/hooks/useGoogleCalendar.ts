import { useEffect, useRef } from "react";
import { keepPreviousData, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { ExternalBlockRow } from "@/lib/googleCalendarBlocks";

export type GoogleCalendarOption = { id: string; name: string; primary: boolean; canWrite: boolean };
export type GoogleCalendarIssue = { id: string; kind: string; createdAt: string; meetingAt: string | null };
export type GoogleCalendarStatus = {
  connected: boolean;
  reconnectRequired?: boolean;
  isEnabled?: boolean;
  status?: string;
  accountEmail?: string | null;
  destinationCalendarId?: string | null;
  destinationCalendarName?: string | null;
  availabilityCalendarIds?: string[];
  lastSyncAt?: string | null;
  hasError?: boolean;
  pending?: number;
  issues?: GoogleCalendarIssue[];
  calendars?: GoogleCalendarOption[] | null;
};

export async function googleCalendarAction<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("google-calendar", { body });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.text().catch(() => "") : error.message;
    throw new Error(details || error.message);
  }
  return data as T;
}

export const GOOGLE_STATUS_KEY = "google-calendar-status";

export function useGoogleCalendarStatus() {
  const { user } = useAuth();
  return useQuery({
    queryKey: [GOOGLE_STATUS_KEY, user?.id],
    queryFn: () => googleCalendarAction<GoogleCalendarStatus>({ action: "status", withCalendars: true }),
    enabled: !!user,
    staleTime: 30_000,
  });
}

/** Lightweight owner-only read used on every page: is syncing switched on? */
function useGoogleConnectionRow() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["google-calendar-connection", user?.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("google_calendar_connections")
        .select("is_enabled, reconnect_required, destination_calendar_id").maybeSingle();
      if (error) throw error;
      return data as { is_enabled: boolean; reconnect_required: boolean; destination_calendar_id: string | null } | null;
    },
    enabled: !!user,
    staleTime: 5 * 60_000,
  });
}

export const GOOGLE_BLOCKS_KEY = "google-calendar-blocks";

/**
 * External busy time for the Calendar, for the given wall-clock window.
 * One self-contained read (is syncing on? then the blocks), so it never depends on another
 * query's cached answer; it reloads on every Calendar visit and once a minute while open.
 */
export function useGoogleExternalBlocks(range: { from: string; to: string }) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [GOOGLE_BLOCKS_KEY, user?.id, range.from, range.to],
    queryFn: async () => {
      const { data: conn, error: connError } = await (supabase as any).from("google_calendar_connections")
        .select("is_enabled").maybeSingle();
      if (connError) throw connError;
      if (!conn?.is_enabled) return [] as ExternalBlockRow[];
      const rows: ExternalBlockRow[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await (supabase as any).from("google_calendar_external_blocks")
          .select("id, wall_start, wall_end, is_all_day").gte("wall_end", range.from).lte("wall_start", range.to)
          .order("wall_start").order("id").range(from, from + 999);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return rows;
    },
    enabled: !!user,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
}

const GOOGLE_QUERY_KEYS = [GOOGLE_STATUS_KEY, "google-calendar-connection", GOOGLE_BLOCKS_KEY];
let followUpTimers: number[] = [];

/**
 * Reload everything that shows Google Calendar data now and, because the first import can
 * finish after the request returns, again shortly after. Timers live outside any page, so
 * they still fire after the owner leaves Settings.
 */
export async function refreshGoogleCalendarData(qc: QueryClient, opts: { followUp?: boolean } = {}) {
  const run = () => Promise.all(GOOGLE_QUERY_KEYS.map((key) => qc.invalidateQueries({ queryKey: [key] })));
  followUpTimers.forEach((id) => window.clearTimeout(id));
  followUpTimers = opts.followUp ? [5_000, 15_000, 30_000, 60_000, 120_000].map((ms) => window.setTimeout(() => { void run(); }, ms)) : [];
  await run();
}

/** After the owner changes meetings or unavailable time, send the queued changes to Google promptly. */
export function useGoogleCalendarFlush() {
  const qc = useQueryClient();
  const { data: conn } = useGoogleConnectionRow();
  const active = !!conn?.is_enabled && !conn?.reconnect_required && !!conn?.destination_calendar_id;
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!active) return;
    const schedule = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        // Background sync only: skip it when the sign-in has ended, so a signed-out page never calls the server.
        void supabase.auth.getSession()
          .then(({ data }) => {
            const expiresAt = data.session?.expires_at;
            if (!data.session || (expiresAt && expiresAt * 1000 <= Date.now())) return;
            return googleCalendarAction({ action: "flush" });
          })
          .catch(() => {});
      }, 4000);
    };
    const offMutations = qc.getMutationCache().subscribe((event) => {
      if (event.type === "updated" && event.mutation.state.status === "success") schedule();
    });
    const offQueries = qc.getQueryCache().subscribe((event) => {
      const key = event.query.queryKey?.[0];
      if (event.type === "updated" && event.action.type === "success" && (key === "appointments" || key === "days-off") && event.query.state.dataUpdateCount > 1) schedule();
    });
    return () => { offMutations(); offQueries(); window.clearTimeout(timer.current); };
  }, [active, qc]);
}

const CONNECTOR_ID = "google_calendar";

function waitForOAuthCompletion(popup: Window) {
  return new Promise<void>((resolve, reject) => {
    let poll: number | undefined;
    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      if (poll !== undefined) window.clearInterval(poll);
    };
    const onMessage = (event: MessageEvent) => {
      const type = event.data?.type;
      if (
        event.origin !== window.location.origin || event.source !== popup || event.data?.connectorId !== CONNECTOR_ID ||
        (type !== "appUserConnectorOAuthComplete" && type !== "appUserConnectorOAuthFailed")
      ) return;
      cleanup();
      if (type === "appUserConnectorOAuthComplete") { resolve(); return; }
      popup.close();
      reject(new Error(event.data?.reason ?? "OAuth connection failed."));
    };
    window.addEventListener("message", onMessage);
    poll = window.setInterval(() => {
      if (!popup.closed) return;
      cleanup();
      reject(new Error("closed"));
    }, 500);
  });
}

/** Must be called directly from a click handler so the pop-up is not blocked. */
export async function connectGoogleCalendar() {
  const popup = window.open("", "lovable-oauth", "width=600,height=720");
  if (!popup) throw new Error("popup_blocked");
  try {
    const data = await googleCalendarAction<{ authorizationUrl: string }>({ action: "start", origin: window.location.origin });
    const completion = waitForOAuthCompletion(popup);
    popup.location.href = data.authorizationUrl;
    await completion;
  } catch (error) {
    popup.close();
    throw error;
  }
}
