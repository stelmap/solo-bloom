import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { sendAppEmail } from '../_shared/transactional-email-templates/send-and-log.ts'
import { notifyOrganizer } from './handler.ts'

/**
 * Emails the group's organizer about a new public application. Only an
 * application ID plus the applicant's own email is accepted; recipient, group
 * and language come from stored rows, and only applications saved in the last
 * ten minutes qualify, so callers cannot email arbitrary people.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  try {
    const body = await req.json().catch(() => null)
    const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
    const reply = await notifyOrganizer({
      now: () => Date.now(),
      logError: (code) => console.error('[send-group-application-notification]', code),
      getApplication: async (id) => {
        const { data } = await sb.from('group_registrations')
          .select('id, user_id, group_id, email, person_name, status, submitted_at, groups!group_registrations_group_id_fkey(name, lifecycle_status)')
          .eq('id', id).maybeSingle()
        if (!data) return null
        const g = (data as any).groups
        return { ...(data as any), group_name: g?.name ?? null, group_deleted: g?.lifecycle_status === 'deleted' }
      },
      getOrganizer: async (userId) => {
        const [{ data: owner }, { data: profile }] = await Promise.all([
          sb.auth.admin.getUserById(userId),
          sb.from('profiles').select('language').eq('user_id', userId).maybeSingle(),
        ])
        return { email: owner?.user?.email, language: profile?.language }
      },
      send: (to, options) => sendAppEmail('group-application-notification', to, options),
      sendReceipt: (to, options) => sendAppEmail('group-message', to, options),
    }, body)
    return json(reply.body, reply.status)
  } catch (_e) {
    console.error('[send-group-application-notification]', 'internal_error')
    return json({ error: 'internal_error' }, 500)
  }
})
