// Group message to participants (network-free; see index.ts). Recipients are always
// resolved on the server from the active members of the caller's own group.
import { isUuid, safeCode, type Log, type Outcome, type Send } from '../_shared/email-notice.ts'
import { emailHtmlText, sanitizeEmailHtml } from '../_shared/email-html.ts'

export interface Member { client_id: string; registration_id?: string | null; name?: string | null; email?: string | null; archived?: boolean }
export interface MessageDeps {
  log: Log
  /** The caller's own group only. */
  getGroup(id: string, userId: string): Promise<{ id: string; name: string } | null>
  /** Members of that group who have not left. */
  getActiveMembers(groupId: string, userId: string): Promise<Member[]>
  send: Send
}
export type RecipientResult = 'sent' | 'suppressed' | 'failed' | 'no_email'

const clean = (v: unknown, n: number) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : ''
const httpsLink = (v: unknown) => { try { return typeof v === 'string' && v.trim() && new URL(v.trim()).protocol === 'https:' ? v.trim().slice(0, 1000) : undefined } catch { return undefined } }

/** Members who may be written to: still in the group, client not archived, one entry per client. */
export function eligibleMembers(members: Member[]): Member[] {
  const seen = new Set<string>()
  return members.filter(m => !m.archived && isUuid(m.client_id) && !seen.has(m.client_id) && !!seen.add(m.client_id))
}

export async function handleGroupMessage(deps: MessageDeps, userId: string, body: any, language: string): Promise<Outcome> {
  const tag = '[send-group-email] message'
  try {
    // One key per deliberate send: repeating the same request cannot email anyone twice.
    if (!isUuid(body?.nonce)) return { status: 400, body: { error: 'nonce_required' } }
    const subject = clean(body?.subject, 150)
    const html = sanitizeEmailHtml(body?.html)
    if (!subject || !emailHtmlText(html)) return { status: 400, body: { error: 'subject_and_message_required' } }
    const link = httpsLink(body?.link)
    if (body?.link && !link) return { status: 400, body: { error: 'link_must_be_https' } }
    const all = body?.recipients === 'all'
    const ids: string[] = Array.isArray(body?.recipients) ? body.recipients.filter(isUuid).slice(0, 1000) : []
    if (!all && ids.length === 0) return { status: 400, body: { error: 'recipients_required' } }

    const g = await deps.getGroup(String(body?.groupId ?? ''), userId)
    if (!g) return { status: 404, body: { error: 'not_found' } }
    const eligible = eligibleMembers(await deps.getActiveMembers(g.id, userId))
    const wanted = new Set(ids)
    const chosen = all ? eligible : eligible.filter(m => wanted.has(m.client_id))
    // IDs outside this group's active members are never written to.
    const ignored = all ? 0 : wanted.size - chosen.length
    if (chosen.length === 0) return { status: 400, body: { error: 'no_recipients', ignored } }

    const results: { clientId: string; result: RecipientResult }[] = []
    for (const m of chosen) {
      let result: RecipientResult
      if (!m.email) result = 'no_email'
      else {
        try {
          const r = (await deps.send('group-message', m.email, {
            idempotencyKey: `group-msg-${body.nonce}-${m.client_id}`,
            templateData: { kind: 'message', language, name: m.name ?? undefined, groupName: g.name, subject, html, link },
            log: { event_type: 'group_message', recipient_role: 'participant', owner_id: userId, group_id: g.id, client_id: m.client_id, registration_id: m.registration_id ?? null, subject },
          })) as { sent?: unknown } | null
          result = r?.sent === true ? 'sent' : r?.sent === false ? 'suppressed' : 'failed'
        } catch (e) {
          deps.log(`${tag} recipient failed code=${safeCode((e as { code?: unknown })?.code) ?? '-'}`)
          result = 'failed'
        }
      }
      results.push({ clientId: m.client_id, result })
    }
    const n = (k: RecipientResult) => results.filter(r => r.result === k).length
    return { status: 200, body: { total: results.length, sent: n('sent'), suppressed: n('suppressed'), failed: n('failed'), noEmail: n('no_email'), ignored, results } }
  } catch (_e) {
    deps.log(`${tag} failed error=internal_error`)
    return { status: 500, body: { error: 'internal_error' } }
  }
}
