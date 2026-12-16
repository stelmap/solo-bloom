# CAL-UX-04 — remaining calendar blockers: migration packages

Status: **proposed, nothing applied.** Each package is separate and can be approved, declined or rolled back on its own. They supersede `docs/calendar/CAL-UX-03-proposed-migrations.sql`.

| # | File | What it unlocks | Tables / functions | Money touched | Approval |
|---|------|-----------------|--------------------|---------------|----------|
| 1 | `01-calendar-color.sql` | Colour for one meeting in the Appointment tab | `appointments` + 1 nullable column | no | separate |
| 2 | `02-cancellation-notice.sql` | Notice hours editable in Settings, inherited by meetings, frozen on cancellation | `profiles` + 1 column (default 24), `appointments` + 1 nullable column | no | separate |
| 3 | `03-cancellation-fee-status.sql` | Cancellation fee paid (also partially) through the standard Add payment window | `recalc_appointment_payment_status` (one added branch) | status only | separate |
| — | PAY-01 Stage 2 (below) | All-or-nothing, duplicate-proof receipt saving | new function + `income.request_key` | yes | separate, not requested here |

Suggested order: 1 and 2 in any order; 3 last. None depends on another.

## PAY-01 atomic / idempotent receipt — dependency review

What exists today (verified in code and live schema, unchanged by CAL-UX-04):
- A receipt is saved by `useSaveIncomeConfirmation` as a chain of browser requests: payment row → links to meetings → prepayment remainder → expected-payment updates → status recalculation. If one step fails midway, earlier steps stay saved.
- Duplicate protection is a double-click lock in the window plus the unique index `income_dedup_uniq (user_id, appointment_id, client_id, amount, date)`, which only applies when the payment row carries a meeting id. Receipts from the Add payment window do not carry one.
- The invoice comes from the trigger on `income` (one per payment row, de-duplicated by payment id). So two payment rows from a repeated request would mean two invoices.

How each calendar item relates:
- Package 1 (colour) and package 2 (notice): **no dependency.** They never save a receipt.
- Package 3 (fee status): **works without Stage 2**, but routes one more kind of payment (cancellation fees, including partial ones) through the non-atomic chain. Same risk level as paying a completed meeting today — not a new risk, a wider use of the existing one.
- Meeting-first receipts from the card (CAL-UX-03, already in Preview): same chain, same limits.

What Stage 2 would add (described in `docs/payments/PAY-01-plan.md`, still unapproved, no SQL prepared here because decisions A, C, D, E of PAY-01 shape the function):
- `income.request_key uuid` + unique index `(user_id, request_key) WHERE request_key IS NOT NULL` — a repeated submit returns the first payment.
- One owner-checked function that stores the payment, links, remainder, expected-payment changes and status recalculation in one transaction under a per-client lock.
- Rollback: the hook returns to the current chain; the column and index can stay unused.

Recommendation: packages 1–3 can be approved before Stage 2 for Preview testing. Before the session-payment flow and package 3 go to the published site, either approve Stage 2 or accept in writing that a failed save can leave a half-saved receipt that needs manual correction.

## What needs whose approval

1. Package 1 — owner approval to add one column to the live database.
2. Package 2 — owner approval to add two columns; also confirm 24 h as the default and the 0–720 h range.
3. Package 3 — owner approval to change one live money-status function.
4. PAY-01 Stage 2 — separate approval, after the open PAY-01 decisions.
5. Publishing any of the app work — separate approval, as always.

## Done in Preview without database changes (CAL-UX-04)

- Supervision groups: the card's Attendance tab now has the same participation choice (active work / observer / not applicable) as the group page, through the same existing save.
- `effectiveNoticeHours()` in `src/lib/meetingCard.ts`: one tested place that decides the notice hours (meeting value → practice value → 24). The card reads it, so package 2 needs no change to the charge rule.
- Pair meetings and group supervision checked with synthetic records (see the report).
