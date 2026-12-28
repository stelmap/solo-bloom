CREATE INDEX IF NOT EXISTS idx_email_send_log_registration
  ON public.email_send_log ((metadata->>'registration_id'), created_at)
  WHERE metadata ? 'registration_id';

CREATE OR REPLACE FUNCTION public.group_registration_email_events(p_registration_id uuid)
RETURNS TABLE(message_id text, event_type text, subject text, recipient_role text, status text, error_code text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.message_id, e.event_type, e.subject, e.recipient_role, e.status, e.error_code, e.created_at FROM (
    SELECT DISTINCT ON (coalesce(l.message_id, l.id::text))
      coalesce(l.message_id, l.id::text) AS message_id,
      substring(l.metadata->>'event_type' from '^[a-z0-9_]{1,48}$') AS event_type,
      left(l.metadata->>'subject', 200) AS subject,
      substring(l.metadata->>'recipient_role' from '^[a-z0-9_]{1,48}$') AS recipient_role,
      l.status,
      CASE WHEN l.status IN ('failed','dlq') THEN substring(l.metadata->>'error_code' from '^[a-z0-9_]{1,48}$') END AS error_code,
      l.created_at
    FROM public.email_send_log l
    WHERE l.metadata ? 'registration_id'
      AND l.metadata->>'registration_id' = p_registration_id::text
      AND l.metadata->>'owner_id' = auth.uid()::text
      AND EXISTS (SELECT 1 FROM public.group_registrations r WHERE r.id = p_registration_id AND r.user_id = auth.uid())
    ORDER BY coalesce(l.message_id, l.id::text), l.created_at DESC
  ) e
  ORDER BY e.created_at, e.message_id
$$;
REVOKE ALL ON FUNCTION public.group_registration_email_events(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.group_registration_email_events(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.guard_group_member_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.groups g WHERE g.id = NEW.group_id AND g.user_id = NEW.user_id)
     OR NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id = NEW.client_id AND c.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'GROUP_MEMBER_SCOPE' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_group_member_scope() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS group_member_scope ON public.group_members;
CREATE TRIGGER group_member_scope BEFORE INSERT OR UPDATE OF group_id, client_id, user_id ON public.group_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_group_member_scope();