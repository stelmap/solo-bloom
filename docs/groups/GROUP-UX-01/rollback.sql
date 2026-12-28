-- Reverses drizzle/migrations/0050_group_registration_email_history.sql. No rows are changed by either script.
DROP TRIGGER IF EXISTS group_member_scope ON public.group_members;
DROP FUNCTION IF EXISTS public.guard_group_member_scope();
DROP FUNCTION IF EXISTS public.group_registration_email_events(uuid);
DROP INDEX IF EXISTS public.idx_email_send_log_registration;
