import type { EmailLogContext } from '../_shared/email-notice.ts'
// Decides whether, to whom and what to send when a public group application
// has been saved. Kept free of network and database imports so it can be
// tested with stand-ins; index.ts wires the real database and email sender.

export const APP_URL = 'https://solo-bizz.com'
export const LANGS = ['uk', 'en', 'pl', 'de', 'fr', 'ru']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const WINDOW_MS = 10 * 60 * 1000

export interface ApplicationRow {
  id: string; user_id: string; group_id: string; email: string; status: string
  submitted_at: string; group_name: string | null; group_deleted: boolean; person_name?: string | null
}
export interface Deps {
  getApplication(id: string): Promise<ApplicationRow | null>
  getOrganizer(userId: string): Promise<{ email?: string | null; language?: string | null }>
  send(to: string, options: { idempotencyKey: string; templateData: Record<string, unknown>; log?: EmailLogContext }): Promise<{ sent: boolean }>
  /** Emails the applicant that the application is saved; absent in callers that only notify the organizer. */
  sendReceipt?(to: string, options: { idempotencyKey: string; templateData: Record<string, unknown>; log?: EmailLogContext }): Promise<{ sent: boolean }>
  now(): number
  logError(code: string): void
}
export interface Reply { status: number; body: Record<string, unknown> }

const same = (a: unknown, b: unknown) =>
  typeof a === 'string' && typeof b === 'string' && a.length > 0 && a.trim().toLowerCase() === b.trim().toLowerCase()

/** One email per application and recipient: retries reuse this key. */
export const notificationKey = (applicationId: string) => `group-application-owner-${applicationId}`

/** One receipt per application; a waitlisted receipt shares its key with the waiting-list decision email. */
export const receiptKey = (applicationId: string, status: string) =>
  `group-reg-${applicationId}-${status === 'waitlisted' ? 'waitlisted' : 'received'}`

/** Sign-in keeps the destination, so the link opens Groups > Applications only for the group's owner. */
export const applicationsLink = (groupId: string) =>
  `${APP_URL}/auth?next=${encodeURIComponent(`/groups/${groupId}?tab=applications`)}`

export async function notifyOrganizer(deps: Deps, body: any): Promise<Reply> {
  const id = typeof body?.registrationId === 'string' && UUID.test(body.registrationId) ? body.registrationId : null
  if (!id) return { status: 400, body: { error: 'registrationId is required' } }

  const row = await deps.getApplication(id)
  // The caller must know the email the application was sent with; a wrong one looks like a missing row.
  if (!row || !same(row.email, body?.email)) return { status: 404, body: { error: 'application_not_found' } }
  if (deps.now() - new Date(row.submitted_at).getTime() > WINDOW_MS) return { status: 409, body: { error: 'too_old' } }
  if (row.group_deleted || !['pending', 'waitlisted'].includes(row.status)) return { status: 200, body: { skipped: 'status' } }

  // Receipt for the applicant: stored address only, still-undecided applications only.
  let receipt: 'sent' | 'not_sent' | 'failed' | undefined
  if (deps.sendReceipt) {
    try {
      const lang = LANGS.includes(body?.language) ? body.language : undefined
      const fallback = lang ? undefined : (await deps.getOrganizer(row.user_id)).language
      const r = await deps.sendReceipt(row.email, {
        idempotencyKey: receiptKey(row.id, row.status),
        templateData: {
          kind: row.status === 'waitlisted' ? 'waitlisted' : 'received',
          language: lang ?? (LANGS.includes(fallback ?? '') ? fallback : 'en'),
          name: row.person_name ?? undefined, groupName: row.group_name ?? undefined,
        },
        log: { event_type: row.status === 'waitlisted' ? 'application_waitlisted' : 'application_received', recipient_role: 'applicant', owner_id: row.user_id, group_id: row.group_id, registration_id: row.id },
      })
      receipt = r?.sent === true ? 'sent' : 'not_sent'
    } catch (_e) {
      receipt = 'failed'; deps.logError('receipt_failed')
    }
  }
  const extra = receipt ? { receipt } : {}

  // Recipient is always the stored owner of the group, never anything the caller sent.
  const organizer = await deps.getOrganizer(row.user_id)
  if (!organizer.email) { deps.logError('organizer_email_missing'); return { status: 404, body: { error: 'organizer_email_missing', ...extra } } }

  try {
    const result = await deps.send(organizer.email, {
      idempotencyKey: notificationKey(row.id),
      templateData: {
        language: LANGS.includes(organizer.language ?? '') ? organizer.language : 'en',
        groupName: row.group_name ?? undefined,
        waitlisted: row.status === 'waitlisted',
        url: applicationsLink(row.group_id),
      },
      log: { event_type: 'organizer_notification', recipient_role: 'organizer', owner_id: row.user_id, group_id: row.group_id, registration_id: row.id },
    })
    return { status: 200, body: { sent: result.sent, ...extra } }
  } catch (_e) {
    // The application is already saved; only the email failed. Nothing personal is logged.
    deps.logError('delivery_failed')
    return { status: 502, body: { error: 'delivery_failed', retry: true, ...extra } }
  }
}
