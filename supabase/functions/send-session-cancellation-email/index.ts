import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { sendAppEmail } from '../_shared/transactional-email-templates/send-and-log.ts'
import { ownerContext } from '../_shared/meeting-email-context.ts'
import { handleCancellation } from './handler.ts'

/** Meeting cancellation email. The rules live in handler.ts; this file connects them to the database, Auth and the email service. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const authHeader = req.headers.get('Authorization')
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authHeader ?? '' } } },
  )
  const body = await req.json().catch(() => null)
  const outcome = await handleCancellation({
    log: (line) => console.warn(line),
    verifyUser: async () => (await supabase.auth.getUser()).data?.user?.id ?? null,
    getAppointment: async (id, userId) => {
      const { data, error } = await supabase.from('appointments')
        .select('id, user_id, client_id, scheduled_at, clients(name, email)').eq('id', id).eq('user_id', userId).maybeSingle()
      return { row: (data as any) ?? null, failed: !!error }
    },
    // Owner-scoped reads through the caller's RLS; no client-provided owner ID.
    ownerContext: (ownerId, lang) => ownerContext(supabase, ownerId, lang),
    send: (template, to, options) => sendAppEmail(template, to, options),
  }, authHeader, body)
  return new Response(JSON.stringify(outcome.body), { status: outcome.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
})
