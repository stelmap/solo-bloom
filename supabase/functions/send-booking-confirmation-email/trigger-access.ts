/** Only a server-verified request owner may bypass the public trigger window. */
export function canTriggerBookingConfirmation(
  request: { user_id: string; created_at: string; email?: string | null },
  verifiedUserId: string | undefined,
  now = Date.now(),
  proofEmail?: unknown,
): boolean {
  if (verifiedUserId === request.user_id) return true;
  // Anonymous callers must prove they submitted the request with its email.
  if (!emailMatches(request.email, proofEmail)) return false;
  const age = now - new Date(request.created_at).getTime();
  return Number.isFinite(age) && age >= 0 && age <= 10 * 60 * 1000;
}

export function emailMatches(stored: unknown, supplied: unknown): boolean {
  return typeof stored === 'string' && typeof supplied === 'string' && stored.length > 0
    && stored.trim().toLowerCase() === supplied.trim().toLowerCase();
}
