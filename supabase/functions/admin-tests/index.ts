import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { TEST_REGISTRY } from './registry.ts'

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

/** Internal test overview: returned only to a server-verified administrator. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
    if (!token) return json({ error: 'unauthorized' }, 401)
    const service = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data, error } = await service.auth.getUser(token)
    if (error || !data?.user) return json({ error: 'unauthorized' }, 401)
    const { data: isAdmin } = await service.rpc('has_role', { _user_id: data.user.id, _role: 'admin' })
    if (!isAdmin) return json({ error: 'forbidden' }, 403)
    return json({ tests: TEST_REGISTRY })
  } catch {
    console.error('[admin-tests] failed')
    return json({ error: 'internal_error' }, 500)
  }
})
