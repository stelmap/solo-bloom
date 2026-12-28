import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { sendAppEmail } from '../_shared/transactional-email-templates/send-and-log.ts'
import { ownerContext } from '../_shared/meeting-email-context.ts'
import { handleConfirmation, type BookingRequest } from './handler.ts'

/**
 * Sends the booking-confirmation email for one booking request. The recipient
 * is always read from the stored request row, never taken from the caller, so
 * the public booking page can trigger it without being able to email anyone
 * else. The rules live in handler.ts; this file only connects them to the
 * database, Auth and the email service.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  )
  const body = await req.json().catch(() => null)
  const outcome = await handleConfirmation({
    now: () => Date.now(),
    log: (line) => console.warn(line),
    getRequest: async (id) => {
      const { data, error } = await supabase
        .from('session_booking_requests')
        .select('id, user_id, email, first_name, last_name, status, created_at, requested_slot_at, duration_minutes, appointment_id')
        .eq('id', id)
        .maybeSingle()
      return { row: (data as BookingRequest | null) ?? null, failed: !!error }
    },
    verifyUser: async (token) => {
      const { data, error } = await supabase.auth.getUser(token)
      return error ? { errorCode: (error as { code?: string }).code } : { userId: data.user?.id }
    },
    ownerLanguage: async (ownerId) => {
      const { data } = await supabase.from('profiles').select('language').eq('user_id', ownerId).maybeSingle()
      return (data as { language?: unknown } | null)?.language
    },
    ownerContext: (ownerId, lang) => ownerContext(supabase, ownerId, lang),
    send: (template, to, options) => sendAppEmail(template, to, options),
  }, req.headers.get('Authorization'), body)

  return new Response(JSON.stringify(outcome.body), {
    status: outcome.status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
