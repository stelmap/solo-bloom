# FIN-UX-03 — what changed, and known limits left for a separate fix

Owner scope correction (16 Dec 2026): **no formula changes**. Screens were rearranged and explained; every number comes from the calculation that existed before.

## Screens
- **Year forecast** (`/finances/overview`): annual chart kept; annual table replaced by twelve month cards (4 / 2 / 1 per row); monthly KPI row, income composition row and the old overview block removed. Chart, cards and the month details use the same `monthsData` rows in `FinancialOverviewPage.tsx` (unchanged).
- **Costs** (`/finances/cost-efficiency`): one page. Month block (totals, categories, cost per completed meeting) on top; below it the retained charts — cost dynamics, cost pressure, cost per meeting vs occupancy — each with a plain-language legend. Removed: savings opportunity, expense growth, break-even occupancy, the duplicate category bar chart, the duplicate paid-cost trend, the insights table.
- **Practice Overview** (`/finances`): coverage card redrawn with a circular progress; same `coverage` figures from `src/lib/finUx.ts`.
- **My public page**: publication state, measured visits, requests through the booking link (requests, confirmed meetings, unique clients, new vs existing, waiting, cancelled, profile vs direct).

## Limits of the current formulas (reported, not changed)
1. Quarterly tax is shown in the month it is paid (January, April, July, October) on the whole previous quarter's income — not spread over the months it was earned.
2. A tax rule set "on profit" is calculated on income.
3. Future months count every non-cancelled meeting at full price, including prepaid and partly paid ones (the paid part of a partly paid scheduled meeting is not stored: 15 such meetings, no linked payment rows, at the time of the check).
4. Future months include only repeating expenses already created; one-off future expenses and averages of irregular costs are not included.
5. The current month's income is money received only; expected payments are shown beside the result, not inside it.
6. Group meetings: the stored meeting price is counted once. Stored prices do not consistently equal price per participant × participants, so the meaning (per meeting or per participant) is unresolved.
7. Costs page: the month block divides paid costs by completed meetings; the dynamics chart divides all recorded costs (taxes included, by planned date) by meetings whose time has passed. Both are explained on the page.
8. Cost pressure for a year in progress includes future expenses already entered.

## Public page analytics
- Database: migrations `0046_public_page_events` and `0047_booking_request_origin`, applied 16 Dec 2026 (reviewed copies with rollback in `docs/finance/FIN-UX-03/`).
- App: `src/lib/publicPageTracking.ts` — sends only on solo-bizz.com / www.solo-bizz.com, only after the visitor accepted analytics, never for the owner's own signed-in visits. The origin label of a booking travels in the link (`from=profile`), with no stored identifier.
- Not excluded reliably: the owner browsing signed out, scripted traffic (ANA-PROD-01).
