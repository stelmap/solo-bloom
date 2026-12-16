# FIN-UX-01 — Practice Overview, forecast, costs, client source and public page

Status (updated 16 Dec 2026): **implemented on the real screens in Preview with decisions D1–D10** (see roadmap.md; public-page tracking still a plan). Original status: **specification + clickable mockups only (2026-12-16).** No live page, calculation, database object, payment, invoice or tracking setting was changed. Mockups use fictional data and are reachable on preview hosts only: `/mockups/fin-ux-01/{overview|forecast|costs|client-edit|client-new|public-page}` (`?lang=uk|en|ru|pl|fr|de`, `?s=` scenario, `?p=` public-page state).

## 1. Audit of what exists today (read-only)

| Area | Finding | Evidence |
|---|---|---|
| `/finances` (`PracticeOverviewPage.tsx`, 603 lines) | "Expenses" = every non-template, non-cancelled expense dated in the period, **paid and unpaid together**. No coverage figure. Shows health trend, needs-attention, **top clients by revenue** and an income-distribution donut. | lines 92–106, 240–270, 462, 499 |
| `/finances/overview` (`FinancialOverviewPage.tsx`, 714 lines) | Forecast = confirmed + expected − planned expenses − **taxes** (taxes are subtracted inside the headline). "Tax"-category expenses are treated as taxes, not expenses. Month and year scopes. | lines 165–170, 306–314 |
| `/finances/cost-efficiency` (`CostEfficiencyPage.tsx`, 540 lines) | Primary view holds average price, capacity, **cost pressure gauge, cost vs occupancy, ideal meetings, savings**. | lines 125, 145–209, 335–438 |
| Expense paid state | Two fields: `payment_status` and `instance_status`/`paid_date`. Live counts: 308 paid, 844 unpaid rows → "paid" depends on owners marking expenses. | `expenses` columns; aggregate count |
| Currency | One practice currency (`profiles.currency`); `income` and `expenses` rows carry **no currency**. | `useCurrency.ts`, `expenses` columns |
| Prepayment | Revenue helpers already exclude `prepayment_withdrawal` rows. | `clientSources.ts:40` |
| Sources | `client_sources` is per practice (owner-only access); **no standard list is seeded** (8 rows in total across all practices). `SourcePicker` is a plain select with a "+" dialog, used by create and edit; changing the source clears campaign and referral **silently**. Types: referral, social, paid_ads, organic_search, website, event, partnership, directory, other. | `SourcePicker.tsx`, `clientSources.ts:3` |
| Client forms | Create (`ClientsPage.tsx`) has name, phone, email, notes, telegram, language, source. Edit (`ClientDetailPage.tsx`) adds country (stored in `billing_country`), third-party payer, flexible price and email invitation as top-level switches. | lines 285–305 / 1071–1150 |
| Public page | `/therapist/:slug` → "Book" navigates to `/book/:token?lang=`. Page views are stored as `website_page_view` rows (≈222 rows / 15 browsers on `/therapist/…`, ≈595 / 41 on `/book/…`, all-time) but **only admins can read them**; they depend on analytics consent and hold no bot/test exclusion (see ANA-PROD-01). Lovable events: `project.booking_link_opened`, `project.booking_link_copied`. **No "Book" click event.** `session_booking_requests` has status, `client_id`, `link_id` but **no field saying whether the visitor came from the public page or a direct link.** | `PublicTherapistProfilePage.tsx:63`, policies on `user_activity_events`, `.lovable/events.json` |

Not verified in this audit: how refunds are stored in `income`; whether group participant payments appear as one or several `income` rows per meeting.

## 2. KPI specification

All money KPIs: practice currency only; period = selected calendar month in the practice timezone; "as of" = today for the current month, month end for past months.

| KPI | Source | Date used | Formula | Included | Excluded | Empty state | Drill-down |
|---|---|---|---|---|---|---|---|
| Received | confirmed `income` | payment date | Σ receipts − Σ refunds, 1st → as-of | prepayments on the day received; cancellation fees paid | `prepayment_withdrawal` rows, expected money, other currencies | €0 | list of receipts |
| Expenses paid | `expenses` marked paid | expense date (decision D2) | Σ paid | recurring instances | templates, cancelled, Tax category | €0 | list by category |
| Total month expenses | `expenses` | expense date | paid + unpaid | — | taxes, cancelled | "not entered yet" vs "no expenses" (D1) | Costs screen |
| Coverage % | above | — | floor(received ÷ total × 100), capped at 100 | **actual money only** | expected payments | no bar when total is unknown or zero | — |
| Remaining | above | — | max(0, total − received) | — | — | hidden | — |
| Pending | completed meetings ≤ as-of with unpaid part | meeting date | Σ (price − paid) | partial remainder; group participant debts | future meetings, uncharged cancellations, meetings covered by prepayment | "all completed sessions are paid" | meeting list |
| Remaining after payment | — | — | max(0, remaining − pending) | — | — | hidden | — |
| Difference | — | — | received − expenses paid | — | unpaid expenses, taxes | €0 | — (label: not a bank balance) |
| Paid cancellation fees | charged cancellations | meeting date | Σ unpaid fee | — | — | row hidden | list (separate from unpaid sessions) |
| Forecast at month end | — | — | difference + pending + expected future − unpaid expenses | scheduled meetings after as-of | meetings funded by prepayment, taxes (D3) | — | per line |
| Taxes (estimate) | existing tax settings | existing rule | unchanged existing calculation | — | never added to expenses | hidden when no tax rule | existing tax lines |
| Avg paid cost per completed meeting | — | same month | expenses paid ÷ completed meetings | individual + group meetings; **group = 1 meeting** (D4) | cancelled, future | "no completed sessions yet" | — |
| New clients by source | `clients` | `created_at` | count of unique cards per current `source_id`; % of total | unspecified as its own row | archived-then-reactivated counted once | "no new clients yet" | Sources page |

Demo month (December 2026, as of 16 Dec): received €420, paid €300, unpaid €300, total €600 → 70%, €180 left, €120 pending (2 sessions), €60 after payment; difference +€120; forecast 120 + 120 + 0 − 300 = **−€60**; after the €120 payment 240 + 0 + 0 − 300 = **−€60**, coverage 90%, €60 left; cost per meeting 300 ÷ 10 = €30. For the forecast to equal −€60 with these inputs, **expected money from future sessions must be €0** — the demo month has none scheduled; scenario `future` shows two scheduled sessions (+€120 → +€60).

## 3. Screens

1. **Practice Overview** — month + as-of; coverage card; Received / Expenses paid / Difference; one "completed sessions not paid" row; one received-vs-paid trend; compact "Where new clients come from"; compact "My public page". Removed: top clients by revenue, duplicate debt and unpaid-session blocks. Optional income goal stays a separate card (not in the mockup: no existing goal definition was audited beyond `breakeven_goals`).
2. **Forecast** — the four lines above with drill-downs, result, taxes on their own card, prepayment note.
3. **Costs** — paid, unpaid, categories, average paid cost per completed meeting with the unit stated. Removed from the primary view: savings, ideal meetings, minimum price, current average price, cost pressure, occupancy.
4. **Client create/edit** — three blocks (Contacts; How to communicate; Where did the client hear about you?) + collapsed "Special conditions" with a summary when active. Source = searchable list over the existing `client_sources` rows, custom source added inline without leaving the form, optional "who referred" only for referral sources, campaign only when the source has one. Changing the source shows what will be cleared, with Undo. One Save; existing email validation and billing rules unchanged.
5. **Where new clients come from** — as specified in the KPI table; expenses, campaigns and ROI stay on the existing Sources page. Online booking never sets a source.
6. **My public page** — public page and direct link are separate funnels; a rate is shown only when both steps were measured for the same group; "No data" is never shown as 0; four empty states.

## 4. Tests

- `src/test/finUx.test.ts` (17): demo month figures, after-payment invariance, 100%, no expenses vs not entered, future meetings, partial payment, prepayment, refund, month boundary/as-of, currencies, taxes/cancellations, unique new clients, source correction, funnel rates, preview-only host rule.
- Browser run `/tmp/browser/finux/check.py`: every screen and scenario, drill-down, source change explanation, validation, custom source, four public empty states, six languages at 390 px, zero backend writes.

## 5. Decisions needed before building on real data

- **D1** How to tell "no expenses this month" from "not entered": needs an explicit owner confirmation stored somewhere (database change), or treat every month without expense rows as "not entered".
- **D2** Which date places a paid expense in a month: planned expense date (today's behaviour) or the date it was paid.
- **D3** Forecast headline before taxes (mockup) or after taxes (today's page).
- **D4** Cost per meeting: group meeting = 1 (mockup) or per participant attendance.
- **D5** Standard source list: today no practice has it. Offer it as suggestions that create the practice's own row on first use (no database change), or seed rows for every practice (data write).
- **D6** Public page figures: visitors/page views need an owner-scoped summary function over existing events; "Book" clicks and page-vs-direct origin need one new event and one new request field. All are tracking/database changes requiring approval. Until then only bookings (requests, confirmed, new vs existing, pending, cancelled) can be shown from existing data, without the page/direct split.
- **D7** Internal/test/bot exclusion for public-page traffic depends on ANA-PROD-01.
- **D8** Refunds and multi-currency: rows have no currency today; confirm whether multi-currency is in scope at all.
- **D9** Wording: "сесія" (used in the mockups, as in the latest card feedback) or "зустріч" (earlier rule).
- **D10** Income goal card: which existing goal it should read.
