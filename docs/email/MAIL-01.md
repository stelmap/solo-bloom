# MAIL-01 — manual booking confirmation email failure

Status: code and isolated tests in Preview only. Nothing deployed, published, sent or retried; no data or secret changed.

## Evidence (read-only, 2026-12-17)
- Request created 14:57:51 UTC; `booking-request-received` logged `sent` 14:57:53; meeting created by the owner's confirmation 15:02:36.
- Request row: `confirmed`, `confirmation_email_status = failed`, error "Edge Function returned a non-2xx status code". A second request of the same practice was marked failed at 15:07:27, this one at 15:07:32 (Retry).
- `email_send_log` has no `booking-confirmation` row of any status for the recipient. The function writes a `failed` row whenever the mail service rejects, so the refusal happened before sending.
- The deployed function answers 404 for an unknown ID (probe with a made-up ID): it is live and its database lookup works.
- Other practices' manual confirmations succeeded up to 2026-12-16 21:19 UTC, some hours or days after the request.
- Function and gateway logs for 14:55–15:10 UTC were no longer retrievable (the log store returned only the last ~10 minutes).
- Auth log 15:14:13 and 15:18:05 UTC: "Invalid Refresh Token: Refresh Token Not Found", followed by new sign-ins at 15:18.

## Inference (not observed directly)
The only non-2xx answers before sending are 400 (bad ID / lookup), 404 and the refusal `too_old` (409). 400 and 404 are excluded by the evidence, so the answer was almost certainly 409: the server could not verify the owner's sign-in. The function verifies it with the Auth service, which rejects a token whose sign-in has ended (for example after signing out in another tab, browser or device — sign-out here ends every sign-in of the account), while the database still accepts that token until it expires. That explains why confirming the booking and saving the "failed" status worked while the email call was refused, and matches the failed token renewals minutes later.
Not excluded: an unexpected 500 before sending. The old code would have hidden its text; the new code logs a sanitized reason.

## Change
- `send-booking-confirmation-email/handler.ts` (new, pure) + `index.ts` (wiring). Owner check and public proof unchanged. An owner call that cannot be verified now answers 401 `owner_auth_required` (was the misleading 409 `too_old`), another account 403 `not_owner`; public callers keep 409. Failures answer `send_failed` with provider code/status only; one sanitized log line per refusal/failure.
- `src/lib/sendBookingConfirmationEmail.ts`: reads the non-2xx body; only `sent: true` is stored as sent (previously a skipped or suppressed reply was stored as sent); stores a short code; after an auth refusal renews the sign-in once and retries once, otherwise asks the owner to sign in again. Understands both the deployed and the new server answers.
- Inbox panel and page: reason text for sign-in, suppressed, skipped (6 languages).

## Release dependencies
1. Publish the app: enough for correct statuses, the renew-and-retry and the sign-in message, with the currently deployed function.
2. Deploy `send-booking-confirmation-email`: needed for precise codes and the diagnostic log line. Not deployed.
No database change.
