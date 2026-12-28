// Decision logic for the group application decision email (network-free; see index.ts).
import { deliver, internalFailure, type Log, type Outcome, type Send } from '../_shared/email-notice.ts'

export interface Registration {
  id: string; status: string; group_id: string; person_name?: string | null; email: string | null
  groups?: { name?: string | null; participant_instructions?: string | null } | null
}
export interface Deps {
  log: Log
  /** The caller's own application only. */
  getRegistration(id: string, userId: string): Promise<Registration | null>
  send: Send
}

/** The email always reflects the saved decision and goes to the stored applicant address. */
export async function handleDecision(deps: Deps, userId: string, body: any, language: string): Promise<Outcome> {
  const tag = '[send-group-email] decision'
  try {
    const r = await deps.getRegistration(String(body?.registrationId ?? ''), userId)
    if (!r) return { status: 404, body: { error: 'not_found' } }
    if (!['confirmed', 'rejected', 'waitlisted'].includes(r.status)) return { status: 400, body: { error: 'invalid_status' } }
    if (!r.email) return { status: 200, body: { skipped: 'no_email' } }
    const g = r.groups
    return await deliver(tag, deps.log, () => deps.send('group-message', r.email!, {
      idempotencyKey: `group-reg-${r.id}-${r.status}`,
      templateData: { kind: r.status, language, name: r.person_name, groupName: g?.name, instructions: r.status === 'confirmed' ? g?.participant_instructions : undefined },
      log: {
        event_type: r.status === 'confirmed' ? 'participation_confirmed' : r.status === 'rejected' ? 'application_rejected' : 'application_waitlisted',
        recipient_role: 'applicant', owner_id: userId, group_id: r.group_id, registration_id: r.id,
      },
    }))
  } catch (e) {
    return internalFailure(tag, deps.log, e)
  }
}
