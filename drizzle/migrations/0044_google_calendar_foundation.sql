CREATE TABLE public.app_user_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  connector_id text NOT NULL,
  connection_key_ciphertext text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, connector_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_user_connections TO service_role;
ALTER TABLE public.app_user_connections ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.google_calendar_connections (
  user_id uuid PRIMARY KEY,
  is_enabled boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'connected',
  google_account_email text,
  destination_calendar_id text,
  destination_calendar_name text,
  availability_calendar_ids text[] NOT NULL DEFAULT '{}',
  reconnect_required boolean NOT NULL DEFAULT false,
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.google_calendar_connections TO authenticated;
GRANT ALL ON public.google_calendar_connections TO service_role;
ALTER TABLE public.google_calendar_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own Google Calendar connection" ON public.google_calendar_connections
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.google_calendar_event_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  source_type text NOT NULL,
  source_id uuid NOT NULL,
  google_calendar_id text NOT NULL,
  google_event_id text NOT NULL,
  payload_hash text,
  google_etag text,
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, source_type, source_id),
  UNIQUE (user_id, google_calendar_id, google_event_id)
);
GRANT ALL ON public.google_calendar_event_links TO service_role;
ALTER TABLE public.google_calendar_event_links ENABLE ROW LEVEL SECURITY;

-- Imported busy time. No title, attendees or description are ever stored.
-- wall_start/wall_end follow the appointment convention: practice wall clock labelled UTC.
CREATE TABLE public.google_calendar_external_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  google_calendar_id text NOT NULL,
  google_event_id text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  wall_start timestamptz NOT NULL,
  wall_end timestamptz NOT NULL,
  is_all_day boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, google_calendar_id, google_event_id)
);
CREATE INDEX google_calendar_external_blocks_user_wall_idx
  ON public.google_calendar_external_blocks (user_id, wall_start, wall_end);
GRANT SELECT ON public.google_calendar_external_blocks TO authenticated;
GRANT ALL ON public.google_calendar_external_blocks TO service_role;
ALTER TABLE public.google_calendar_external_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own external busy blocks" ON public.google_calendar_external_blocks
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.google_calendar_sync_state (
  user_id uuid NOT NULL,
  google_calendar_id text NOT NULL,
  sync_token text,
  channel_id text,
  channel_resource_id text,
  channel_token_hash text,
  channel_expires_at timestamptz,
  last_full_sync_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, google_calendar_id)
);
CREATE INDEX google_calendar_sync_state_channel_idx ON public.google_calendar_sync_state (channel_id);
GRANT ALL ON public.google_calendar_sync_state TO service_role;
ALTER TABLE public.google_calendar_sync_state ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.google_calendar_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL,
  source_type text,
  source_id uuid,
  detail text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX google_calendar_issues_user_idx ON public.google_calendar_issues (user_id, created_at DESC);
GRANT SELECT ON public.google_calendar_issues TO authenticated;
GRANT ALL ON public.google_calendar_issues TO service_role;
ALTER TABLE public.google_calendar_issues ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own Google Calendar issues" ON public.google_calendar_issues
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.google_external_busy_overlaps(p_user uuid, p_from timestamptz, p_to timestamptz)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.google_calendar_external_blocks b
      JOIN public.google_calendar_connections c ON c.user_id = b.user_id AND c.is_enabled = true
     WHERE b.user_id = p_user
       AND tstzrange(b.wall_start, b.wall_end, '[)') && tstzrange(p_from, p_to, '[)')
  );
$$;
REVOKE EXECUTE ON FUNCTION public.google_external_busy_overlaps(uuid, timestamptz, timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.google_external_busy_overlaps(uuid, timestamptz, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.public_get_available_slots(p_token text, p_from_date date, p_to_date date)
 RETURNS TABLE(slot_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid;
  v_dur int;
  v_key text;
BEGIN
  v_key := lower(trim(coalesce(p_token,'')));
  SELECT bl.user_id INTO v_user
    FROM public.booking_links bl
   WHERE (bl.token = p_token OR lower(bl.slug) = v_key) AND bl.is_active = true
   LIMIT 1;

  IF v_user IS NULL THEN RETURN; END IF;

  SELECT COALESCE(ba.session_duration_minutes, p.default_duration, 60) INTO v_dur
    FROM public.profiles p
    LEFT JOIN LATERAL (
      SELECT session_duration_minutes FROM public.booking_availability
       WHERE user_id = v_user LIMIT 1
    ) ba ON true
   WHERE p.user_id = v_user
   LIMIT 1;
  IF v_dur IS NULL OR v_dur <= 0 THEN v_dur := 60; END IF;

  RETURN QUERY
  SELECT s.slot_at
    FROM public.public_get_available_slots_base(p_token, p_from_date, p_to_date) s
   WHERE NOT EXISTS (
     SELECT 1 FROM public.days_off bt
      WHERE bt.user_id = v_user
        AND bt.type = 'blocked_time'
        AND bt.date = (s.slot_at AT TIME ZONE 'UTC')::date
        AND bt.custom_start_time IS NOT NULL AND bt.custom_end_time IS NOT NULL
        AND tstzrange(
              ((bt.date::text || ' ' || to_char(bt.custom_start_time::time,'HH24:MI:SS'))::timestamp) AT TIME ZONE 'UTC',
              ((bt.date::text || ' ' || to_char(bt.custom_end_time::time,'HH24:MI:SS'))::timestamp) AT TIME ZONE 'UTC', '[)')
            && tstzrange(s.slot_at, s.slot_at + (v_dur || ' minutes')::interval, '[)')
   )
   AND NOT public.google_external_busy_overlaps(v_user, s.slot_at, s.slot_at + (v_dur || ' minutes')::interval)
   ORDER BY s.slot_at ASC;
END $function$;

CREATE OR REPLACE FUNCTION public.public_create_booking(p_token text, p_slot_at timestamp with time zone, p_first_name text, p_last_name text, p_email text, p_phone text, p_comment text, p_consent boolean, p_ip_hash text)
 RETURNS TABLE(request_id uuid, status text, requires_approval boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid;
  v_dur int;
  v_key text;
BEGIN
  v_key := lower(trim(coalesce(p_token,'')));
  SELECT bl.user_id INTO v_user
    FROM public.booking_links bl
   WHERE (bl.token = p_token OR lower(bl.slug) = v_key) AND bl.is_active = true
   LIMIT 1;

  IF v_user IS NOT NULL THEN
    SELECT COALESCE(ba.session_duration_minutes, p.default_duration, 60) INTO v_dur
      FROM public.profiles p
      LEFT JOIN LATERAL (
        SELECT session_duration_minutes FROM public.booking_availability
         WHERE user_id = v_user LIMIT 1
      ) ba ON true
     WHERE p.user_id = v_user
     LIMIT 1;
    IF v_dur IS NULL OR v_dur <= 0 THEN v_dur := 60; END IF;

    IF EXISTS (
      SELECT 1 FROM public.days_off bt
       WHERE bt.user_id = v_user
         AND bt.type = 'blocked_time'
         AND bt.date = (p_slot_at AT TIME ZONE 'UTC')::date
         AND bt.custom_start_time IS NOT NULL AND bt.custom_end_time IS NOT NULL
         AND tstzrange(
               ((bt.date::text || ' ' || to_char(bt.custom_start_time::time,'HH24:MI:SS'))::timestamp) AT TIME ZONE 'UTC',
               ((bt.date::text || ' ' || to_char(bt.custom_end_time::time,'HH24:MI:SS'))::timestamp) AT TIME ZONE 'UTC', '[)')
             && tstzrange(p_slot_at, p_slot_at + (v_dur || ' minutes')::interval, '[)')
    ) THEN
      RAISE EXCEPTION 'Slot no longer available';
    END IF;

    -- Same per-practice lock as the base booking function and the Google import,
    -- so an imported busy block and a booking can never interleave.
    PERFORM pg_advisory_xact_lock(hashtextextended('booking:' || v_user::text, 0));
    IF public.google_external_busy_overlaps(v_user, p_slot_at, p_slot_at + (v_dur || ' minutes')::interval) THEN
      RAISE EXCEPTION 'Slot no longer available';
    END IF;
  END IF;

  RETURN QUERY
  SELECT b.request_id, b.status, b.requires_approval
    FROM public.public_create_booking_base(
      p_token, p_slot_at, p_first_name, p_last_name, p_email, p_phone, p_comment, p_consent, p_ip_hash
    ) b;
END $function$;