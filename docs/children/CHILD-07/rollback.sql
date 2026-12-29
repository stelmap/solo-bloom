-- CHILD-07 rollback (this draft only; never run on the app without the owner's approval).
-- Removes the private parent-work notes and rhythm settings. No meeting, payment or client row is touched.
DROP TABLE IF EXISTS public.child_parent_work;
DROP FUNCTION IF EXISTS public.guard_child_parent_work();
-- 0053: the per-guardian reminder fields (settings only).
ALTER TABLE public.client_guardians
  DROP COLUMN IF EXISTS parent_meeting_every, DROP COLUMN IF EXISTS parent_meeting_since, DROP COLUMN IF EXISTS parent_meeting_joint;
