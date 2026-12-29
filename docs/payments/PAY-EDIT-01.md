# PAY-EDIT-01 — edit a recorded payment before the meeting is completed

Draft only. No schema change, no live data, nothing deployed or published.

## What it does
- Appointment card → Session tab lists each receipt recorded for a scheduled / confirmed meeting (amount, date, method, share on this meeting, invoice number) with "Change payment".
- The window edits that one receipt: amount, payment date, method, optional reason. Prefilled from the receipt; the meeting price is shown read-only.
- Save writes: the receipt row (only if unchanged since the form was opened), its share on this meeting, the prepayment note of that receipt, one audit entry (`income_audit`, old → new amount / date / method, reason), then the existing status recalculation for the meetings that receipt pays.
- Never written: other receipts, other meetings' shares, invoices, the meeting's price / date / status.

## Rules (src/lib/sessionReceiptEdit.ts)
- New amount goes to this meeting first (up to price minus other receipts), the rest stays the client's prepayment — same rule as "Add payment" from the card.
- Money the receipt already gives to other meetings, or that settled an opening debt, is fixed. A smaller amount is refused with a link to Payments.
- Shared receipts, prepayment effects and invoiced receipts require an explicit confirmation of the shown effect.
- Refused here: completed / cancelled meetings (earlier actions stay), group meetings, unconfirmed receipts, prepayment movements, old receipts tied to a meeting without a share row (link to Payments).

## Invoices — owner decision pending
Every new confirmed receipt gets its invoice at once, and the app has no invoice correction document. `INVOICED_RECEIPT_POLICY`:
- `confirm` (built): the invoice stays exactly as issued; the user is told invoice and payment will differ and must confirm; the audit entry records the invoice left unchanged.
- `block`: invoiced receipts cannot be edited from the card (in practice nearly all of them).

## Checks
- `src/lib/sessionReceiptEdit.test.ts` — 12 rule tests.
- 26 scenario checks against the draft's own data through the real save path (two example accounts): 150 → 100 → 150, two receipts, shared receipt, overpayment, completed / cancelled, other account, stale form / second click, invoice count and history, totals.
- One window opened and saved in the running draft.

## Limits
- The save is a sequence of writes with undo on failure, not one database transaction; an atomic version needs a database function (schema change, not done).
- Completed / cancelled meetings still use the earlier "Edit payment" (paid / unpaid switch that replaces the meeting's receipts).
- Group meetings are not covered.
