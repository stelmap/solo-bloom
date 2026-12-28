// Decision logic for the booking confirmation email, kept free of network
// imports so it can be exercised in isolation with stand-in adapters.
import { canTriggerBookingConfirmation } from './trigger-access.ts'
import { formatSlot, googleCalendarUrl, isLang } from '../_shared/meeting-email-context.ts'

export interface BookingRequest {
  id: string; user_id: string; email: string | null; status: string
  created_at: string; requested_slot_at: string; duration_minutes?: number | null
  appointment_id?: string | null
}
export type SendResult = { sent: true } | { sent: false; reason: string }
export interface Deps {
  now(): number
  /** Diagnostics only: never pass recipients, names, tokens or provider messages. */
  log(line: string): void
  getRequest(id: string): Promise<{ row: BookingRequest | null; failed?: boolean }>
  /** Server-side verification of the caller's sign-in; never trusts the token payload. */
  verifyUser(token: string): Promise<{ userId?: string; errorCode?: string }>
  ownerLanguage(ownerId: string): Promise<unknown>
  ownerContext(ownerId: string, lang: string): Promise<{ specialistName?: string; timezone?: string; duration: number }>
  send(template: string, to: string, options: { idempotencyKey: string; templateData: Record<string, unknown> }): Promise<SendResult>
}
export interface Outcome { status: number; body: Record<string, unknown> }

const SAFE_CODE = /^[a-z0-9_]{1,48}$/
const safeCode = (v: unknown) => (typeof v === 'string' && SAFE_CODE.test(v) ? v : undefined)

/** Provider and runtime failures reduced to codes; raw messages can carry addresses. */
export function describeFailure(e: unknown): Outcome {
  const err = e as { code?: unknown; status?: unknown; name?: unknown }
  const status = Number.isInteger(err?.status) ? (err.status as number) : undefined
  const code = safeCode(err?.code)
  if (code || status) return { status: 502, body: { error: 'send_failed', ...(code ? { code } : {}), ...(status ? { providerStatus: status } : {}) } }
  return { status: 500, body: { error: 'internal_error' } }
}

export async function handleConfirmation(deps: Deps, authHeader: string | null, body: any): Promise<Outcome> {
  const tag = '[send-booking-confirmation-email]'
  try {
    const requestId = typeof body?.requestId === 'string' && /^[0-9a-f-]{36}$/i.test(body.requestId) ? body.requestId : null
    if (!requestId) return { status: 400, body: { error: 'requestId is required' } }

    const { row: request, failed } = await deps.getRequest(requestId)
    if (failed) { deps.log(`${tag} lookup_failed`); return { status: 400, body: { error: 'lookup_failed' } } }
    if (!request?.email) return { status: 404, body: { error: 'booking_request_not_found' } }

    // Manual approval/retry may happen much later. Verify the caller with Auth,
    // never trust a caller-supplied owner ID or an unverified JWT payload.
    let verifiedUserId: string | undefined
    let authError: string | undefined
    if (authHeader?.startsWith('Bearer ')) {
      const v = await deps.verifyUser(authHeader.slice(7))
      verifiedUserId = v.userId
      authError = v.userId ? undefined : safeCode(v.errorCode) ?? 'unverified'
    }
    // Public auto-confirmation retains its short window; stored recipients,
    // permitted statuses and the delivery idempotency key remain unchanged.
    if (!canTriggerBookingConfirmation(request, verifiedUserId, deps.now(), body?.email)) {
      // The public page always supplies its proof email; keep its answer as it was.
      if (typeof body?.email === 'string' && body.email) {
        deps.log(`${tag} refused reason=public_window_or_proof`)
        return { status: 409, body: { error: 'too_old' } }
      }
      if (verifiedUserId) {
        deps.log(`${tag} refused reason=not_owner`)
        return { status: 403, body: { error: 'not_owner' } }
      }
      // A signed-in owner whose sign-in could not be verified (expired or ended
      // elsewhere) must sign in again; nothing is sent on an unverified claim.
      deps.log(`${tag} refused reason=owner_auth_required auth=${authError ?? 'no_bearer'}`)
      return { status: 401, body: { error: 'owner_auth_required' } }
    }
    if (!['pending', 'confirmed', 'needs_linking'].includes(request.status)) return { status: 200, body: { skipped: 'status' } }

    // A confirmation promises a meeting. A request marked confirmed with no
    // meeting behind it (automatic mode, practice without a service) gets none.
    if (request.status === 'confirmed' && !request.appointment_id) {
      deps.log(`${tag} not_sent reason=no_appointment`)
      return { status: 200, body: { sent: false, reason: 'no_appointment' } }
    }

    const ownerLang = await deps.ownerLanguage(request.user_id)
    const reqLang = isLang(body?.language) ? body.language : (isLang(ownerLang) ? ownerLang : 'en')
    const ctx = await deps.ownerContext(request.user_id, reqLang)
    const when = formatSlot(request.requested_slot_at, reqLang)

    // Unconfirmed requests get the "request received" email; confirmed ones the confirmation.
    const isConfirmed = request.status === 'confirmed'
    const result = await deps.send(isConfirmed ? 'booking-confirmation' : 'booking-request-received', request.email, {
      idempotencyKey: isConfirmed ? `booking-confirm-${request.id}` : `booking-received-${request.id}`,
      templateData: {
        specialistName: ctx.specialistName,
        ...when,
        timezone: ctx.timezone,
        calendarUrl: isConfirmed
          ? googleCalendarUrl(request.requested_slot_at, request.duration_minutes || ctx.duration, ctx.specialistName ? `Solo .Bizz — ${ctx.specialistName}` : 'Solo .Bizz', ctx.timezone)
          : undefined,
        language: reqLang,
      },
    })
    if (result.sent === true) return { status: 200, body: { sent: true } }
    const reason = safeCode(result.reason) ?? 'unknown'
    deps.log(`${tag} not_sent reason=${reason}`)
    return { status: 200, body: { sent: false, reason } }
  } catch (e) {
    const out = describeFailure(e)
    deps.log(`${tag} failed error=${out.body.error} code=${out.body.code ?? '-'} provider_status=${out.body.providerStatus ?? '-'} type=${safeCode(String((e as Error)?.name ?? '').toLowerCase()) ?? 'error'}`)
    return out
  }
}
