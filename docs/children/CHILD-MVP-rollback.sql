-- Rollback for CHILD-MVP-migration.sql. Removes only what that file added.
DROP TABLE IF EXISTS public.recurring_rule_guardians, public.appointment_guardians, public.client_guardians, public.guardian_contacts;
DROP FUNCTION IF EXISTS public.guard_rule_guardian_owner(), public.guard_appointment_guardian_owner(), public.guard_client_guardian_owner();
ALTER TABLE public.recurring_rules DROP COLUMN IF EXISTS participant_mode;
ALTER TABLE public.appointments DROP COLUMN IF EXISTS participant_mode;
ALTER TABLE public.clients
  DROP COLUMN IF EXISTS is_child, DROP COLUMN IF EXISTS date_of_birth, DROP COLUMN IF EXISTS became_adult_at,
  DROP COLUMN IF EXISTS parent_meeting_interval_weeks, DROP COLUMN IF EXISTS parent_meeting_start_date,
  DROP COLUMN IF EXISTS parent_meeting_counts_joint;
