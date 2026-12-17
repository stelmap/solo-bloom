// Decision logic for the "request not confirmed" email (network-free; see index.ts).
import { deliver, internalFailure, isUuid, type Log, type Outcome, type Send } from '../_shared/email-notice.ts'
import { formatSlot, isLang } from '../_shared/meeting-email-context.ts'

export interface Deps {
  log: Log
  verifyUser(token: string): Promise<string | null>
  /** Owner-scoped read of the caller's own request. */
  getRequest(id: string): Promise<{ id: string; user_id: string; email: string | null; status: string; requested_slot_at: string } | null>
  ownerContext(ownerId: string, lang: string): Promise<{ specialistName?: string; timezone?: string; bookingUrl?: string }>
  send: Send
}

/**
 * Only the signed-in owner of the request may trigger it, only after it was
 * declined (not marked as spam), and the recipient is always the stored
 * request email.
 */
export async function handleDeclined(deps: Deps, authHeader: string | null, body: any): Promise<Outcome> {
  const tag = '[send-booking-declined-email]'
  try {
    const userId = authHeader?.startsWith('Bearer ') ? await deps.verifyUser(authHeader.slice(7)) : null
    if (!userId) return { status: 401, body: { error: 'unauthorized' } }
    if (!isUuid(body?.requestId)) return { status: 400, body: { error: 'request_id_required' } }

    const request = await deps.getRequest(body.requestId)
    if (!request || request.user_id !== userId) return { status: 404, body: { error: 'booking_request_not_found' } }
    if (request.status !== 'cancelled_therapist') return { status: 200, body: { skipped: 'status' } }
    if (!request.email) return { status: 200, body: { skipped: 'no_email' } }

    const lang = isLang(body?.language) ? body.language : 'en'
    const ctx = await deps.ownerContext(request.user_id, lang)
    return await deliver(tag, deps.log, () => deps.send('booking-declined', request.email!, {
      idempotencyKey: `booking-declined-${request.id}`,
      templateData: {
        specialistName: ctx.specialistName,
        ...formatSlot(request.requested_slot_at, lang),
        timezone: ctx.timezone,
        bookingUrl: ctx.bookingUrl,
        language: lang,
      },
    }))
  } catch (e) {
    return internalFailure(tag, deps.log, e)
  }
}
