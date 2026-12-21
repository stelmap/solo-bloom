-- CHILD MVP (WP 1-3) — PREPARED, NOT APPLIED. Additive only.
-- Existing rows: is_child = false, participant_mode = 'client' (unchanged behaviour).

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS is_child boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS date_of_birth date,
  ADD COLUMN IF NOT EXISTS became_adult_at timestamptz,
  ADD COLUMN IF NOT EXISTS parent_meeting_interval_weeks integer
    CHECK (parent_meeting_interval_weeks IS NULL OR parent_meeting_interval_weeks BETWEEN 1 AND 104),
  ADD COLUMN IF NOT EXISTS parent_meeting_start_date date,
  ADD COLUMN IF NOT EXISTS parent_meeting_counts_joint boolean NOT NULL DEFAULT false;

CREATE TABLE public.guardian_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 200),
  email text,
  phone text,
  communication_language text,
  notes text,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX guardian_contacts_user_email_idx ON public.guardian_contacts (user_id, lower(email));

CREATE TABLE public.client_guardians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  guardian_id uuid NOT NULL REFERENCES public.guardian_contacts(id) ON DELETE RESTRICT,
  relationship text NOT NULL DEFAULT 'other'
    CHECK (relationship IN ('mother','father','grandparent','guardian','other')),
  relationship_other text,
  is_primary boolean NOT NULL DEFAULT false,
  is_payer boolean NOT NULL DEFAULT false,
  receives_reminders boolean NOT NULL DEFAULT false,
  is_verified_representative boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  verified_note text,
  archived_at timestamptz,
  archive_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX client_guardians_active_pair ON public.client_guardians (client_id, guardian_id) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX client_guardians_one_primary ON public.client_guardians (client_id) WHERE is_primary AND archived_at IS NULL;
CREATE INDEX client_guardians_user_client_idx ON public.client_guardians (user_id, client_id);
CREATE INDEX client_guardians_guardian_idx ON public.client_guardians (guardian_id);

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS participant_mode text NOT NULL DEFAULT 'client'
    CHECK (participant_mode IN ('client','guardian','joint'));
ALTER TABLE public.recurring_rules
  ADD COLUMN IF NOT EXISTS participant_mode text NOT NULL DEFAULT 'client'
    CHECK (participant_mode IN ('client','guardian','joint'));

CREATE TABLE public.appointment_guardians (
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  client_guardian_id uuid NOT NULL REFERENCES public.client_guardians(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (appointment_id, client_guardian_id)
);
CREATE INDEX appointment_guardians_link_idx ON public.appointment_guardians (client_guardian_id);
CREATE INDEX appointment_guardians_user_idx ON public.appointment_guardians (user_id);

CREATE TABLE public.recurring_rule_guardians (
  rule_id uuid NOT NULL REFERENCES public.recurring_rules(id) ON DELETE CASCADE,
  client_guardian_id uuid NOT NULL REFERENCES public.client_guardians(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (rule_id, client_guardian_id)
);
CREATE INDEX recurring_rule_guardians_link_idx ON public.recurring_rule_guardians (client_guardian_id);
CREATE INDEX recurring_rule_guardians_user_idx ON public.recurring_rule_guardians (user_id);

-- Same-owner guards: a link can only join rows of one account.
CREATE OR REPLACE FUNCTION public.guard_client_guardian_owner() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id = NEW.client_id AND c.user_id = NEW.user_id)
     OR NOT EXISTS (SELECT 1 FROM public.guardian_contacts g WHERE g.id = NEW.guardian_id AND g.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'guardian_link_owner_mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER client_guardians_owner_guard BEFORE INSERT OR UPDATE ON public.client_guardians
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_guardian_owner();

CREATE OR REPLACE FUNCTION public.guard_appointment_guardian_owner() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.appointments a JOIN public.client_guardians cg ON cg.client_id = a.client_id
    WHERE a.id = NEW.appointment_id AND cg.id = NEW.client_guardian_id
      AND a.user_id = NEW.user_id AND cg.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'appointment_guardian_mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER appointment_guardians_owner_guard BEFORE INSERT OR UPDATE ON public.appointment_guardians
  FOR EACH ROW EXECUTE FUNCTION public.guard_appointment_guardian_owner();

CREATE OR REPLACE FUNCTION public.guard_rule_guardian_owner() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recurring_rules r JOIN public.client_guardians cg ON cg.client_id = r.client_id
    WHERE r.id = NEW.rule_id AND cg.id = NEW.client_guardian_id
      AND r.user_id = NEW.user_id AND cg.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'rule_guardian_mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER recurring_rule_guardians_owner_guard BEFORE INSERT OR UPDATE ON public.recurring_rule_guardians
  FOR EACH ROW EXECUTE FUNCTION public.guard_rule_guardian_owner();

CREATE TRIGGER guardian_contacts_updated_at BEFORE UPDATE ON public.guardian_contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER client_guardians_updated_at BEFORE UPDATE ON public.client_guardians
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Access: owner only, signed-in only. No anonymous access.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['guardian_contacts','client_guardians','appointment_guardians','recurring_rule_guardians'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('CREATE POLICY "%s owner select" ON public.%I FOR SELECT TO authenticated USING (user_id = (select auth.uid()))', t, t);
    EXECUTE format('CREATE POLICY "%s owner insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()))', t, t);
    EXECUTE format('CREATE POLICY "%s owner update" ON public.%I FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()))', t, t);
    EXECUTE format('CREATE POLICY "%s owner delete" ON public.%I FOR DELETE TO authenticated USING (user_id = (select auth.uid()))', t, t);
  END LOOP;
END $$;
