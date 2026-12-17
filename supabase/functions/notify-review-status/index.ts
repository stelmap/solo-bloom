import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { sendAppEmail } from '../_shared/transactional-email-templates/send-and-log.ts'
import { handleReviewStatus } from './handler.ts'

/**
 * Admin-only: notifies the review author that their review was published or
 * declined. The caller's JWT is validated and the admin role is checked
 * against `user_roles` before anything is sent; the rules live in handler.ts.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const service = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
  const body = await req.json().catch(() => null)
  const outcome = await handleReviewStatus({
    log: (line) => console.warn(line),
    verifyAdmin: async (token) => {
      const { data: userData, error } = await service.auth.getUser(token)
      if (error || !userData?.user) return 'unverified'
      const { data: isAdmin } = await service.rpc('has_role', { _user_id: userData.user.id, _role: 'admin' })
      return isAdmin ? 'admin' : 'not_admin'
    },
    getReview: async (id) => {
      const { data, error } = await service.from('reviews').select('id, email, display_name').eq('id', id).maybeSingle()
      return { row: (data as any) ?? null, failed: !!error }
    },
    send: (template, to, options) => sendAppEmail(template, to, options),
  }, req.headers.get('Authorization'), body)
  return new Response(JSON.stringify(outcome.body), { status: outcome.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
})
