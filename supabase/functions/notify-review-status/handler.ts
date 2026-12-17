// Decision logic for the review status email (network-free; see index.ts).
import { deliver, internalFailure, type Log, type Outcome, type Send } from '../_shared/email-notice.ts'

export interface Deps {
  log: Log
  /** Verifies the token with Auth and checks the admin role. */
  verifyAdmin(token: string): Promise<'admin' | 'not_admin' | 'unverified'>
  getReview(id: string): Promise<{ row: { id: string; email: string | null; display_name?: string | null } | null; failed?: boolean }>
  send: Send
}

export async function handleReviewStatus(deps: Deps, authHeader: string | null, body: any): Promise<Outcome> {
  const tag = '[notify-review-status]'
  try {
    const token = (authHeader ?? '').replace('Bearer ', '')
    if (!token) return { status: 401, body: { error: 'unauthorized' } }
    const who = await deps.verifyAdmin(token)
    if (who === 'unverified') return { status: 401, body: { error: 'unauthorized' } }
    if (who !== 'admin') return { status: 403, body: { error: 'forbidden' } }

    const reviewId = typeof body?.reviewId === 'string' ? body.reviewId : null
    const kind = body?.kind === 'approved' || body?.kind === 'rejected' ? body.kind : null
    const message = typeof body?.message === 'string' ? body.message.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, 1000) || undefined : undefined
    if (!reviewId || !kind) return { status: 400, body: { error: 'invalid_body' } }

    const { row: review, failed } = await deps.getReview(reviewId)
    if (failed) { deps.log(`${tag} lookup_failed`); return { status: 400, body: { error: 'lookup_failed' } } }
    if (!review) return { status: 404, body: { error: 'review_not_found' } }
    if (!review.email) return { status: 200, body: { skipped: 'no_email' } }

    return await deliver(tag, deps.log, () => deps.send('review-status-update', review.email!, {
      idempotencyKey: `review-${kind}-${review.id}`,
      templateData: { display_name: review.display_name, kind, message },
    }))
  } catch (e) {
    return internalFailure(tag, deps.log, e)
  }
}
