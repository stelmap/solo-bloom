# PAY-01 — Register payment: record newly received money

Status: plan only. Nothing was edited, migrated, deployed or written to real data.

## What the screen does today (confirmed by reading the code and opening it with synthetic data)

Screenshot: `pay-01-register-payment-current.png` (opened from a completed, unpaid €80 meeting of a synthetic client who also owes €80 + €50 + €80 on three older meetings).

- The window is titled "Link payment to sessions"; the buttons are "Back" and "Save income". It is the second step of the Payments "Add income" wizard, reused as-is.
- Client, amount (the meeting's outstanding €80), today's date and the default payment method are prefilled. The date is editable.
- Only the meeting the card was opened from is ticked. The three older debts are listed but not ticked; the owner has to tick rows or press "Auto-allocate".
- The amount is shown twice (summary strip and field); wording says "sessions" instead of "meetings".
- Money not linked to any meeting is saved as the client's prepayment (this part already matches the request).

## What already matches the request (no change planned)

- One receipt = one payment record = one invoice. The invoice is issued by the existing database trigger once per payment, for the received amount, never per allocation; reprocessing the same payment returns the same invoice. Invoice numbering and issue-date rules are untouched.
- Partial payment updates the meeting status and the expected payment (the old expected payment is closed and a new one is created for the rest).
- Future meetings are never offered for allocation in this window.
- Completing a meeting stays independent of payment (card rule from the redesign is not touched).

## Gaps against the request (confirmed)

1. No automatic oldest-first preview; allocation is manual ticking.
2. The saving is a chain of separate requests from the browser (payment, audit, allocations, prepayment, expected payments, status recalculation). It is not atomic, and nothing prevents the same receipt being stored twice apart from the button being disabled while saving.
3. Existing prepayment balance is not shown in the window, so the owner cannot see that it is separate from the new money.
4. Cancellation charges: cancelled meetings are excluded from the list, so a cancelled meeting that still owes money cannot receive the new payment here (it currently goes through "Edit payment" on the card).
5. Group participant debts appear in the list under the group meeting's ID. Saving against such a row would link the money to the shared group meeting instead of the participant's own payment record. The card already hides Register payment for group meetings, but the Payments entry points do not.
6. Opened from a scheduled future meeting, the meeting is not in the list, so the whole amount silently becomes general prepayment.

## Proposed behaviour

```text
Register payment                                   [x]
Synthetic Client
Amount received [ 80.00 ]   Date [ today ]   Method (Cash) (Bank transfer)
Quick fill:  This meeting €80   |   Everything owed €290

How this payment will be applied
  Nov 25  Consultation   owed €80   -> €80
  Dec 2   Consultation   owed €50   -> €0
  Dec 9   Consultation   owed €80   -> €0
  Dec 16  This meeting   owed €80   -> €0
  Prepayment                          €0
  [Change allocation]

Existing prepayment balance: €0 (not used by this payment)   [Apply existing balance]

                                   [Cancel] [Register payment]
```

- Title and button "Register payment"; "meetings" wording; amount shown once; six languages.
- Opened from a card: client fixed, amount = outstanding of that meeting, date = today (editable), default method.
- The preview recalculates on every amount change: oldest eligible charge first, the current meeting in its date order, the rest as prepayment. Partial amounts mark the last touched meeting as partially paid.
- "Change allocation" reveals the existing tick-and-edit table for owners who want an explicit split. An explicit split is never overwritten by the automatic preview until the owner presses "Reset to automatic".
- "Apply existing balance" stays a separate secondary action and uses the existing balance-to-debt function; it creates no payment and no invoice. New money and existing balance are never mixed in one save.
- Eligible charges: completed meetings with unpaid, awaiting-payment or partially paid status; cancelled or no-show meetings only when they carry a charge (awaiting-payment or partial status, never "not applicable").
- Not eligible: future meetings, cancelled without charge, group participant debts (shown as a read-only line "Group payments are recorded in Participant billing"), opening debts (separate ledger, unchanged).
- Same window and same save for every entry point: meeting card, Payments > Add income (step 2), Payment audit > New payment. Editing an existing payment keeps its current screen and rules.

## Decisions needed from the owner

A. Order versus default amount. With the default amount (this meeting's €80) and strict oldest-first, the €80 goes to the oldest debt and the meeting the owner opened stays unpaid. The existing "mark as paid" rule in Payments does the opposite on purpose: the meeting being paid first, then older debts.
   - A1 (as requested, recommended): strict oldest-first, with a clear note "This meeting stays unpaid" and the quick fill "Everything owed".
   - A2: this meeting first, then oldest.
B. Scheduled meeting not yet held. A1-style: older debts first, then this one meeting as an advance payment (existing "paid in advance" rule), never other future meetings. Alternative: everything beyond past debts becomes general prepayment.
C. Backdated payment date. Proposed: the date does not restrict which past meetings can be covered (a payment dated before a meeting may still cover it), as today. The invoice issue date stays the day of issuing; the payment date is stored separately, as today.
D. Cancellation charges included in automatic allocation (proposed yes, only when a charge exists).
E. Group participant debts stay out of this window in PAY-01 (proposed yes).

## Stages

Stage 1 — no database change, preview only
- New pure allocation helper and its tests.
- Rebuild the "new payment" half of the existing window around the preview; keep the table behind "Change allocation".
- Show existing balance and the separate "Apply existing balance" action.
- Exclude group rows, include charged cancellations.
- Second-click guard in the browser. Saving still uses today's shared save, so it is still not atomic.

Stage 2 — needs approval for a live database change
- One database function that stores the payment, audit entry, allocations, prepayment remainder, expected-payment updates and status recalculation in a single transaction, owner-scoped, under a per-client lock, re-checking each meeting's remaining debt at save time.
- A request key column with a unique index on payments, so a repeated submit returns the first payment instead of creating a second one (and therefore a second invoice).
- The shared save hook calls this function; all entry points benefit.

## Technical details

Files to change
- `src/lib/paymentAllocation.ts` (new): `planPaymentAllocation({ amount, charges, currentAppointmentId, order })`, `isEligibleCharge`.
- `src/test/paymentAllocation.test.ts` (new).
- `src/components/IncomeConfirmationDialog.tsx`: add-flow branch only; edit branch untouched.
- `src/lib/incomeFlowCopy.ts`: new strings, six languages.
- `src/lib/incomeAppointmentFilters.ts`: charged-cancellation predicate that ignores `not_applicable`.
- `src/components/SessionDetailSheet.tsx`: pass the current meeting for scheduled meetings (decision B) and refresh after save.
- `src/hooks/useData.ts` (`useSaveIncomeConfirmation`): Stage 1 unchanged apart from a single-flight guard; Stage 2 switches to the new function.
- Stage 2 migration: `register_client_payment(...)` function, `income.request_key` + unique index `(user_id, request_key)`.

Unchanged: `_issue_payment_invoice`, `_next_invoice_number`, `create_confirmed_payment_invoice` trigger, `apply_payment_to_client_debts`, `consume_client_credit_for_appointment`, group completion and participant billing, `completionRoute`.

Observation, not part of this change: invoices created from this window carry the generic service text "Payment" because the payment is not tied to one meeting; this is existing behaviour and stays.

Tests (synthetic data, saves intercepted)
- Unit: exact amount; partial; several debts; excess to prepayment; no debts (all prepayment); existing balance untouched and not double counted; charged cancellation included, uncharged excluded; future excluded; group row excluded; manual override respected; rounding to cents.
- Browser: card, Payments wizard and Payment audit entry points; duplicate submit sends one payment; one payment and one invoice trigger per save; meeting status and outstanding after exact/partial; Dashboard and Payments totals refresh; edit-payment screen unchanged; 390px and six languages.
- Stage 2 only: transaction rollback on failure, repeated request key, two owners cannot touch each other's rows.

## Blockers

- Atomic and idempotent saving cannot be delivered without the Stage 2 live database change; it needs explicit approval.
- Decisions A and B change which meeting ends up paid, so they are needed before Stage 1.
- Not verified in this turn: a real save, real invoice creation and real Dashboard totals (all writes were intercepted).
