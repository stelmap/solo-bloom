# ENG-01 — Celebrate your growth

Status: built in Preview on 16 Dec 2026, not published. No database change was made. No money formula, tax rule or record was changed.

## What exists now

| Part | Where | Notes |
|---|---|---|
| Break-even card | Practice Overview (`/finances`) | Same card component as before, redrawn. |
| Greeting line and "My achievements" button | Dashboard header | No new menu item. The window opens from the button or `/dashboard?achievements=1`. |
| Short message after an action | Every signed-in page | Payment recorded, meeting completed, client added. |
| Achievement notice | Every signed-in page | One notice, with "View". |
| Major celebration | Every signed-in page | Month's expenses covered, personal record. Dismissible. |
| Preview states with fictional data | `/mockups/eng-01` (preview hosts only) | Used for the screenshots. |

## Functional rules

### Break-even card
- Figures are the ones the finance screen already calculates (`monthFigures`): received (net of refunds), entered expenses of the month (paid and unpaid, without taxes), remaining, pending completed payments, remaining after that payment. Nothing is recalculated differently.
- Percentage = received ÷ entered expenses, rounded down. It is shown as it is (125%, 200%); the arc stops at 100. The older capped figure inside the finance calculation is untouched.
- Covered: shows "Above expenses, before tax" instead of "Still to cover". Pending payments for completed meetings stay visible in both states.
- Milestone icons at 25, 50, 75, 100, 150; each has a text label for screen readers.
- Praise line changes at: no payment yet, first payment, 25, 50, 75, 90, 100, 125, 150, 200.
- No expenses entered: no percentage, no milestone, no praise, no trophy — only the call to action "Add expenses".
- Celebrations switched off: the praise line is hidden, figures stay.

### Achievement catalogue and the data each one uses

| Achievement | Verified from | Available today |
|---|---|---|
| First payment | Confirmed payments (no demo rows, no internal prepayment moves) | Yes |
| First client, 10, 50 clients | Client cards (no demo rows); date = the card that reached the number | Yes |
| First completed meeting, 100, 500 | Completed meetings up to today; a group meeting counts once | Yes |
| First completed group meeting | Completed meeting linked to a group | Yes |
| Month's expenses covered | The month's finance figures say "covered" | Yes |
| Personal record | A finished month whose received money is higher than every earlier finished month, with at least three earlier months that had income | Yes |
| Three months in a row covered | Three finished months in a row, once per run, at the third | Yes |
| Public page published | Published state of the page | Yes |
| First visitor, 10, 100, 500 | Public page counting (consented visitors, lower bound: the largest single group, never a sum) | Not measured until the app is published and visits arrive |
| First new client through the public page | Confirmed request with origin "profile" whose client card was created by it | Measured from now on; older requests have no origin |
| 10 clients booked online | Distinct clients with a confirmed online request | Yes |
| Own income goal reached | — | **Not available**: the app stores no income goal of the owner's own; the break-even goal is not reused |

Anything not measured is listed under "Not measured yet" with the reason. It is never shown as zero and never earned.

### When something is celebrated
- **First run for a practice:** everything already true is recorded quietly. No celebration for history.
- **Later:** an achievement that becomes true and was not recorded before is recorded first, then shown. If recording fails, nothing is shown and the next load tries again.
- **One evaluation shows at most** one major celebration and one notice. Several steps of one family at once (first client and 10 clients) → only the highest speaks.
- **More than 3 new achievements in one evaluation** (an import, a large correction) → all recorded quietly.
- **Month-based ones** are celebrated only for the month they can newly happen in: month covered → the current month; record and three-in-a-row → the month that just ended. An older month that becomes true through a correction is recorded quietly.
- **Never twice:** a recorded achievement is not celebrated again — not on refresh, not on another device, not after a refund drops the month below 100% and a later payment lifts it back. A new month can be celebrated again.
- **Corrections:** progress always reflects current data. An achievement that is no longer true disappears from the list; its "already celebrated" note stays.
- **Short messages:** at most one per kind in 10 minutes, so entering several records in a row stays quiet. Imports send none.
- **Switch-off:** "Show celebrations and achievement messages" in the achievements window. Off = no messages, no celebration, no greeting line, no praise line; progress is still counted and recorded.
- **Reduced motion:** no confetti is rendered; the arc does not animate.
- **Tone:** no deadlines, comparisons with others, rankings, or praise for volume of work beyond the listed lifetime counts.

### What is stored
`profiles.onboarding_state.growth` (existing settings field, owner-only): achievement ids, the day each was recorded, the first-run day, and the on/off choice. No names, amounts or client data. Each save re-reads the saved value and merges.

## Acceptance criteria

| # | Criterion | Evidence |
|---|---|---|
| 1 | €420 of €600 → 70%, €180 left, €120 pending, €60 after | unit |
| 2 | Praise changes exactly at the listed thresholds | unit (13 cases), browser M-01 |
| 3 | 125% and 200% shown, arc value 100, surplus shown, pending kept | unit, browser M-02/M-03 |
| 4 | No expenses → call to action only | unit, browser M-04 |
| 5 | First crossing of 100% in the month celebrates once, after it is recorded | browser R-02 |
| 6 | Refresh, second device, refund-and-back: no repeat | unit, browser R-03…R-05 |
| 7 | First run and imports celebrate nothing | unit, browser R-01 |
| 8 | Month rollover allows a new celebration | unit |
| 9 | Unmeasured figures never earned, never zero | unit, browser R-07 |
| 10 | Demo rows, internal prepayment moves, unconfirmed payments never count | unit |
| 11 | Stored note holds ids and days only; the feature saves nothing else | unit, browser R-11 |
| 12 | Six languages, same placeholders, fits 390 px | unit, browser M-08 |
| 13 | Progress bar and milestones named for screen readers; celebration dismissible by button and Escape; no confetti with reduced motion | unit, browser M-07/M-09 |
| 14 | Switch-off is saved and silences greeting, praise and notices | browser R-08…R-10 |

## Tests
- `src/test/growth.test.tsx` — 51 tests (thresholds, duplicates, month rollover, refunds, missing data, privacy, wording, accessibility).
- Browser run with a synthetic practice and every backend call intercepted — 20 checks.

## Not verified
- A real save against the live settings field (all saves were intercepted).
- The short message fired by a real payment, completion or new client in the running app (shown from the preview page and covered by unit tests of the trigger list only).
- Two devices writing in the same second (see blocker 1).
- Safari/iPhone, dark theme.

## Blockers and open decisions
1. **Duplicate-proof recording across devices** needs the table in `ENG-01-proposed-migration.sql` (not applied, needs approval). Until then the settings field is used: correct in normal use, but two devices opening in the same second could both celebrate.
2. **Own income goal**: no such goal exists in the app. Needs a decision on where the owner sets it (a separate small task with a database field).
3. **Visitor achievements** start only after publishing; the count is a safe lower bound.
4. **"Personal record" definition** (received money, at least three earlier months with income) is a working definition for confirmation.
