# MAIL-02 — truthful results for the remaining notification emails

Status: code and isolated tests in Preview only. Nothing deployed, published, sent or retried; no data, setting or secret changed. MAIL-01 and LANG-01 are kept.

## Paths covered
| Path | Screen (caller) | Function | Before | Now |
|---|---|---|---|---|
| Meeting reminder | Meeting card → Send reminder | send-session-reminder-email | Any 2xx (suppressed included) showed "sent" and set `reminder_sent`; "awaiting confirmation" was set before sending | Only an accepted send shows "sent" and sets `reminder_sent` / `confirmation_status = pending`; otherwise the meeting is untouched and the reason is shown |
| Agreement invitation | Client → Agreements → link dialog → Email | send-agreement-invitation-email | Any 2xx showed "sent" | Only an accepted send shows "sent"; otherwise reason |
| Declined request | Calendar inbox panel, Booking inbox page | send-booking-declined-email | Fire-and-forget; failures only in the console | Decline saved first, then one email attempt; a failure is shown as "declined, but email not sent" + reason. Spam: no email, no message |
| Cancellation | Day off with meetings: Calendar and Calendar Settings (the only paths that send it) | send-session-cancellation-email | Fire-and-forget | Every meeting is cancelled first; the toast adds exact counts of sent / not sent. Clients without email notices are not counted |
| Group decision | Group → Applications → Confirm / Waiting list / Reject | send-group-email (`decision`) | Failure hidden (the catch never fired) | Decision saved first; a failure is shown as "decision saved, but email not sent". "Notify by email" off: no email, no message |
| Review status | Admin → Reviews | notify-review-status | Failure swallowed | Shown to the admin (Ukrainian, like the rest of that page) |

Unchanged on purpose: public booking page, group message counts (`sent` / `skipped`), the automatic reminders job, single-meeting cancellation from the card (it sends no email today).

## Rules
- `src/lib/emailOutcome.ts`: `readEmailOutcome` accepts only `sent: true` (and, for the group decision endpoint as deployed today, `sent: 1`). Outcomes: `suppressed`, `skipped`, `no_recipient`, `sign_in_required`, `not_allowed`, `not_found`, `refused`, `provider_rejected`, `server_error`, `network`, `unexpected_response`. Raw server text is never kept.
- `requestEmail` never throws. After a sign-in refusal it renews the sign-in once and repeats the same request once (refusal happens before sending; same delivery key). Nothing else is retried, and the business change (decline, cancellation, decision, moderation) is never repeated.
- The reminder sends a per-click `nonce`, so a repeated request for one click is one message; a new click is a new reminder.
- Wording: `src/i18n/emailOutcomeText.ts`, six languages; says "sent", never "delivered".
- Server: one pure handler per function + `_shared/email-notice.ts`. Owner checks, stored recipients, allowed statuses and delivery keys are unchanged. Replies and log lines carry codes only.
- MAIL-01's confirmation reader now delegates to the shared reader and keeps its stored codes.

## Tests (all isolated; local mock mailbox on 127.0.0.1)
- `supabase/functions/_shared/email-notice_test.ts` — 53: per path success, repeated request (one message), suppressed (200), rejected provider, unreachable mail service, unrecognised result, expired/absent sign-in and another account, missing recipient; plus path rules. Run from `_shared` with `--config ../send-booking-confirmation-email/deno.json`.
- `src/test/emailOutcome.test.ts` — 34: reply reading, renew-once, no repeats, counts, six-language wording.
- `src/test/emailNoticeUi.test.tsx` — 26: the real inbox panel, group applications card and bulk-cancel hook with a stand-in backend, Ukrainian messages.
- MAIL-01 tests still pass (7 + 23).

## Release dependencies
1. Publish the app. Works with the functions as deployed today: results become truthful and failures visible; reasons are coarser (a mail-service rejection shows as a temporary server error).
2. Deploy six functions for precise reasons and sanitized replies/logs: send-session-reminder-email, send-agreement-invitation-email, send-booking-declined-email, send-session-cancellation-email, send-group-email, notify-review-status (and send-booking-confirmation-email from MAIL-01). Deploying before publishing is also safe: the published app ignores the reply details it does not know.
No database change.

## Limits
- Not run in a browser, on a real account or with a real email. The reminder and agreement buttons were not rendered in tests (their rule and request code are tested).
- Decline, cancellation and group decision have no "resend" button: after a failure the owner is told to contact the client another way.
- A failed decline / cancellation / decision email is shown once as a message; it is not stored on the record (that needs a database change).
- If day-off cancellation stops midway on a database error, meetings already cancelled stay cancelled (never retried); the error message now also states how many were cancelled and the email counts.
- Each reminder attempt still creates a new confirmation link row (older behaviour).
- `email_send_log.error_message` still stores the provider message for admins (shared sender, not changed here).
