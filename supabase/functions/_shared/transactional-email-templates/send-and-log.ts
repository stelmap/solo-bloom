import { createClient } from 'npm:@supabase/supabase-js@2'
import { sendTemplateEmail, type SendTemplateEmailOptions, type SendTemplateEmailResult } from './send-email.ts'
import type { EmailLogContext } from '../email-notice.ts'

const SAFE_CODE = /^[a-z0-9_]{1,48}$/
/** Only known keys with short values reach the log; never the recipient or provider text. */
function logMetadata(ctx: EmailLogContext | undefined, key: string | undefined, errorCode?: string) {
  if (!ctx) return null
  const m: Record<string, string> = { event_type: ctx.event_type, recipient_role: ctx.recipient_role, owner_id: ctx.owner_id, group_id: ctx.group_id }
  if (ctx.registration_id) m.registration_id = ctx.registration_id
  if (ctx.client_id) m.client_id = ctx.client_id
  if (ctx.subject) m.subject = ctx.subject.slice(0, 200)
  if (key) m.key = key.slice(0, 200)
  if (errorCode) m.error_code = errorCode
  return m
}

/**
 * Server-only wrapper around `sendTemplateEmail` that keeps the project's
 * `email_send_log` history populated (the same rows the legacy queue used to
 * write). Delivery, retries, rate limits and suppression are handled by
 * Lovable's managed email API — this only records the outcome for the app's
 * own reporting surfaces.
 */
export async function sendAppEmail(
  templateName: string,
  to: string,
  options: SendTemplateEmailOptions & { log?: EmailLogContext } = {},
): Promise<SendTemplateEmailResult> {
  const messageId = crypto.randomUUID()
  const log = async (status: string, errorMessage?: string, errorCode?: string) => {
    try {
      const supabase = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      )
      const { error } = await supabase.from('email_send_log').insert({
        message_id: messageId,
        template_name: templateName,
        recipient_email: to,
        status,
        error_message: errorMessage ?? null,
        metadata: logMetadata(options.log, options.idempotencyKey, errorCode),
      })
      if (error) console.error('[send-and-log] could not write email_send_log', error.message)
    } catch (e) {
      console.error('[send-and-log] could not write email_send_log', (e as Error).message)
    }
  }

  try {
    const result = await sendTemplateEmail(templateName, to, options)
    if (result.sent) {
      await log('sent')
    } else {
      await log('suppressed', 'Recipient is suppressed', undefined)
    }
    return result
  } catch (e) {
    const code = String((e as { code?: unknown })?.code ?? '')
    await log('failed', (e as Error).message, SAFE_CODE.test(code) ? code : 'not_completed')
    throw e
  }
}
