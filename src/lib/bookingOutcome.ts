/** What the public booking page may tell the client after a request is saved (REQ-VIS-01). */
export interface BookingReply { status?: unknown; requires_approval?: unknown }

/**
 * "Confirmed" is shown only when the server stored the request as confirmed.
 * A link in automatic mode still leaves a new person's request waiting for the
 * specialist, so the link's mode alone never counts as a confirmation.
 */
export function bookingNeedsApproval(row: BookingReply | null | undefined): boolean {
  if (!row || typeof row.status !== "string") return true;
  return row.status !== "confirmed";
}

/** The email function refused to confirm because no meeting exists for the request. */
export function confirmationLacksMeeting(reply: unknown): boolean {
  const r = reply as { sent?: unknown; reason?: unknown } | null | undefined;
  return !!r && r.sent === false && r.reason === "no_appointment";
}
