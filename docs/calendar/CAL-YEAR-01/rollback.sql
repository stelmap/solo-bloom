-- CAL-YEAR-01 rollback. Meetings already added by the job stay (they are ordinary
-- meetings); this only removes the job, the functions and the watermark.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'extend-recurring-series-daily';
DROP FUNCTION IF EXISTS public.extend_recurring_series(boolean, uuid, date);
DROP FUNCTION IF EXISTS public.recurring_series_horizon(date);
ALTER TABLE public.recurring_rules DROP COLUMN IF EXISTS generated_until;
