import { supabase } from "@/integrations/supabase/client";
import type { BookingRequestRow } from "@/hooks/useBookingInbox";
import { emailFailure, readEmailOutcome } from "@/lib/emailOutcome";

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

const fail = (code: ConfirmationEmailFailure, detail?: unknown): ConfirmationEmailResult =>
  emailFailure(code as any, detail) as ConfirmationEmailResult;

/**
 * Turns the function reply into a result with the shared reader (only an
 * explicit `sent: true` counts as sent), keeping this path's stored codes.
 */
export async function readConfirmationOutcome(reply: { data?: any; error?: any }): Promise<ConfirmationEmailResult> {
  // `too_old` is what the earlier server version answered to an owner whose
  // sign-in it could not verify.
  const r = await readEmailOutcome(reply, { authCodes: ["owner_auth_required", "too_old"] });
  if (r.ok === true) return r;
  const detail = r.error.includes(":") ? r.error.slice(r.error.indexOf(":") + 1) : undefined;
  const numeric = detail && /^\d+$/.test(detail) ? Number(detail) : detail;
  if (r.code === "not_allowed") return fail("not_owner");
  if (r.code === "refused") return fail("server_error", numeric);
  if (r.code === "no_recipient") return fail("skipped", "no_email");
  if (r.code === "no_meeting") return fail("skipped", "no_appointment");
  return fail(r.code, numeric);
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
