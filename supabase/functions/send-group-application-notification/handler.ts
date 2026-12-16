// Decides whether, to whom and what to send when a public group application
// has been saved. Kept free of network and database imports so it can be
// tested with stand-ins; index.ts wires the real database and email sender.

export const APP_URL = 'https://solo-bizz.com'
export const LANGS = ['uk', 'en', 'pl', 'de', 'fr', 'ru']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const WINDOW_MS = 10 * 60 * 1000

export interface ApplicationRow {
  id: string; user_id: string; group_id: string; email: string; status: string
  submitted_at: string; group_name: string | null; group_deleted: boolean
}
export interface Deps {
  getApplication(id: string): Promise<ApplicationRow | null>
  getOrganizer(userId: string): Promise<{ email?: string | null; language?: string | null }>
  send(to: string, options: { idempotencyKey: string; templateData: Record<string, unknown> }): Promise<{ sent: boolean }>
  now(): number
  logError(code: string): void
}
export interface Reply { status: number; body: Record<string, unknown> }

const same = (a: unknown, b: unknown) =>
  typeof a === 'string' && typeof b === 'string' && a.length > 0 && a.trim().toLowerCase() === b.trim().toLowerCase()

/** One email per application and recipient: retries reuse this key. */
export const notificationKey = (applicationId: string) => `group-application-owner-${applicationId}`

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

  // Recipient is always the stored owner of the group, never anything the caller sent.
  const organizer = await deps.getOrganizer(row.user_id)
  if (!organizer.email) { deps.logError('organizer_email_missing'); return { status: 404, body: { error: 'organizer_email_missing' } } }

  try {
    const result = await deps.send(organizer.email, {
      idempotencyKey: notificationKey(row.id),
      templateData: {
        language: LANGS.includes(organizer.language ?? '') ? organizer.language : 'en',
        groupName: row.group_name ?? undefined,
        waitlisted: row.status === 'waitlisted',
        url: applicationsLink(row.group_id),
      },
    })
    return { status: 200, body: { sent: result.sent } }
  } catch (_e) {
    // The application is already saved; only the email failed. Nothing personal is logged.
    deps.logError('delivery_failed')
    return { status: 502, body: { error: 'delivery_failed', retry: true } }
  }
}
