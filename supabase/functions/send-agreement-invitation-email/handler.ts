// Decision logic for the agreement invitation email (network-free; see index.ts).
import { deliver, internalFailure, type Log, type Outcome, type Send } from '../_shared/email-notice.ts'

const LANGS = ['uk', 'en', 'pl', 'de', 'fr', 'ru']
const ALLOWED_ORIGINS = ['https://solo-bizz.com', 'https://www.solo-bizz.com', 'https://solo-bizz.lovable.app', 'https://preview--solo-bizz.lovable.app']

export interface Deps {
  log: Log
  verifyUser(): Promise<string | null>
  /** True when this therapist created an invitation with this token for this client. */
  invitationExists(tokenHash: string, clientId: string, userId: string): Promise<boolean>
  /** Owner-scoped read of the caller's own client. */
  getClient(clientId: string): Promise<{ row: { name?: string | null; email?: string | null } | null; failed?: boolean }>
  /** The caller's own saved display name; never taken from the request. */
  ownerName(userId: string): Promise<string | undefined>
  send: Send
}

export async function handleAgreementInvitation(deps: Deps, authHeader: string | null, body: any): Promise<Outcome> {
  const tag = '[send-agreement-invitation-email]'
  try {
    const userId = authHeader ? await deps.verifyUser() : null
    if (!userId) return { status: 401, body: { error: 'unauthorized' } }
    const clientId = typeof body?.clientId === 'string' ? body.clientId : null
    const suppliedUrl = typeof body?.agreementUrl === 'string' ? body.agreementUrl : null
    if (!clientId || !suppliedUrl) return { status: 400, body: { error: 'client_and_link_required' } }

    // Only accept links to our own agreement page whose token belongs to an
    // invitation this therapist created for this client; the email link is rebuilt server-side.
    const invalid: Outcome = { status: 400, body: { error: 'invalid_agreement_url' } }
    let parsed: URL
    try { parsed = new URL(suppliedUrl) } catch { return invalid }
    const m = parsed.pathname.match(/^\/agreement\/([A-Za-z0-9_-]{16,200})$/)
    if (!m || !ALLOWED_ORIGINS.includes(parsed.origin) || parsed.search || parsed.hash) return invalid
    const token = m[1]
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
    const tokenHash = Array.from(new Uint8Array(digest)).map((x) => x.toString(16).padStart(2, '0')).join('')
    if (!(await deps.invitationExists(tokenHash, clientId, userId))) return invalid
    const agreementUrl = `${parsed.origin}/agreement/${token}`

    // Recipient always comes from the therapist's own client record.
    const { row: client, failed } = await deps.getClient(clientId)
    if (failed) { deps.log(`${tag} lookup_failed`); return { status: 400, body: { error: 'lookup_failed' } } }
    if (!client?.email) return { status: 400, body: { error: 'client_has_no_email' } }

    const specialistName = await deps.ownerName(userId)
    return await deliver(tag, deps.log, () => deps.send('agreement-invitation', client.email!, {
      idempotencyKey: `agreement-invite-${token}`,
      templateData: {
        clientName: client.name ?? undefined,
        specialistName,
        agreementUrl,
        language: LANGS.includes(body?.language) ? body.language : 'en',
      },
    }))
  } catch (e) {
    return internalFailure(tag, deps.log, e)
  }
}
