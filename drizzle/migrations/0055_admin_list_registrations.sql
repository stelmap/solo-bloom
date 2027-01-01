CREATE OR REPLACE FUNCTION public.admin_list_registrations()
RETURNS TABLE(
  user_id uuid,
  email text,
  full_name text,
  registered_at timestamptz,
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  plan_code text,
  on_trial boolean,
  legacy_grant boolean,
  access_until timestamptz,
  subscription_status text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT
    u.id,
    u.email::text,
    p.full_name,
    u.created_at,
    pap.trial_started_at,
    pap.trial_ends_at,
    (st.s->>'plan_code')::text,
    coalesce((st.s->>'on_trial')::boolean, false),
    coalesce((st.s->>'legacy_grant')::boolean, false),
    CASE WHEN coalesce((st.s->>'legacy_grant')::boolean, false)
         THEN (st.s->>'legacy_until')::timestamptz
         ELSE s.current_period_end END,
    s.status::text
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  LEFT JOIN public.practice_access_policies pap ON pap.user_id = u.id
  LEFT JOIN public.subscriptions s ON s.user_id = u.id
  CROSS JOIN LATERAL (SELECT public.practice_access_state(u.id) AS s) st
  ORDER BY u.created_at DESC, u.id;
END
$$;

REVOKE ALL ON FUNCTION public.admin_list_registrations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_registrations() TO authenticated, service_role;