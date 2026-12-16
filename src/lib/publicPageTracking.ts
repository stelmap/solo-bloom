/**
 * FIN-UX-03 — minimal, consent-based counting of public page visits for the practice owner.
 * Sends only: the booking key, an event name, "profile" or "direct", and a random browser key
 * that exists only after the visitor accepted analytics. No name, email, IP or page content.
 *
 * The database side is migrations 0046 (public_page_events) and 0047 (booking request origin),
 * applied 16 Dec 2026; PUBLIC_PAGE_TRACKING_READY is the single switch for every call below.
 */
import { supabase } from "@/integrations/supabase/client";
import { getConsent, onConsentChange } from "@/lib/consent";

export const PUBLIC_PAGE_TRACKING_READY = true;

export type PublicPageEvent = "profile_view" | "booking_click" | "booking_page_view";
export type PublicOrigin = "profile" | "direct";
const KEY = "pp_visitor_v1";
const PROD_HOSTS = new Set(["solo-bizz.com", "www.solo-bizz.com"]);

export const originFromParam = (v: string | null | undefined): PublicOrigin => (v === "profile" ? "profile" : "direct");

/** Why an event would not be sent; null = it may be sent. Exported for tests. */
export function trackingBlock(opts: { ready: boolean; host: string; analyticsConsent: boolean }): "not_ready" | "not_production" | "no_consent" | null {
  if (!opts.ready) return "not_ready";
  if (!PROD_HOSTS.has(opts.host)) return "not_production";
  if (!opts.analyticsConsent) return "no_consent";
  return null;
}

function visitorKey(): string | null {
  try {
    let k = localStorage.getItem(KEY);
    if (!k) {
      const b = new Uint8Array(16); crypto.getRandomValues(b);
      k = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(KEY, k);
    }
    return k;
  } catch { return null; }
}

// Withdrawing analytics consent removes the browser key.
if (typeof window !== "undefined") {
  onConsentChange((c) => { if (!c?.analytics) { try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ } } });
}

export function recordPublicPageEvent(bookingKey: string, event: PublicPageEvent, origin: PublicOrigin, ready = PUBLIC_PAGE_TRACKING_READY): void {
  if (typeof window === "undefined" || !bookingKey) return;
  if (trackingBlock({ ready, host: window.location.hostname, analyticsConsent: !!getConsent()?.analytics })) return;
  const visitor = visitorKey();
  if (!visitor) return;
  void (supabase as any).rpc("public_record_page_event", { p_key: bookingKey, p_event: event, p_origin: origin, p_visitor: visitor }).then(() => undefined, () => undefined);
}

/** Origin of a request just made: a label only, no browser key, so it needs no stored identifier. */
export function recordBookingOrigin(requestId: string | null | undefined, origin: PublicOrigin, ready = PUBLIC_PAGE_TRACKING_READY): void {
  if (typeof window === "undefined" || !requestId || !ready || !PROD_HOSTS.has(window.location.hostname)) return;
  void (supabase as any).rpc("public_set_booking_origin", { p_request_id: requestId, p_origin: origin }).then(() => undefined, () => undefined);
}
