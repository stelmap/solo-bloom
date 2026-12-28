# GROUP-UX-01 — application history, participants, message editor (draft only)

Base `818608aa`. Nothing published, deployed, sent or applied outside this draft.

## What changed
1. **Applications → detail**: "Історія подій та повідомлень" under the answers (`GroupRegistrationHistory`). Application events come from the application row (received, latest saved decision, transfer). Email entries come only from `email_send_log` rows whose `metadata.registration_id` equals this application and `metadata.owner_id` equals the signed-in owner, through `group_registration_email_events(uuid)` (SECURITY DEFINER, owner check, no address, no raw error text). `sent` is shown as "accepted by the mail service", never as delivered.
2. **Participants**: list, count and recipients use only members of this group with `left_at IS NULL` (`activeGroupMembers`). Adding a client who left earlier reuses the same row. Database trigger `group_member_scope` refuses a link when group or client belongs to another account.
3. **Message dialog** (`GroupMessageDialog`): 860 px wide on desktop, full width on phones; subject, rich text (bold, italic, lists, links), template button, recipient selection with count, preview, confirmation step, per-recipient result.

## Email linkage
- Before this change log rows carried only template, recipient and a random message id — no application, group or owner. They cannot be linked exactly, so they are not shown (never matched by address). This includes the three confirmations sent on 28 December 2026.
- New rows written by `send-group-email` (decision, message) and `send-group-application-notification` (receipt, organizer notice) carry `event_type`, `recipient_role`, `owner_id`, `group_id`, `registration_id`, `client_id`, `subject` (owner-written messages only), delivery key and, on failure, a short error code.
- Keys: `group-reg-<application>-<status>`, `group-application-owner-<application>`, `group-msg-<send id>-<client>` (send id is created when the dialog opens, so a repeated request cannot email twice).

## Server rules for messages (`send-group-email`, kind `group_message`)
Owner's own group only; recipients = active members ∩ selection, archived clients excluded; unknown or foreign ids ignored; empty result → 400 `no_recipients`; HTML sanitized by `_shared/email-html.ts` (allow-list, links http/https/mailto only). The older `message` kind stays for the currently published page. A page with the new dialog talking to the old function gets `invalid_kind` and shows "not released yet" — nothing is sent.

## Release steps (each needs owner approval)
1. Accept the draft → migration 0050 runs on the app's database (index, read-only function, trigger; no rows changed). Rollback: `rollback.sql`.
2. Deploy `send-group-email` and `send-group-application-notification` (the second is still not deployed from `818608aa`: organizer notice + applicant receipt).
3. Publish.
Order 1 → 2 → 3. Until step 2 the dialog cannot send and history shows no new emails.

## Verification
- Deno: `send-group-email/message_test.ts` 7, notification handler 12.
- Vitest: `src/test/groupHistoryAndMessage.test.ts` 9; `emailNoticeUi.test.tsx` 27.
- Draft database, two example practices (`example-data.sql`): 20 checks through the data API as each owner (history isolation, unlinked record not attached, global log unreadable, member lists per group, foreign client/group refused, duplicate refused).
- Browser (example account, email function intercepted): history, older application without emails, pending, participants A/B switch, dialog width, formatting kept, no request before confirmation, payload limited to the selected members, 390 px.

## Manual checklist
- Applications: open a confirmed, a pending and an older application; history under the answers; no email shown where none is recorded.
- Confirm a pending application with "Повідомити листом" on → after deploy, a new email entry appears without reload.
- Participants: count equals rows; switch between two groups; add an existing client; the same client is not offered again.
- Write to participants: recipients and count are this group's; no send without subject, text and the confirmation step; result shows accepted / failed separately.
- Phone width: dialog fits, toolbar wraps.
