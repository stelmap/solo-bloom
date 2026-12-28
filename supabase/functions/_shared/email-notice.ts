// Shared reply rules for owner-triggered notification emails. Kept free of
// network imports so each function's handler can be exercised with stand-ins.
// Replies and log lines carry short codes only: provider and runtime messages
// can contain addresses, so they never reach the browser or the logs.
export interface Outcome { status: number; body: Record<string, unknown> }
/**
 * What an email was, written to the send log so the owner's history can show it.
 * Every value is derived on the server from stored rows; `subject` only for owner-written messages.
 */
export interface EmailLogContext {
  event_type: 'application_received' | 'participation_confirmed' | 'application_rejected' | 'application_waitlisted' | 'organizer_notification' | 'group_message'
  recipient_role: 'applicant' | 'participant' | 'organizer'
  owner_id: string
  group_id: string
  registration_id?: string | null
  client_id?: string | null
  subject?: string
}
export type SendOptions = { idempotencyKey: string; templateData: Record<string, unknown>; log?: EmailLogContext }
export type Send = (template: string, to: string, options: SendOptions) => Promise<unknown>
/** Diagnostics only: never pass recipients, names, tokens or provider messages. */
export type Log = (line: string) => void

const SAFE_CODE = /^[a-z0-9_]{1,48}$/
export const safeCode = (v: unknown) => (typeof v === 'string' && SAFE_CODE.test(v) ? v : undefined)
export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const errorType = (e: unknown) => safeCode(String((e as Error)?.name ?? '').toLowerCase()) ?? 'error'

/** An unexpected failure outside the send itself. */
export function internalFailure(tag: string, log: Log, e: unknown): Outcome {
  log(`${tag} failed error=internal_error type=${errorType(e)}`)
  return { status: 500, body: { error: 'internal_error' } }
}

/**
 * Runs one send and turns its result into the reply. Only an explicit
 * `sent: true` from the mail client is answered as sent; a suppressed
 * recipient is `sent: false`, anything else is a failure.
 */
export async function deliver(tag: string, log: Log, send: () => Promise<unknown>): Promise<Outcome> {
  try {
    const r = (await send()) as { sent?: unknown; reason?: unknown } | null
    if (r?.sent === true) return { status: 200, body: { sent: true } }
    if (r?.sent === false) {
      const reason = safeCode(r.reason) ?? 'unknown'
      log(`${tag} not_sent reason=${reason}`)
      return { status: 200, body: { sent: false, reason } }
    }
    log(`${tag} failed error=send_unconfirmed`)
    return { status: 502, body: { error: 'send_unconfirmed' } }
  } catch (e) {
    const err = e as { code?: unknown; status?: unknown }
    const status = Number.isInteger(err?.status) ? (err.status as number) : undefined
    const code = safeCode(err?.code)
    // No provider answer at all (unreachable service, render failure) is not a rejection.
    const body = code || status
      ? { error: 'send_failed', ...(code ? { code } : {}), ...(status ? { providerStatus: status } : {}) }
      : { error: 'send_failed', code: 'not_completed' }
    log(`${tag} failed error=send_failed code=${body.code ?? '-'} provider_status=${status ?? '-'} type=${errorType(e)}`)
    return { status: 502, body }
  }
}
