# ANA-PROD-01 — Admin Analytics: real external production traffic (plan only)

Status: proposed 16 Dec 2026. Nothing implemented, migrated, deployed or written.

## Evidence (closed UTC period 2026-12-09 … 2026-12-15, read-only)
- Lovable project analytics (owner-reported): 124 visitors, 349 page views.
- `user_activity_events`, host solo-bizz.com, rows with a path: 4,687 (events, not page views):
  website_page_view 2,411; landing_view 1,940; calendar_opened 79; auth_page_opened 63; dashboard_opened 56; other 138.
- Same period, stored distinct session ids 55, distinct browser ids 30.
- Other hosts in the same table and period: preview hosts 430 rows, localhost 101.
- 30 days to 15 Dec, production host: 25,903 rows (the page reads at most 5,000).
- Cause of the repeat burst is not established; no bot claim is made.

## Why the numbers differ (explained, not forced to match)
| Dimension | Lovable analytics | Solo .Bizz storage today |
|---|---|---|
| Unit | visit / page view per load | every stored event with a path |
| Identity | new random id per page load, no cookies | browser id + session id, only after analytics consent |
| Population | all published-site visitors | consenting browsers; includes owner/admin, tests |
| Page view | one per navigation | landing_view and website_page_view both fire on `/`; app "…_opened" events also carry a path |
| Range | whole period | newest 5,000 rows only |

## Current defects (confirmed in code)
- `src/pages/AdminAnalyticsPage.tsx`: `.limit(5000)` twice; counts any row with `path` as a view; visitor key mixes `session_id || anonymous_id || user_id || id`; landing step merges three event names.
- `src/lib/analytics.ts`: inserts rows from any host (preview, localhost) and has no event id for dedupe.
- `src/components/RouteAnalytics.tsx`: dedupe only within one mounted component; `/admin` not excluded.

## Target behaviour
1. Default tab "Production traffic": external unique browsers (measured, consenting), visits (sessions), true page views — three separately labelled units; 7/30-day trend; top public pages; top CTA clicks by action id + placement + page; source/UTM; device/country when present; public vs signed-in split. Old funnel moves to a secondary tab labelled "Historical — unreliable".
2. Eligibility (server-side, one definition): host exactly solo-bizz.com or www.solo-bizz.com (www normalised); exclude `/admin*`, `/demo*`, QA routes; exclude sessions linked to an excluded actor (admin role, staff/test/demo tag, `is_demo`, test-run marker) including that session's earlier signed-out events. No IP or discount guessing; unlinked anonymous visitors stay included and are called "measured browsers", never "verified humans".
3. Diagnostics tab (admin only, never merged): excluded totals by exact reason, anomaly flags (e.g. >N identical events per session per minute), coverage caveats (consent, missing ids, history before instrumentation).
4. Events: `page_view` only on eligible navigation; `cta_click` with stable `action_id`, `placement`, `path`; client-generated `event_id` with a unique index for idempotent inserts. Burst handling is diagnostic flagging, not silent dropping of legitimate repeat navigation.
5. Aggregation in the database over the whole range (admin-only functions), practice-independent timezone stated on screen (UTC by default, selectable), same function for screen and CSV. CSV is aggregate only (no ids, emails, IPs), usable in VentiGo.
6. Raw history kept; nothing deleted. Historical rows without `event_id` are deduped only in reporting and marked "pre-instrumentation".

## File candidates
- `src/pages/AdminAnalyticsPage.tsx` (split: new `src/components/admin/analytics/ProductionTrafficTab.tsx`, `DiagnosticsTab.tsx`, `HistoricalFunnelTab.tsx`)
- `src/lib/analytics.ts`, `src/components/RouteAnalytics.tsx`, `src/lib/consent.ts`
- new `src/lib/trafficEligibility.ts` (shared pure rules + tests), `src/hooks/useProductionTraffic.ts`, `src/lib/trafficCsv.ts`
- CTA call sites: `src/pages/LandingPage.tsx`, `src/components/landing/*`, `src/pages/PlansPage.tsx`, `src/pages/AuthPage.tsx`
- Migration (needs approval): `event_id` column + unique index; `analytics_actor_tags` (admin-managed staff/test/demo tags, admin-only RLS); admin-only functions `admin_traffic_summary`, `admin_traffic_breakdown`, `admin_traffic_diagnostics`; supporting index on (domain, created_at).
- Tests: `src/test/trafficEligibility.test.ts`, `src/test/productionTrafficAggregation.test.ts`.

## Required tests (synthetic data only)
External consenting browser on production counted; owner signed-out then linked admin session fully excluded; staff/test users, preview, localhost, demo, QA excluded; anonymous unlinked external visitor kept; duplicate event id and a click do not add a view; a second real navigation does; >5,000 events reconcile with a direct count; UTC day boundary (23:59:59 / 00:00:00) and selected timezone; CSV equals screen; 7-day comparison with Lovable figures with differences listed by unit and population, no personal data.

## Staged release and rollback
1. Additive migration + functions (no behaviour change). 2. New tab behind admin-only flag beside the old page. 3. New tracking fields in preview, then production. 4. Make the new tab default. Rollback: flag off restores the old page; columns/functions are additive and can stay unused; no data is rewritten.

## Authorisation needed later
Approval of the live database migration above; approval to publish the frontend; owner decision on timezone default and on who is tagged staff/test; confirmation that the cookie-consent rule stays as is.
