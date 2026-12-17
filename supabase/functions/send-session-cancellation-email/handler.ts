// Decision logic for the meeting cancellation email (network-free; see index.ts).
import { deliver, internalFailure, type Log, type Outcome, type Send } from '../_shared/email-notice.ts'
import { formatSlot } from '../_shared/meeting-email-context.ts'

const LANGS = ['uk', 'en', 'pl', 'de', 'fr', 'ru']
const txt = (v: unknown, n: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, n) || undefined : undefined

export interface Deps {
  log: Log
  verifyUser(): Promise<string | null>
  /** The caller's own appointment only. */
  getAppointment(id: string, userId: string): Promise<{ row: { id: string; user_id: string; scheduled_at?: string | null; clients?: { name?: string | null; email?: string | null } | null } | null; failed?: boolean }>
  ownerContext(ownerId: string, lang: string): Promise<{ specialistName?: string; timezone?: string; bookingUrl?: string }>
  send: Send
}

export async function handleCancellation(deps: Deps, authHeader: string | null, body: any): Promise<Outcome> {
  const tag = '[send-session-cancellation-email]'
  try {
    const userId = authHeader ? await deps.verifyUser() : null
    if (!userId) return { status: 401, body: { error: 'unauthorized' } }
    const appointmentId = typeof body?.appointmentId === 'string' ? body.appointmentId : null
    if (!appointmentId) return { status: 400, body: { error: 'appointment_id_required' } }

    // Recipient is derived from the therapist's own appointment.
    const { row: apt, failed } = await deps.getAppointment(appointmentId, userId)
    if (failed) { deps.log(`${tag} lookup_failed`); return { status: 400, body: { error: 'lookup_failed' } } }
    if (!apt || apt.user_id !== userId) return { status: 404, body: { error: 'not_found' } }
    const client = apt.clients
    if (!client?.email) return { status: 400, body: { error: 'client_has_no_email' } }

    const lang = LANGS.includes(body?.language) ? body.language : 'en'
    const ctx = await deps.ownerContext(apt.user_id, lang)
    const when = apt.scheduled_at ? formatSlot(apt.scheduled_at, lang) : { sessionDate: txt(body?.sessionDate, 60), sessionTime: txt(body?.sessionTime, 30) }
    return await deliver(tag, deps.log, () => deps.send('session-cancellation', client.email!, {
      idempotencyKey: `session-cancel-${appointmentId}`,
      templateData: {
        specialistName: ctx.specialistName,
        ...when,
        timezone: ctx.timezone,
        cancellationReason: txt(body?.cancellationReason, 300),
        bookingUrl: ctx.bookingUrl,
        language: lang,
      },
    }))
  } catch (e) {
    return internalFailure(tag, deps.log, e)
  }
}
