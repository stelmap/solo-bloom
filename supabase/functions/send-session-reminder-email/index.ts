import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { sendAppEmail } from '../_shared/transactional-email-templates/send-and-log.ts'
import { handleReminder } from './handler.ts'

/** Manual meeting reminder. The rules live in handler.ts; this file connects them to the database, Auth and the email service. */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const authHeader = req.headers.get('Authorization')
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authHeader ?? '' } } },
  )
  const body = await req.json().catch(() => null)
  const outcome = await handleReminder({
    now: () => Date.now(),
    log: (line) => console.warn(line),
    verifyUser: async () => (await supabase.auth.getUser()).data?.user?.id ?? null,
    getAppointment: async (id) => {
      // RLS limits this read to the caller's own appointments.
      const { data, error } = await supabase.from('appointments')
        .select('id, client_id, scheduled_at, clients(name, email)').eq('id', id).maybeSingle()
      return { row: (data as any) ?? null, failed: !!error }
    },
    ownerName: async (userId) => {
      const { data } = await supabase.from('profiles').select('full_name, business_name').eq('user_id', userId).maybeSingle()
      return ((data as any)?.full_name || (data as any)?.business_name || undefined) as string | undefined
    },
    latestConfirmationToken: async (appointmentId) => {
      const { data } = await supabase.from('session_confirmations')
        .select('token').eq('appointment_id', appointmentId).order('created_at', { ascending: false }).limit(1).maybeSingle()
      return (data as any)?.token ?? null
    },
    send: (template, to, options) => sendAppEmail(template, to, options),
  }, authHeader, body)
  return new Response(JSON.stringify(outcome.body), { status: outcome.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
})
