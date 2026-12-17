// Decision logic for the manual meeting reminder (network-free; see index.ts).
import { deliver, internalFailure, type Log, type Outcome, type Send } from '../_shared/email-notice.ts'
import { formatSlot } from '../_shared/meeting-email-context.ts'

const LANGS = ['uk', 'en', 'pl', 'de', 'fr', 'ru']
const nonce = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v)) || Number.isSafeInteger(v) ? String(v) : undefined

export interface Deps {
  now(): number
  log: Log
  /** Server-side verification of the caller's sign-in. */
  verifyUser(): Promise<string | null>
  /** Owner-scoped read of the caller's own appointment. */
  getAppointment(id: string): Promise<{ row: { id: string; scheduled_at?: string | null; clients?: { name?: string | null; email?: string | null } | null } | null; failed?: boolean }>
  /** The caller's own saved display name; never taken from the request. */
  ownerName(userId: string): Promise<string | undefined>
  latestConfirmationToken(appointmentId: string): Promise<string | null>
  send: Send
}

export async function handleReminder(deps: Deps, authHeader: string | null, body: any): Promise<Outcome> {
  const tag = '[send-session-reminder-email]'
  try {
    const userId = authHeader ? await deps.verifyUser() : null
    if (!userId) return { status: 401, body: { error: 'unauthorized' } }
    const appointmentId = typeof body?.appointmentId === 'string' ? body.appointmentId : null
    if (!appointmentId) return { status: 400, body: { error: 'appointment_id_required' } }

    // Recipient is derived from the therapist's own appointment.
    const { row: apt, failed } = await deps.getAppointment(appointmentId)
    if (failed) { deps.log(`${tag} lookup_failed`); return { status: 400, body: { error: 'lookup_failed' } } }
    if (!apt) return { status: 404, body: { error: 'not_found' } }
    const client = apt.clients
    if (!client?.email) return { status: 400, body: { error: 'client_has_no_email' } }

    // Confirmation links are only ever generated server-side for this appointment.
    let confirmationUrl: string | undefined
    if (body?.confirmationUrl) {
      const token = await deps.latestConfirmationToken(appointmentId)
      if (token) confirmationUrl = `https://solo-bizz.com/confirm-session?token=${encodeURIComponent(token)}`
    }

    // Everything the client reads comes from saved records, not from the request.
    const lang = LANGS.includes(body?.language) ? body.language : 'en'
    const specialistName = await deps.ownerName(userId)
    const when = apt.scheduled_at ? formatSlot(apt.scheduled_at, lang) : {}

    return await deliver(tag, deps.log, () => deps.send('session-reminder', client.email!, {
      // A caller nonce keeps one click one message even if the request is repeated.
      idempotencyKey: `manual-reminder-${appointmentId}-${nonce(body?.nonce) ?? deps.now()}`,
      templateData: {
        clientName: client.name,
        specialistName,
        ...when,
        confirmationUrl,
        language: lang,
      },
    }))
  } catch (e) {
    return internalFailure(tag, deps.log, e)
  }
}
