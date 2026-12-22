-- CAL-YEAR-01 release steps. ALL EXECUTED on 2026-12-22 with the owner's approval (see README.md); do not run again.
-- 1. Publish the app (new series get the rolling limit; ending a series sets an end date).
-- 2. Apply migration.sql.
-- 3. Dry run — changes nothing, returns counts only:
SELECT public.extend_recurring_series(true);
-- 4. Backfill through the horizon (first real run; safe to repeat):
SELECT public.extend_recurring_series(false);
-- 5. Daily top-up, once a day at 02:41 UTC (1 run per day), no sign-in needed:
SELECT cron.schedule('extend-recurring-series-daily', '41 2 * * *', $$SELECT public.extend_recurring_series(false);$$);
