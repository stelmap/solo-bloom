-- CHILD-03 rollback (this draft only; never run on the app without the owner's approval).
-- 1. Restore extend_recurring_series from drizzle/migrations/0049_cal_year_01_recurring_series_continuation.sql
--    (the version without includes_child / guardian_link_ids) BEFORE dropping the columns.
-- 2. Then:
DROP TRIGGER IF EXISTS ab_family_participants ON public.appointments;
DROP TRIGGER IF EXISTS ab_family_participants ON public.recurring_rules;
DROP FUNCTION IF EXISTS public.guard_family_participants();
-- The columns hold who took part in family meetings; dropping them loses that record
-- (meetings, prices and payments stay). Keep them unless the owner confirms.
-- ALTER TABLE public.appointments   DROP COLUMN includes_child, DROP COLUMN guardian_link_ids;
-- ALTER TABLE public.recurring_rules DROP COLUMN includes_child, DROP COLUMN guardian_link_ids;
