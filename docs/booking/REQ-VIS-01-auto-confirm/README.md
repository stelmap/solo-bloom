# REQ-VIS-01 — automatic confirmation without a meeting (28 Dec 2026)

## Defect (reproduced on a disposable local database with the live function text)
Link in automatic mode + known client + practice with no service: the request was stored as `confirmed`, no meeting was created (`appointments.service_id` is required), and the page and email told the client the meeting was confirmed. Second false message found on the way: automatic link + new person → request `needs_linking`, but the page said "confirmed" because it read the link mode, not the request status.

Live data, read-only counts on 28 Dec: 95 confirmed requests, 0 without a meeting; 1 active automatic link, its owner has a service. No record needs repair.

## Fix in Preview (code, effective after publishing / function deploy)
- Page (`src/lib/bookingOutcome.ts`, `PublicBookingPage`): "confirmed" only for a request stored as confirmed; if the email function reports no meeting, the page falls back to "request received". Effective on publish.
- Email function `send-booking-confirmation-email`: a confirmed request with no meeting gets no confirmation (`sent: false, reason: no_appointment`), also on owner retry; the inbox shows a six-language reason. Effective after the function is deployed (not deployed).
- Until the database fix below is applied, such a request is still stored as `confirmed` and therefore is not in the "needs action" list.

## Prepared database fix — NOT applied
`migration.sql` replaces only `public_create_booking_base`: confirmed only when a service exists, meeting created in the same transaction, otherwise the request waits for approval; `requires_approval` follows the request status. `rollback.sql` restores the live text. BOOK-DUR-01 (unapplied) replaces the same function — re-base whichever goes second.

## Checks actually run
- Local PostgreSQL 18, `test-schema.sql` + `test.sql`, synthetic rows: live text → 1 confirmed request without a meeting; prepared text → 0, automatic+service still creates exactly one meeting at the service price, manual link unchanged, second booking of the same time refused; rollback loads.
- Deno handler tests 9/9 (mail captured on 127.0.0.1). Vitest `bookingOutcome.test.ts` 6/6.
- Not run: browser run of the booking page, any real email, Safari/iPhone, the published site, payment → Income step.
