-- Money-moving functions: signed-in owners and internal callers only.
REVOKE EXECUTE ON FUNCTION public.withdraw_from_prepayment_for_appointment(uuid, uuid, numeric) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.consume_client_credit_for_appointment(uuid, uuid, numeric) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.settle_client_debts_from_overpayment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.withdraw_from_prepayment_for_appointment(uuid, uuid, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consume_client_credit_for_appointment(uuid, uuid, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.settle_client_debts_from_overpayment(uuid) TO authenticated, service_role;

-- Agreement revisions are snapshots: their content never changes after saving.
CREATE OR REPLACE FUNCTION public.guard_agreement_revision_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.content_snapshot IS DISTINCT FROM OLD.content_snapshot
     OR NEW.controls_snapshot IS DISTINCT FROM OLD.controls_snapshot
     OR NEW.content_hash IS DISTINCT FROM OLD.content_hash
     OR NEW.instance_id IS DISTINCT FROM OLD.instance_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.revision_number IS DISTINCT FROM OLD.revision_number THEN
    RAISE EXCEPTION 'agreement_revision_immutable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS agreement_revisions_immutable ON public.agreement_revisions;
CREATE TRIGGER agreement_revisions_immutable
  BEFORE UPDATE ON public.agreement_revisions
  FOR EACH ROW EXECUTE FUNCTION public.guard_agreement_revision_immutable();