import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { sendAppEmail } from '../_shared/transactional-email-templates/send-and-log.ts'
import { handleDecision } from './decision.ts'
import { handleGroupMessage } from './message.ts'

const LANGS = ['uk', 'en', 'pl', 'de', 'fr', 'ru']
const clean = (v: unknown, n: number) => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n) || undefined : undefined
const httpsLink = (v: unknown) => { const s = clean(v, 1000); try { return s && new URL(s).protocol === 'https:' ? s : undefined } catch { return undefined } }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const auth = req.headers.get('Authorization')
    if (!auth) return json({ error: 'unauthorized' }, 401)
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: u } = await sb.auth.getUser()
    if (!u?.user) return json({ error: 'unauthorized' }, 401)
    const body = await req.json().catch(() => null)
    const language = LANGS.includes(body?.language) ? body.language : 'en'

    if (body?.kind === 'decision') {
      const out = await handleDecision({
        log: (line) => console.warn(line),
        // RLS: only the owner can read their registration. The relation is named because
        // applications reference groups twice (own group and transfer target).
        getRegistration: async (id, userId) => {
          const { data } = await sb.from('group_registrations')
            .select('id, status, group_id, person_name, email, groups!group_registrations_group_id_fkey(name, participant_instructions)')
            .eq('id', id).eq('user_id', userId).maybeSingle()
          return (data as any) ?? null
        },
        send: (template, to, options) => sendAppEmail(template, to, options),
      }, u.user.id, body, language)
      return json(out.body, out.status)
    }

    // Rich-text message to selected active members of the caller's own group.
    if (body?.kind === 'group_message') {
      const out = await handleGroupMessage({
        log: (line) => console.warn(line),
        getGroup: async (id, userId) => {
          const { data } = await sb.from('groups').select('id, name').eq('id', id).eq('user_id', userId).neq('lifecycle_status', 'deleted').maybeSingle()
          return (data as any) ?? null
        },
        getActiveMembers: async (groupId, userId) => {
          const { data } = await sb.from('group_members').select('client_id, registration_id, clients(name, email, status)')
            .eq('group_id', groupId).eq('user_id', userId).is('left_at', null).order('joined_at').order('id').limit(1000)
          return (data ?? []).map((m: any) => ({ client_id: m.client_id, registration_id: m.registration_id, name: m.clients?.name, email: m.clients?.email, archived: !m.clients || m.clients.status === 'archived' }))
        },
        send: (template, to, options) => sendAppEmail(template, to, options),
      }, u.user.id, body, language)
      return json(out.body, out.status)
    }

    // Plain-text form kept for pages published before the editor; always all active members.
    if (body?.kind === 'message') {
      const subject = clean(body.subject, 150), message = clean(body.message, 5000), link = httpsLink(body.link)
      if (!subject || !message) return json({ error: 'subject_and_message_required' }, 400)
      if (body.link && !link) return json({ error: 'link_must_be_https' }, 400)
      const { data: g } = await sb.from('groups').select('id, name').eq('id', String(body.groupId ?? '')).eq('user_id', u.user.id).maybeSingle()
      if (!g) return json({ error: 'not_found' }, 404)
      const { data: members } = await sb.from('group_members').select('client_id, clients(name, email)').eq('group_id', g.id).eq('user_id', u.user.id).is('left_at', null)
      const batch = crypto.randomUUID()
      let sent = 0, skipped = 0
      for (const m of members ?? []) {
        const c = (m as any).clients
        if (!c?.email) { skipped++; continue }
        try {
          const r = await sendAppEmail('group-message', c.email, {
            idempotencyKey: `group-msg-${batch}-${m.client_id}`,
            templateData: { kind: 'message', language, name: c.name, groupName: g.name, subject, message, link },
          })
          if (r.sent) sent++; else skipped++
        } catch (e) { console.error('[send-group-email] member failed', String((e as { code?: unknown })?.code ?? (e as Error)?.name ?? 'error').replace(/[^A-Za-z0-9_]/g, '').slice(0, 48)); skipped++ }
      }
      return json({ sent, skipped })
    }
    return json({ error: 'invalid_kind' }, 400)
  } catch (e) {
    console.error('[send-group-email] failed', String((e as Error)?.name ?? 'error').replace(/[^A-Za-z0-9_]/g, '').slice(0, 48))
    return json({ error: 'internal_error' }, 500)
  }
})
