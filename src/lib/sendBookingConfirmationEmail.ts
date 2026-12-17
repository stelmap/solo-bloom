import { supabase } from "@/integrations/supabase/client";
import type { BookingRequestRow } from "@/hooks/useBookingInbox";

interface SendArgs {
  req: BookingRequestRow;
  profile?: any;
  services?: any[];
  serviceId?: string;
}

/** Why a confirmation email was not sent; stored and shown instead of raw server text. */
export type ConfirmationEmailFailure =
  | "sign_in_required"
  | "not_owner"
  | "not_found"
  | "suppressed"
  | "skipped"
  | "provider_rejected"
  | "server_error"
  | "network"
  | "unexpected_response";

export type ConfirmationEmailResult =
  | { ok: true }
  | { ok: false; code: ConfirmationEmailFailure; error: string };

const SAFE = /^[a-z0-9_]{1,48}$/;
const fail = (code: ConfirmationEmailFailure, detail?: unknown): ConfirmationEmailResult => {
  const extra = typeof detail === "number" ? String(detail) : typeof detail === "string" && SAFE.test(detail) ? detail : "";
  return { ok: false, code, error: extra ? `${code}:${extra}` : code };
};

/**
 * Turns the function reply into a result. Only an explicit `sent: true` counts
 * as sent: a skipped status, a suppressed recipient or an unreadable reply are
 * failures, and a non-2xx reply is read for its code rather than discarded.
 */
export async function readConfirmationOutcome(reply: { data?: any; error?: any }): Promise<ConfirmationEmailResult> {
  const { data, error } = reply;
  if (!error) {
    if (data?.sent === true) return { ok: true };
    if (data?.sent === false) return fail("suppressed", data.reason);
    if (data?.skipped) return fail("skipped", data.skipped);
    return fail("unexpected_response");
  }
  const res = error?.context;
  if (!res || typeof res.status !== "number") return fail("network");
  let body: any = null;
  try {
    body = typeof res.clone === "function" ? await res.clone().json() : await res.json();
  } catch {
    body = null;
  }
  const status: number = res.status;
  const code = typeof body?.error === "string" ? body.error : "";
  // `too_old` is what the earlier server version answered to an owner whose
  // sign-in it could not verify.
  if (status === 401 || code === "owner_auth_required" || code === "too_old") return fail("sign_in_required");
  if (status === 403) return fail("not_owner");
  if (status === 404) return fail("not_found");
  if (code === "send_failed") return fail("provider_rejected", body?.code ?? body?.providerStatus);
  return fail("server_error", status);
}

/**
 * Send the booking-confirmation transactional email for a manually-confirmed
 * booking request and persist delivery status on the request row.
 *
 * Shared by the booking inbox panel, the full Booking Inbox page, and the
 * dashboard quick-confirm action so every manual-approval path delivers an
 * email to the client. The booking itself is never touched here.
 */
export async function sendBookingConfirmationEmail({
  req,
  profile,
  services = [],
  serviceId,
}: SendArgs): Promise<ConfirmationEmailResult> {
  let result: ConfirmationEmailResult;
  try {
    const slot = new Date(req.requested_slot_at);
    const lang = (profile as any)?.language || "en";
    // Slots are stored as wall-clock times labelled UTC — format in UTC so the
    // client is told exactly the time they picked on the booking page.
    const dateFmt = slot.toLocaleDateString(lang, {
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    });
    const timeFmt = slot.toLocaleTimeString(lang, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    });
    const specialistName =
      (profile as any)?.business_name ||
      (profile as any)?.full_name ||
      "your specialist";
    const serviceName =
      (services as any[]).find((s) => s.id === serviceId)?.name || undefined;
    const clientName =
      `${req.first_name}${req.last_name ? " " + req.last_name : ""}`.trim() ||
      "Client";

    const invoke = () =>
      supabase.functions.invoke("send-booking-confirmation-email", {
        body: {
          // Recipient is resolved server-side from this request row.
          requestId: req.id,
          clientName,
          specialistName,
          sessionDate: dateFmt,
          sessionTime: timeFmt,
          serviceName,
          language: lang,
        },
      });

    result = await readConfirmationOutcome(await invoke());
    if (result.ok === false && result.code === "sign_in_required") {
      // The sign-in may have ended elsewhere while this tab kept an old token.
      // Renew it once; the server still verifies the owner on the second try.
      const { data: renewed, error: renewError } = await supabase.auth.refreshSession();
      if (!renewError && renewed?.session?.access_token) {
        result = await readConfirmationOutcome(await invoke());
      }
    }
    if (result.ok === false) console.warn("booking-confirmation email not sent:", result.error);
  } catch {
    console.warn("booking-confirmation email not sent: network");
    result = fail("network");
  }

  // Persist delivery status on the request row so the inbox can show it
  // later and the therapist can resend if it failed.
  try {
    await (supabase as any)
      .from("session_booking_requests")
      .update({
        confirmation_email_status: result.ok ? "sent" : "failed",
        confirmation_email_sent_at: result.ok
          ? new Date().toISOString()
          : null,
        confirmation_email_error: result.ok === false ? result.error : null,
      })
      .eq("id", req.id);
  } catch (e) {
    console.warn("Could not persist email status", e);
  }

  return result;
}

/** Owner-facing explanation for a stored or returned failure, when one helps. */
export function confirmationEmailReason(
  t: (key: string) => string,
  error: string | null | undefined,
): string | undefined {
  const code = (error ?? "").split(":")[0];
  if (code === "sign_in_required") return t("bookingInbox.emailReasonSignIn");
  if (code === "suppressed") return t("bookingInbox.emailReasonSuppressed");
  if (code === "skipped") return t("bookingInbox.emailReasonSkipped");
  return undefined;
}
