-- CHILD-07 correction (owner, 29 Dec 2026): the parent-meeting reminder is configured per child–guardian link.
-- NULL parent_meeting_every = no reminder. It is the practitioner's own Dashboard reminder and has nothing to do
-- with receives_reminders (permission to message the guardian).
ALTER TABLE public.client_guardians
  ADD COLUMN IF NOT EXISTS parent_meeting_every integer CHECK (parent_meeting_every IS NULL OR parent_meeting_every BETWEEN 1 AND 104),
  ADD COLUMN IF NOT EXISTS parent_meeting_since date CHECK (parent_meeting_since IS NULL OR parent_meeting_since >= DATE '1900-01-01'),
  ADD COLUMN IF NOT EXISTS parent_meeting_joint boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.client_guardians.parent_meeting_every IS 'CHILD-07: remind the practitioner after this many held child-only meetings since the last held meeting with this guardian; NULL = off.';
COMMENT ON COLUMN public.client_guardians.parent_meeting_since IS 'CHILD-07: child meetings before this date are not counted.';
COMMENT ON COLUMN public.client_guardians.parent_meeting_joint IS 'CHILD-07: a joint meeting (child + this guardian) also counts as the parent meeting.';

COMMENT ON COLUMN public.child_parent_work.cadence_enabled IS 'DEPRECATED: replaced by client_guardians.parent_meeting_every';
COMMENT ON COLUMN public.child_parent_work.cadence_mode IS 'DEPRECATED: replaced by client_guardians.parent_meeting_every';
COMMENT ON COLUMN public.child_parent_work.cadence_every IS 'DEPRECATED: replaced by client_guardians.parent_meeting_every';
COMMENT ON COLUMN public.child_parent_work.guardian_link_ids IS 'DEPRECATED: replaced by client_guardians.parent_meeting_every';
COMMENT ON COLUMN public.child_parent_work.start_date IS 'DEPRECATED: replaced by client_guardians.parent_meeting_since';
COMMENT ON COLUMN public.child_parent_work.count_joint IS 'DEPRECATED: replaced by client_guardians.parent_meeting_joint';