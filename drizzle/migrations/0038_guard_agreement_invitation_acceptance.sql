CREATE OR REPLACE FUNCTION public.guard_agreement_invitation_acceptance()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF auth.role() = 'service_role' OR current_user IN ('postgres','supabase_admin') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.accepted_at IS NOT NULL OR NEW.verified_at IS NOT NULL THEN
      RAISE EXCEPTION 'Acceptance fields can only be set by the signing flow';
    END IF;
  ELSIF NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
     OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
    RAISE EXCEPTION 'Acceptance fields can only be set by the signing flow';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_agreement_invitation_acceptance ON public.agreement_invitations;
CREATE TRIGGER trg_guard_agreement_invitation_acceptance
  BEFORE INSERT OR UPDATE ON public.agreement_invitations
  FOR EACH ROW EXECUTE FUNCTION public.guard_agreement_invitation_acceptance();