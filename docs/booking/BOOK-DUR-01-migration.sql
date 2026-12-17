-- BOOK-DUR-01 — public booking without a service follows Calendar Settings → default meeting duration.
-- STATUS: PROPOSED, NOT APPLIED. Tested only on a disposable local database (see docs/booking/BOOK-DUR-01.md).
--
-- What changes
--   * one new internal helper, booking_generic_duration(user): profiles.default_duration when it is a
--     whole number from 1 to 1440; otherwise the value saved with booking availability; otherwise 60.
--   * the five public booking functions read the duration through that helper instead of
--     COALESCE(booking_availability.session_duration_minutes, profiles.default_duration, 60).
--     Every other line of those functions is byte-for-byte the live definition of 2026-12-17.
-- What does not change
--   * no table, column, row, policy, grant on existing objects, or trigger; nothing is rewritten.
--   * the break (buffer_minutes), notice, horizon, hours, weekdays and intervals are read exactly as before.
--   * existing appointments, payments and booking requests keep their own saved durations.
-- Rollback: docs/booking/BOOK-DUR-01-rollback.sql (the live definitions, then drops the helper).

CREATE OR REPLACE FUNCTION public.booking_generic_duration(p_user uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(
    (SELECT p.default_duration
       FROM public.profiles p
      WHERE p.user_id = p_user AND p.default_duration BETWEEN 1 AND 1440),
    (SELECT ba.session_duration_minutes
       FROM public.booking_availability ba
      WHERE ba.user_id = p_user AND ba.session_duration_minutes > 0
      ORDER BY ba.sort_order NULLS LAST, ba.weekday
      LIMIT 1),
    60);
$function$;

-- Internal helper: only the booking functions (which run with their owner's rights) call it.
REVOKE ALL ON FUNCTION public.booking_generic_duration(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.public_get_booking_page(p_token text)
 RETURNS TABLE(display_name text, session_duration_minutes integer, mode text, is_active boolean, language text, timezone text, show_practice_profile boolean, business_name text, business_address text, practice_email text, avatar_url text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_link record;
  v_key text;
BEGIN
  v_key := lower(trim(coalesce(p_token, '')));
  SELECT bl.user_id, bl.is_active, bl.mode, bl.display_name
    INTO v_link
    FROM public.booking_links bl
   WHERE bl.token = p_token OR lower(bl.slug) = v_key
   LIMIT 1;

  IF v_link.user_id IS NULL THEN RETURN; END IF;

  -- Duration: Calendar Settings default (see booking_generic_duration).

  RETURN QUERY
    SELECT
      COALESCE(v_link.display_name, p.business_name, p.full_name, 'Therapist'),
      public.booking_generic_duration(v_link.user_id),
      v_link.mode,
      v_link.is_active,
      COALESCE(p.language, 'en'),
      COALESCE(NULLIF(p.timezone, ''), 'UTC'),
      COALESCE(p.show_practice_profile_on_booking, true),
      p.business_name,
      p.business_address,
      COALESCE(p.public_email, (SELECT u.email FROM auth.users u WHERE u.id = v_link.user_id)),
      p.avatar_url
    FROM (SELECT v_link.user_id AS uid) link_user
    LEFT JOIN public.profiles p ON p.user_id = link_user.uid;
END $function$;

CREATE OR REPLACE FUNCTION public.public_get_available_slots_base(p_token text, p_from_date date, p_to_date date)
 RETURNS TABLE(slot_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid;
  v_active boolean;
  v_dur int;
  v_buffer int;
  v_stride int;
  v_min_notice int;
  v_max_horizon int;
  v_tz text;
  v_local_now timestamp;
  v_day date;
  v_dow_pg smallint;
  v_dow_app smallint;
  v_rule record;
  v_start_t time;
  v_end_t time;
  v_slot timestamptz;
  v_slot_end timestamptz;
  v_min_from timestamptz;
  v_max_to date;
  v_key text;
  v_has_ba boolean;
BEGIN
  v_key := lower(trim(coalesce(p_token, '')));
  SELECT bl.user_id, bl.is_active INTO v_user, v_active
    FROM public.booking_links bl
   WHERE bl.token = p_token OR lower(bl.slug) = v_key
   LIMIT 1;

  IF v_user IS NULL OR v_active IS NOT TRUE THEN RETURN; END IF;

  SELECT public.booking_generic_duration(p.user_id),
         COALESCE(ba.buffer_minutes, 0),
         COALESCE(ba.min_notice_hours, 24),
         COALESCE(ba.max_horizon_days, 30),
         COALESCE(NULLIF(p.timezone, ''), 'UTC')
    INTO v_dur, v_buffer, v_min_notice, v_max_horizon, v_tz
    FROM public.profiles p
    LEFT JOIN LATERAL (
      SELECT session_duration_minutes, buffer_minutes, min_notice_hours, max_horizon_days
        FROM public.booking_availability
       WHERE user_id = v_user
       LIMIT 1
    ) ba ON true
   WHERE p.user_id = v_user
   LIMIT 1;

  IF v_dur IS NULL OR v_dur <= 0 THEN v_dur := 60; END IF;
  IF v_buffer IS NULL OR v_buffer < 0 THEN v_buffer := 0; END IF;
  v_stride := v_dur + v_buffer;
  IF v_stride <= 0 THEN v_stride := v_dur; END IF;

  -- Practice Profile availability is the source of truth. The legacy weekly
  -- working schedule is only used when no availability has been configured.
  SELECT EXISTS (
    SELECT 1 FROM public.booking_availability
     WHERE user_id = v_user AND is_enabled = true
  ) INTO v_has_ba;

  -- Slots are emitted as local wall-clock times labelled as UTC, so the
  -- notice / horizon / day boundaries must also be computed from the
  -- practitioner's LOCAL current time (no double timezone conversion).
  BEGIN
    v_local_now := (now() AT TIME ZONE v_tz);
  EXCEPTION WHEN others THEN
    v_local_now := (now() AT TIME ZONE 'UTC');
  END;

  v_min_from := (v_local_now + (v_min_notice || ' hours')::interval) AT TIME ZONE 'UTC';
  v_max_to := LEAST(p_to_date, (v_local_now + (v_max_horizon || ' days')::interval)::date);

  v_day := GREATEST(p_from_date, v_local_now::date);
  WHILE v_day <= v_max_to LOOP
    v_dow_pg := EXTRACT(DOW FROM v_day)::smallint;
    v_dow_app := CASE WHEN v_dow_pg = 0 THEN 7 ELSE v_dow_pg END;

    FOR v_rule IN
      SELECT ba.start_time::text AS start_time, ba.end_time::text AS end_time
        FROM public.booking_availability ba
       WHERE v_has_ba
         AND ba.user_id = v_user
         AND ba.is_enabled = true
         AND (CASE WHEN ba.weekday = 0 THEN 7 ELSE ba.weekday END) = v_dow_app
      UNION ALL
      SELECT ws.start_time::text AS start_time, ws.end_time::text AS end_time
        FROM public.working_schedule ws
       WHERE NOT v_has_ba
         AND ws.user_id = v_user
         AND ws.day_of_week = v_dow_app
         AND ws.is_working = true
    LOOP
      BEGIN
        v_start_t := v_rule.start_time::time;
        v_end_t   := v_rule.end_time::time;
      EXCEPTION WHEN others THEN
        CONTINUE;
      END;

      IF v_end_t <= v_start_t THEN CONTINUE; END IF;

      v_slot := ((v_day::text || ' ' || to_char(v_start_t, 'HH24:MI:SS'))::timestamp) AT TIME ZONE 'UTC';

      LOOP
        v_slot_end := v_slot + (v_dur || ' minutes')::interval;

        EXIT WHEN ((v_slot_end AT TIME ZONE 'UTC')::time) > v_end_t;
        EXIT WHEN ((v_slot AT TIME ZONE 'UTC')::date) <> v_day;

        IF v_slot >= v_min_from
           AND NOT EXISTS (
             SELECT 1 FROM public.days_off d
              WHERE d.user_id = v_user AND d.date = v_day AND d.is_non_working = true
           )
           AND NOT EXISTS (
             SELECT 1 FROM public.days_off bt
              WHERE bt.user_id = v_user
                AND bt.date = v_day
                AND bt.type = 'blocked_time'
                AND bt.custom_start_time IS NOT NULL
                AND bt.custom_end_time IS NOT NULL
                AND tstzrange(
                      ((bt.date::text || ' ' || to_char(bt.custom_start_time::time, 'HH24:MI:SS'))::timestamp) AT TIME ZONE 'UTC',
                      ((bt.date::text || ' ' || to_char(bt.custom_end_time::time, 'HH24:MI:SS'))::timestamp) AT TIME ZONE 'UTC',
                      '[)'
                    ) && tstzrange(v_slot, v_slot_end, '[)')
           )
           AND NOT EXISTS (
             SELECT 1 FROM public.appointments a
              WHERE a.user_id = v_user
                AND COALESCE(a.status, '') NOT IN ('cancelled', 'no-show', 'no_show', 'declined', 'deleted')
                AND a.duration_minutes IS NOT NULL
                AND tstzrange(a.scheduled_at,
                              a.scheduled_at + (a.duration_minutes || ' minutes')::interval, '[)')
                    && tstzrange(v_slot, v_slot_end, '[)')
           )
           AND NOT EXISTS (
             SELECT 1 FROM public.session_booking_requests sbr
              WHERE sbr.user_id = v_user
                AND sbr.status IN ('pending','needs_linking','confirmed')
                AND tstzrange(sbr.requested_slot_at,
                              sbr.requested_slot_at + (COALESCE(sbr.duration_minutes, v_dur) || ' minutes')::interval, '[)')
                    && tstzrange(v_slot, v_slot_end, '[)')
           )
        THEN
          slot_at := v_slot;
          RETURN NEXT;
        END IF;

        v_slot := v_slot + (v_stride || ' minutes')::interval;
      END LOOP;
    END LOOP;

    v_day := v_day + 1;
  END LOOP;
END;
$function$;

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

  SELECT public.booking_generic_duration(p.user_id) INTO v_dur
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

CREATE OR REPLACE FUNCTION public.public_create_booking_base(p_token text, p_slot_at timestamp with time zone, p_first_name text, p_last_name text, p_email text, p_phone text, p_comment text, p_consent boolean, p_ip_hash text)
 RETURNS TABLE(request_id uuid, status text, requires_approval boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_link record;
  v_dur int;
  v_buffer int;
  v_stride int;
  v_recent_count int;
  v_matched_client uuid;
  v_status text;
  v_new_id uuid;
  v_appointment_id uuid;
  v_key text;
  v_dow_pg smallint;
  v_dow_app smallint;
  v_local_date date;
  v_local_start time;
  v_local_end time;
  v_rule record;
  v_fits boolean := false;
  v_has_ba boolean;
  v_tz text;
  v_notice int;
BEGIN
  IF NOT COALESCE(p_consent, false) THEN RAISE EXCEPTION 'Consent required'; END IF;
  IF length(trim(coalesce(p_first_name,''))) < 1 OR length(trim(coalesce(p_first_name,''))) > 120 THEN
    RAISE EXCEPTION 'Invalid first_name'; END IF;
  IF length(trim(coalesce(p_email,''))) < 3 OR length(trim(coalesce(p_email,''))) > 254
     OR p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Invalid email'; END IF;
  IF p_phone IS NOT NULL AND length(p_phone) > 40 THEN RAISE EXCEPTION 'Invalid phone'; END IF;
  IF p_comment IS NOT NULL AND length(p_comment) > 2000 THEN RAISE EXCEPTION 'Invalid comment'; END IF;

  v_key := lower(trim(coalesce(p_token,'')));
  SELECT bl.id, bl.user_id, bl.is_active, bl.mode
    INTO v_link
    FROM public.booking_links bl
   WHERE bl.token = p_token OR lower(bl.slug) = v_key
   LIMIT 1;

  IF v_link.user_id IS NULL OR v_link.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Booking link is not active';
  END IF;

  IF p_ip_hash IS NOT NULL THEN
    SELECT count(*) INTO v_recent_count
      FROM public.session_booking_requests sbr
     WHERE sbr.ip_hash = p_ip_hash AND sbr.created_at > now() - interval '1 hour';
    IF v_recent_count >= 5 THEN
      RAISE EXCEPTION 'Too many requests, please try again later';
    END IF;
  END IF;

  SELECT public.booking_generic_duration(p.user_id),
         COALESCE(ba.buffer_minutes, 0),
         COALESCE(ba.min_notice_hours, 24),
         COALESCE(NULLIF(p.timezone, ''), 'UTC')
    INTO v_dur, v_buffer, v_notice, v_tz
    FROM public.profiles p
    LEFT JOIN LATERAL (
      SELECT session_duration_minutes, buffer_minutes, min_notice_hours
        FROM public.booking_availability
       WHERE user_id = v_link.user_id
       LIMIT 1
    ) ba ON true
   WHERE p.user_id = v_link.user_id
   LIMIT 1;

  IF v_dur IS NULL OR v_dur <= 0 THEN v_dur := 60; END IF;
  IF v_buffer IS NULL OR v_buffer < 0 THEN v_buffer := 0; END IF;
  IF v_notice IS NULL OR v_notice < 0 THEN v_notice := 24; END IF;
  v_stride := v_dur + v_buffer;
  IF v_stride <= 0 THEN v_stride := v_dur; END IF;

  -- Validate in UTC wall-clock space (same convention as slot generation).
  v_local_date  := (p_slot_at AT TIME ZONE 'UTC')::date;
  v_local_start := (p_slot_at AT TIME ZONE 'UTC')::time;
  v_local_end   := ((p_slot_at + (v_dur || ' minutes')::interval) AT TIME ZONE 'UTC')::time;
  v_dow_pg := EXTRACT(DOW FROM v_local_date)::smallint;
  v_dow_app := CASE WHEN v_dow_pg = 0 THEN 7 ELSE v_dow_pg END;

  SELECT EXISTS (
    SELECT 1 FROM public.booking_availability
     WHERE user_id = v_link.user_id AND is_enabled = true
  ) INTO v_has_ba;

  FOR v_rule IN
    SELECT ba.start_time::time AS s, ba.end_time::time AS e
      FROM public.booking_availability ba
     WHERE v_has_ba
       AND ba.user_id = v_link.user_id
       AND ba.is_enabled = true
       AND (CASE WHEN ba.weekday = 0 THEN 7 ELSE ba.weekday END) = v_dow_app
    UNION ALL
    SELECT ws.start_time::time AS s, ws.end_time::time AS e
      FROM public.working_schedule ws
     WHERE NOT v_has_ba
       AND ws.user_id = v_link.user_id
       AND ws.day_of_week = v_dow_app
       AND ws.is_working = true
  LOOP
    IF v_local_start >= v_rule.s
       AND v_local_end   <= v_rule.e
       AND v_local_end   > v_local_start
       AND (EXTRACT(EPOCH FROM (v_local_start - v_rule.s))::int % (v_stride * 60)) = 0
    THEN
      v_fits := true;
      EXIT;
    END IF;
  END LOOP;

  IF NOT v_fits THEN
    RAISE EXCEPTION 'Slot is outside working hours';
  END IF;

  -- Serialize bookings per practitioner so concurrent requests cannot both
  -- pass the overlap checks below and create a double booking.
  PERFORM pg_advisory_xact_lock(hashtextextended('booking:' || v_link.user_id::text, 0));

  -- Minimum notice, in the same practice wall-clock convention as slot listing.
  BEGIN
    IF p_slot_at < (((now() AT TIME ZONE v_tz) + (v_notice || ' hours')::interval) AT TIME ZONE 'UTC') THEN
      RAISE EXCEPTION 'Slot no longer available';
    END IF;
  EXCEPTION WHEN invalid_parameter_value THEN
    IF p_slot_at < now() + (v_notice || ' hours')::interval THEN
      RAISE EXCEPTION 'Slot no longer available';
    END IF;
  END;

  IF EXISTS (
    SELECT 1 FROM public.days_off d
     WHERE d.user_id = v_link.user_id AND d.date = v_local_date AND d.is_non_working = true
  ) THEN
    RAISE EXCEPTION 'Slot no longer available';
  END IF;

  -- Manually blocked time: half-open [start, end) overlap over the full meeting.
  IF EXISTS (
    SELECT 1 FROM public.days_off bt
     WHERE bt.user_id = v_link.user_id
       AND bt.date = v_local_date
       AND bt.type = 'blocked_time'
       AND bt.custom_start_time IS NOT NULL
       AND bt.custom_end_time IS NOT NULL
       AND bt.custom_start_time::time < v_local_end
       AND bt.custom_end_time::time   > v_local_start
  ) THEN
    RAISE EXCEPTION 'Slot no longer available';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.appointments a
     WHERE a.user_id = v_link.user_id
       AND COALESCE(a.status, '') NOT IN ('cancelled', 'no-show', 'no_show', 'declined', 'deleted')
       AND tstzrange(a.scheduled_at, a.scheduled_at + (COALESCE(a.duration_minutes, 60)||' minutes')::interval,'[)')
           && tstzrange(p_slot_at, p_slot_at + (v_dur||' minutes')::interval,'[)')
  ) OR EXISTS (
    SELECT 1 FROM public.session_booking_requests sbr
     WHERE sbr.user_id = v_link.user_id
       AND sbr.status IN ('pending','needs_linking','confirmed')
       AND tstzrange(sbr.requested_slot_at, sbr.requested_slot_at + (COALESCE(sbr.duration_minutes, v_dur)||' minutes')::interval,'[)')
           && tstzrange(p_slot_at, p_slot_at + (v_dur||' minutes')::interval,'[)')
  ) THEN
    RAISE EXCEPTION 'Slot no longer available';
  END IF;

  SELECT c.id INTO v_matched_client
    FROM public.clients c
   WHERE c.user_id = v_link.user_id
     AND c.status = 'active'
     AND (lower(c.email) = lower(p_email) OR (p_phone IS NOT NULL AND c.phone = p_phone))
   LIMIT 1;

  v_status := CASE
    WHEN v_link.mode = 'auto' AND v_matched_client IS NOT NULL THEN 'confirmed'
    WHEN v_matched_client IS NULL THEN 'needs_linking'
    ELSE 'pending'
  END;

  INSERT INTO public.session_booking_requests (
    user_id, link_id, client_id, first_name, last_name, email, phone, comment,
    consent_at, requested_slot_at, duration_minutes, status, ip_hash
  ) VALUES (
    v_link.user_id, v_link.id, v_matched_client, trim(p_first_name), nullif(trim(coalesce(p_last_name,'')),''),
    lower(trim(p_email)), nullif(trim(coalesce(p_phone,'')),''), nullif(trim(coalesce(p_comment,'')),''),
    now(), p_slot_at, v_dur, v_status, p_ip_hash
  ) RETURNING id INTO v_new_id;

  IF v_status = 'confirmed' AND v_matched_client IS NOT NULL THEN
    INSERT INTO public.appointments (
      user_id, client_id, service_id, scheduled_at, duration_minutes, price, status, notes
    )
    SELECT v_link.user_id, v_matched_client, s.id, p_slot_at, v_dur, COALESCE(s.price, 0), 'scheduled',
           'Booked via public link' || CASE WHEN p_comment IS NOT NULL THEN E'\n\n' || p_comment ELSE '' END
    FROM public.services s
    WHERE s.user_id = v_link.user_id
    ORDER BY s.created_at ASC
    LIMIT 1
    RETURNING id INTO v_appointment_id;

    UPDATE public.session_booking_requests
       SET appointment_id = v_appointment_id
     WHERE id = v_new_id;
  END IF;

  RETURN QUERY SELECT v_new_id, v_status, (v_link.mode = 'manual');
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
    SELECT public.booking_generic_duration(p.user_id) INTO v_dur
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
