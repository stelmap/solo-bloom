import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { sendAppEmail } from '../_shared/transactional-email-templates/send-and-log.ts'
import { handleAgreementInvitation } from './handler.ts'

/** Agreement invitation email. The rules live in handler.ts; this file connects them to the database, Auth and the email service. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const authHeader = req.headers.get('Authorization')
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authHeader ?? '' } } },
  )
  const body = await req.json().catch(() => null)
  const outcome = await handleAgreementInvitation({
    log: (line) => console.warn(line),
    verifyUser: async () => (await supabase.auth.getUser()).data?.user?.id ?? null,
    invitationExists: async (tokenHash, clientId, userId) => {
      const { data } = await supabase.from('agreement_invitations').select('id')
        .eq('token_hash', tokenHash).eq('client_id', clientId).eq('user_id', userId).maybeSingle()
      return !!data
    },
    ownerName: async (userId) => {
      const { data } = await supabase.from('profiles').select('full_name, business_name').eq('user_id', userId).maybeSingle()
      return ((data as any)?.full_name || (data as any)?.business_name || undefined) as string | undefined
    },
    getClient: async (clientId) => {
      // RLS limits this read to the caller's own clients.
      const { data, error } = await supabase.from('clients').select('name, email').eq('id', clientId).maybeSingle()
      return { row: (data as any) ?? null, failed: !!error }
    },
    send: (template, to, options) => sendAppEmail(template, to, options),
  }, authHeader, body)
  return new Response(JSON.stringify(outcome.body), { status: outcome.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
})
