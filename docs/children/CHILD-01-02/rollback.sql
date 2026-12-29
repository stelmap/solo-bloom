-- Rollback for drizzle/migrations/0050_child_01_02_child_flag_and_guardian_contacts.sql.
-- Removes only what that change added. Guardian contacts and links entered since then are lost; clients are untouched
-- apart from the two added columns. Run only on explicit owner approval.
DROP TABLE IF EXISTS public.client_guardians;
DROP TABLE IF EXISTS public.guardian_contacts;
DROP FUNCTION IF EXISTS public.guard_client_guardian();
DROP FUNCTION IF EXISTS public.guard_guardian_contact();
ALTER TABLE public.clients DROP COLUMN IF EXISTS date_of_birth, DROP COLUMN IF EXISTS is_child;
