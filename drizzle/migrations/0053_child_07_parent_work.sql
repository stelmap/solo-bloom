-- CHILD-07 (packages 3+4): private parent-work notes and the optional parent-meeting rhythm of one child.
-- Counters and "due" are always derived from the meetings themselves; nothing here stores a count.

CREATE TABLE public.child_parent_work (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  client_id uuid NOT NULL UNIQUE REFERENCES public.clients(id) ON DELETE CASCADE,
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 20000),
  cadence_enabled boolean NOT NULL DEFAULT false,
  cadence_mode text NOT NULL DEFAULT 'sessions' CHECK (cadence_mode IN ('sessions','weeks','months')),
  cadence_every integer NOT NULL DEFAULT 5 CHECK (cadence_every BETWEEN 1 AND 104),
  guardian_link_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  start_date date CHECK (start_date IS NULL OR start_date >= DATE '1900-01-01'),
  count_joint boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.child_parent_work IS 'CHILD-07: practice-private notes on work with parents and the parent-meeting rhythm of one child. Never sent or synced anywhere.';
COMMENT ON COLUMN public.child_parent_work.guardian_link_ids IS 'client_guardians.id whose meetings satisfy the rhythm; empty = any guardian of this child.';

CREATE INDEX child_parent_work_user_idx ON public.child_parent_work (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.child_parent_work TO authenticated;
GRANT ALL ON public.child_parent_work TO service_role;
REVOKE ALL ON public.child_parent_work FROM anon;

ALTER TABLE public.child_parent_work ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read own parent work" ON public.child_parent_work FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add own parent work" ON public.child_parent_work FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners edit own parent work" ON public.child_parent_work FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete own parent work" ON public.child_parent_work FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.guard_child_parent_work()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_owner uuid; v_child boolean;
  v_ids uuid[] := COALESCE(NEW.guardian_link_ids, '{}'::uuid[]);
BEGIN
  NEW.guardian_link_ids := v_ids;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.client_id IS DISTINCT FROM OLD.client_id THEN
      RAISE EXCEPTION 'PARENT_WORK_IMMUTABLE' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    SELECT c.user_id, c.is_child INTO v_owner, v_child FROM public.clients c WHERE c.id = NEW.client_id;
    IF v_owner IS NULL OR v_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'PARENT_WORK_OWNER_MISMATCH' USING ERRCODE = 'P0001';
    END IF;
    IF NOT COALESCE(v_child, false) THEN
      RAISE EXCEPTION 'PARENT_WORK_CLIENT_NOT_CHILD' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF cardinality(v_ids) > 10
     OR array_position(v_ids, NULL) IS NOT NULL
     OR (SELECT count(DISTINCT x) FROM unnest(v_ids) x) <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'PARENT_WORK_GUARDIANS_INVALID' USING ERRCODE = 'P0001';
  END IF;
  -- Every chosen guardian is a link of the same practice and of this very child.
  IF EXISTS (SELECT 1 FROM unnest(v_ids) x
               LEFT JOIN public.client_guardians g
                 ON g.id = x AND g.user_id = NEW.user_id AND g.client_id = NEW.client_id
              WHERE g.id IS NULL) THEN
    RAISE EXCEPTION 'PARENT_WORK_GUARDIAN_WRONG_CASE' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END
$fn$;
REVOKE ALL ON FUNCTION public.guard_child_parent_work() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER child_parent_work_guard BEFORE INSERT OR UPDATE ON public.child_parent_work
  FOR EACH ROW EXECUTE FUNCTION public.guard_child_parent_work();
CREATE TRIGGER child_parent_work_updated_at BEFORE UPDATE ON public.child_parent_work
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER aa_practice_write_access BEFORE INSERT OR UPDATE OR DELETE ON public.child_parent_work
  FOR EACH ROW EXECUTE FUNCTION public.enforce_practice_access_write('solo');
CREATE TRIGGER audit_child_parent_work_w AFTER INSERT OR UPDATE OR DELETE ON public.child_parent_work
  FOR EACH ROW EXECUTE FUNCTION public.tg_audit_write();