-- CHILD-01 / CHILD-02 / foundation for CHILD-10. Additive only.
-- Existing clients stay adult (is_child = false); nothing is backfilled.

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS is_child boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS date_of_birth date
    CHECK (date_of_birth IS NULL OR date_of_birth >= DATE '1900-01-01');

CREATE TABLE public.guardian_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 200),
  email text CHECK (email IS NULL OR length(email) <= 320),
  phone text CHECK (phone IS NULL OR length(phone) <= 50),
  communication_language text
    CHECK (communication_language IS NULL OR communication_language IN ('uk','ru','en','pl','fr')),
  notes text CHECK (notes IS NULL OR length(notes) <= 2000),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);
CREATE INDEX guardian_contacts_user_idx ON public.guardian_contacts (user_id, full_name);

CREATE TABLE public.client_guardians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  guardian_id uuid NOT NULL,
  relationship text NOT NULL DEFAULT 'other'
    CHECK (relationship IN ('mother','father','grandmother','grandfather','guardian','other')),
  relationship_other text CHECK (relationship_other IS NULL OR length(relationship_other) <= 100),
  is_primary boolean NOT NULL DEFAULT false,
  is_payer boolean NOT NULL DEFAULT false,
  receives_reminders boolean NOT NULL DEFAULT false,
  is_verified_representative boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  verified_note text CHECK (verified_note IS NULL OR length(verified_note) <= 500),
  archived_at timestamptz,
  archive_reason text CHECK (archive_reason IS NULL OR length(archive_reason) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- the contact must belong to the same practice as the link
  CONSTRAINT client_guardians_guardian_same_owner_fkey
    FOREIGN KEY (guardian_id, user_id) REFERENCES public.guardian_contacts (id, user_id)
);
CREATE UNIQUE INDEX client_guardians_active_pair ON public.client_guardians (client_id, guardian_id) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX client_guardians_one_primary ON public.client_guardians (client_id) WHERE is_primary AND archived_at IS NULL;
CREATE INDEX client_guardians_user_client_idx ON public.client_guardians (user_id, client_id);
CREATE INDEX client_guardians_guardian_idx ON public.client_guardians (guardian_id, user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.guardian_contacts, public.client_guardians TO authenticated;
GRANT ALL ON public.guardian_contacts, public.client_guardians TO service_role;
REVOKE ALL ON public.guardian_contacts, public.client_guardians FROM anon;

ALTER TABLE public.guardian_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_guardians ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read own guardian contacts" ON public.guardian_contacts FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add own guardian contacts" ON public.guardian_contacts FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners edit own guardian contacts" ON public.guardian_contacts FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete own guardian contacts" ON public.guardian_contacts FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE POLICY "Owners read own guardian links" ON public.client_guardians FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners add own guardian links" ON public.client_guardians FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners edit own guardian links" ON public.client_guardians FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete own guardian links" ON public.client_guardians FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- A contact never changes practice.
CREATE FUNCTION public.guard_guardian_contact() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'GUARDIAN_OWNER_IMMUTABLE' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guardian_contacts_guard BEFORE UPDATE ON public.guardian_contacts
  FOR EACH ROW EXECUTE FUNCTION public.guard_guardian_contact();

-- A link joins a child and a contact of one practice; its ends never change.
-- SECURITY DEFINER so the ownership check is a real lookup, independent of the caller's row access.
CREATE FUNCTION public.guard_client_guardian() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid; v_child boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.client_id IS DISTINCT FROM OLD.client_id
       OR NEW.guardian_id IS DISTINCT FROM OLD.guardian_id THEN
      RAISE EXCEPTION 'GUARDIAN_LINK_IMMUTABLE' USING ERRCODE = 'P0001';
    END IF;
  ELSE
    SELECT c.user_id, c.is_child INTO v_owner, v_child FROM public.clients c WHERE c.id = NEW.client_id;
    IF v_owner IS NULL OR v_owner <> NEW.user_id THEN
      RAISE EXCEPTION 'GUARDIAN_LINK_OWNER_MISMATCH' USING ERRCODE = 'P0001';
    END IF;
    IF NOT coalesce(v_child, false) THEN
      RAISE EXCEPTION 'GUARDIAN_LINK_CLIENT_NOT_CHILD' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  -- verification is its own explicit fact; the date follows the flag
  IF NEW.is_verified_representative THEN
    NEW.verified_at := coalesce(NEW.verified_at, now());
  ELSE
    NEW.verified_at := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_client_guardian() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER client_guardians_guard BEFORE INSERT OR UPDATE ON public.client_guardians
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_guardian();

CREATE TRIGGER guardian_contacts_updated_at BEFORE UPDATE ON public.guardian_contacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER client_guardians_updated_at BEFORE UPDATE ON public.client_guardians
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Same paid-access rule as clients.
CREATE TRIGGER aa_practice_write_access BEFORE INSERT OR UPDATE OR DELETE ON public.guardian_contacts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_practice_access_write('solo');
CREATE TRIGGER aa_practice_write_access BEFORE INSERT OR UPDATE OR DELETE ON public.client_guardians
  FOR EACH ROW EXECUTE FUNCTION public.enforce_practice_access_write('solo');

-- Same change trail as clients (who/what/when, no content).
CREATE TRIGGER audit_guardian_contacts_w AFTER INSERT OR UPDATE OR DELETE ON public.guardian_contacts
  FOR EACH ROW EXECUTE FUNCTION public.tg_audit_write();
CREATE TRIGGER audit_client_guardians_w AFTER INSERT OR UPDATE OR DELETE ON public.client_guardians
  FOR EACH ROW EXECUTE FUNCTION public.tg_audit_write();