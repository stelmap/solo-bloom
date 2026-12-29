-- CHILD-03 (package 2): who a meeting on a child's card is for.
-- One meeting, one price, one client_id (the child). The two columns only record the people.
-- Adults and existing rows: includes_child = true, no guardians -> behaviour unchanged.

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS includes_child boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS guardian_link_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];
ALTER TABLE public.recurring_rules
  ADD COLUMN IF NOT EXISTS includes_child boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS guardian_link_ids uuid[] NOT NULL DEFAULT '{}'::uuid[];

COMMENT ON COLUMN public.appointments.includes_child IS 'CHILD-03: the client (child) takes part. false = guardians only.';
COMMENT ON COLUMN public.appointments.guardian_link_ids IS 'CHILD-03: client_guardians.id of the guardians taking part; same owner and same child, checked by guard_family_participants.';
COMMENT ON COLUMN public.recurring_rules.includes_child IS 'CHILD-03: copied to every meeting of the series.';
COMMENT ON COLUMN public.recurring_rules.guardian_link_ids IS 'CHILD-03: copied to every meeting of the series.';

CREATE OR REPLACE FUNCTION public.guard_family_participants()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_ids uuid[] := COALESCE(NEW.guardian_link_ids, '{}'::uuid[]);
  v_kept uuid[] := '{}'::uuid[];
BEGIN
  NEW.guardian_link_ids := v_ids;
  NEW.includes_child := COALESCE(NEW.includes_child, true);

  IF TG_OP = 'UPDATE' THEN
    IF NEW.client_id IS NOT DISTINCT FROM OLD.client_id
       AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id
       AND NEW.includes_child = OLD.includes_child
       AND v_ids = OLD.guardian_link_ids THEN
      RETURN NEW;                                   -- participants untouched: nothing to check
    END IF;
    IF NEW.client_id IS NOT DISTINCT FROM OLD.client_id AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id THEN
      v_kept := OLD.guardian_link_ids;              -- people already on the meeting stay as history
    END IF;
  END IF;

  IF cardinality(v_ids) = 0 THEN
    IF NOT NEW.includes_child THEN
      RAISE EXCEPTION 'FAMILY_PARTICIPANTS_EMPTY' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;

  IF cardinality(v_ids) > 10
     OR array_position(v_ids, NULL) IS NOT NULL
     OR (SELECT count(DISTINCT x) FROM unnest(v_ids) x) <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'FAMILY_PARTICIPANTS_INVALID' USING ERRCODE = 'P0001';
  END IF;

  -- Every guardian must be a link of the same practice and of this very child.
  IF EXISTS (SELECT 1 FROM unnest(v_ids) x
               LEFT JOIN public.client_guardians g
                 ON g.id = x AND g.user_id = NEW.user_id AND g.client_id = NEW.client_id
              WHERE g.id IS NULL) THEN
    RAISE EXCEPTION 'FAMILY_PARTICIPANT_WRONG_CASE' USING ERRCODE = 'P0001';
  END IF;

  -- A newly chosen guardian must be active; one already on the meeting may be archived (history).
  IF EXISTS (SELECT 1 FROM public.client_guardians g
              WHERE g.id = ANY (v_ids) AND NOT (g.id = ANY (v_kept)) AND g.archived_at IS NOT NULL) THEN
    RAISE EXCEPTION 'FAMILY_PARTICIPANT_ARCHIVED' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION public.guard_family_participants() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS ab_family_participants ON public.appointments;
CREATE TRIGGER ab_family_participants
  BEFORE INSERT OR UPDATE OF user_id, client_id, includes_child, guardian_link_ids ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.guard_family_participants();

DROP TRIGGER IF EXISTS ab_family_participants ON public.recurring_rules;
CREATE TRIGGER ab_family_participants
  BEFORE INSERT OR UPDATE OF user_id, client_id, includes_child, guardian_link_ids ON public.recurring_rules
  FOR EACH ROW EXECUTE FUNCTION public.guard_family_participants();

-- Nightly continuation: copy the participants; a series whose guardian was removed waits for the owner.
CREATE OR REPLACE FUNCTION public.extend_recurring_series(p_dry_run boolean DEFAULT true, p_user_id uuid DEFAULT NULL::uuid, p_today date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  c_alive constant text[] := ARRAY['scheduled','confirmed','reminder_sent','completed','no-show'];
  c_break_days constant int := 42;   -- longest pause (holiday break, access lapse) a series survives
  v_today date := COALESCE(p_today, (now() AT TIME ZONE 'UTC')::date);
  v_horizon date := public.recurring_series_horizon(COALESCE(p_today, (now() AT TIME ZONE 'UTC')::date));
  r public.recurring_rules%ROWTYPE;
  v_wm date; v_last date; v_time time; v_cycle int;
  v_tail_n int; v_tail_bad int; v_tail_last date; v_tail_demo boolean;
  v_group_n int; v_group_rows int; v_group_id uuid; v_group_name text; v_group_ok boolean;
  v_state jsonb; v_week date; v_day date; v_dow int; v_apt uuid; v_gs uuid; v_notes text;
  v_reason text; v_created_rule int;
  n_checked int := 0; n_extended int := 0; n_created int := 0; n_group int := 0; n_existing int := 0;
  v_skipped jsonb := '{}'::jsonb;
BEGIN
  -- One run at a time; a second caller waits and then finds nothing left to add.
  PERFORM pg_advisory_xact_lock(hashtext('extend_recurring_series'));

  FOR r IN
    SELECT rr.* FROM public.recurring_rules rr
     WHERE rr.end_date IS NULL                      -- a chosen end date is never extended
       AND (p_user_id IS NULL OR rr.user_id = p_user_id)
     ORDER BY rr.id
     FOR UPDATE OF rr
  LOOP
    n_checked := n_checked + 1;
    v_reason := NULL;
    v_cycle := GREATEST(COALESCE(r.interval_weeks, 1), 1) * 7;

    SELECT max((a.scheduled_at AT TIME ZONE 'UTC')::date) INTO v_last
      FROM public.appointments a WHERE a.recurring_rule_id = r.id;
    -- No watermark (series saved by an app version that could not record it):
    -- 31 December of the starting year, or the last existing meeting if later.
    v_wm := COALESCE(r.generated_until,
                     GREATEST(make_date(extract(year FROM r.start_date)::int, 12, 31), COALESCE(v_last, r.start_date)));

    IF v_wm >= v_horizon THEN
      v_reason := 'up_to_date';
    ELSE
      BEGIN v_time := r.time::time; EXCEPTION WHEN others THEN v_time := NULL; END;

      -- Last surviving meeting of the series up to the watermark.
      SELECT max((a.scheduled_at AT TIME ZONE 'UTC')::date) INTO v_tail_last
        FROM public.appointments a
       WHERE a.recurring_rule_id = r.id AND a.status = ANY (c_alive)
         AND (a.scheduled_at AT TIME ZONE 'UTC')::date <= v_wm;

      -- Its last surviving cycle must look like the rule.
      SELECT count(*),
             count(*) FILTER (WHERE v_time IS NULL
                                 OR (a.scheduled_at AT TIME ZONE 'UTC')::time <> v_time
                                 OR NOT (extract(isodow FROM a.scheduled_at AT TIME ZONE 'UTC')::int = ANY (r.days_of_week))
                                 OR a.client_id IS DISTINCT FROM r.client_id),
             bool_or(a.is_demo),
             count(DISTINCT gs.group_id), count(gs.id), (array_agg(gs.group_id) FILTER (WHERE gs.group_id IS NOT NULL))[1]
        INTO v_tail_n, v_tail_bad, v_tail_demo, v_group_n, v_group_rows, v_group_id
        FROM public.appointments a
        LEFT JOIN public.group_sessions gs ON gs.appointment_id = a.id
       WHERE a.recurring_rule_id = r.id
         AND a.status = ANY (c_alive)
         AND (a.scheduled_at AT TIME ZONE 'UTC')::date > COALESCE(v_tail_last, v_wm) - v_cycle
         AND (a.scheduled_at AT TIME ZONE 'UTC')::date <= COALESCE(v_tail_last, v_wm);

      IF v_tail_last IS NULL THEN
        v_reason := 'series_stopped';
      ELSIF v_tail_last > v_wm - v_cycle AND v_tail_last < v_today - c_break_days THEN
        v_reason := 'series_lapsed';                         -- nothing for over 6 weeks: never restart on its own
      ELSIF v_tail_last <= v_wm - v_cycle AND v_tail_last < v_today THEN
        v_reason := 'series_stopped';                        -- final meetings removed, nothing from today on
      ELSIF v_tail_last <= v_wm - v_cycle AND v_wm - v_tail_last > c_break_days THEN
        v_reason := 'last_meetings_removed_needs_decision';  -- more than a holiday break was removed
      -- otherwise: alive to the end, or a short break before the watermark (owner decision
      -- 2026-12-22: a holiday break continues; the skipped meetings are never re-created)
      ELSIF v_tail_demo THEN
        v_reason := 'demo';
      ELSIF v_tail_bad > 0 OR v_group_n > 1 OR (v_group_rows > 0 AND v_group_rows < v_tail_n) THEN
        v_reason := 'differs_from_rule_needs_decision';
      ELSIF cardinality(r.guardian_link_ids) > 0 AND EXISTS (
              SELECT 1 FROM unnest(r.guardian_link_ids) x
                LEFT JOIN public.client_guardians g
                  ON g.id = x AND g.user_id = r.user_id AND g.client_id = r.client_id AND g.archived_at IS NULL
               WHERE g.id IS NULL) THEN
        v_reason := 'participant_removed_needs_decision';     -- CHILD-03: never continue with a removed guardian
      ELSIF NOT EXISTS (SELECT 1 FROM public.clients c WHERE c.id = r.client_id AND c.status = 'active') THEN
        v_reason := 'client_archived';
      ELSE
        IF v_group_id IS NOT NULL THEN
          SELECT g.name, (g.lifecycle_status = 'active' AND g.deleted_at IS NULL AND g.archived_at IS NULL)
            INTO v_group_name, v_group_ok FROM public.groups g WHERE g.id = v_group_id;
          IF NOT COALESCE(v_group_ok, false) THEN v_reason := 'group_inactive'; END IF;
        END IF;
        IF v_reason IS NULL THEN
          -- Same checks as the write-access trigger on appointments and group tables.
          v_state := public.practice_access_state(r.user_id);
          IF (v_state->>'policy_version')::int IS DISTINCT FROM 1 THEN
            IF NOT COALESCE((v_state->>'can_write')::boolean, false) THEN
              v_reason := 'owner_without_write_access';
            ELSIF v_group_id IS NOT NULL AND NOT COALESCE((v_state->>'has_pro')::boolean, false) THEN
              v_reason := 'owner_without_group_access';
            END IF;
          END IF;
        END IF;
      END IF;
    END IF;

    IF v_reason IS NOT NULL THEN
      v_skipped := jsonb_set(v_skipped, ARRAY[v_reason], to_jsonb(COALESCE((v_skipped->>v_reason)::int, 0) + 1));
      CONTINUE;
    END IF;

    -- Continue from the week of the last surviving meeting, in the series' own rhythm.
    v_created_rule := 0;
    v_notes := CASE WHEN v_group_id IS NOT NULL
                    THEN btrim('[Group: ' || COALESCE(v_group_name, '') || '] ' || COALESCE(r.notes, ''))
                    ELSE r.notes END;
    v_week := date_trunc('week', v_tail_last)::date;
    WHILE v_week <= v_horizon LOOP
      FOREACH v_dow IN ARRAY r.days_of_week LOOP
        v_day := v_week + (v_dow - 1);
        CONTINUE WHEN v_day <= v_wm OR v_day > v_horizon OR v_day < v_today;   -- never a past date
        IF EXISTS (SELECT 1 FROM public.appointments a
                    WHERE a.recurring_rule_id = r.id AND (a.scheduled_at AT TIME ZONE 'UTC')::date = v_day) THEN
          n_existing := n_existing + 1;           -- already there (any status): leave it alone
          CONTINUE;
        END IF;
        v_created_rule := v_created_rule + 1;
        IF v_group_id IS NOT NULL THEN n_group := n_group + 1; END IF;
        CONTINUE WHEN p_dry_run;

        -- Same row a newly created series gets: unpaid, scheduled, no payment records.
        INSERT INTO public.appointments (user_id, client_id, service_id, scheduled_at, duration_minutes, price, notes, recurring_rule_id, includes_child, guardian_link_ids)
        VALUES (r.user_id, r.client_id, r.service_id, (v_day + v_time) AT TIME ZONE 'UTC', r.duration_minutes, r.price, v_notes, r.id, r.includes_child, r.guardian_link_ids)
        RETURNING id INTO v_apt;

        IF v_group_id IS NOT NULL THEN
          INSERT INTO public.group_sessions (group_id, appointment_id, user_id, notes)
          VALUES (v_group_id, v_apt, r.user_id, COALESCE(r.notes, ''))
          ON CONFLICT (appointment_id) DO NOTHING
          RETURNING id INTO v_gs;
          UPDATE public.appointments SET group_session_id = v_gs WHERE id = v_apt;
          INSERT INTO public.group_attendance (group_session_id, client_id, user_id, status)
          SELECT DISTINCT v_gs, m.client_id, r.user_id, 'attended'
            FROM public.group_members m
           WHERE m.group_id = v_group_id AND m.left_at IS NULL
          ON CONFLICT (group_session_id, client_id) DO NOTHING;
        END IF;
      END LOOP;
      v_week := v_week + v_cycle;
    END LOOP;

    n_created := n_created + v_created_rule;
    IF v_created_rule > 0 THEN n_extended := n_extended + 1; END IF;
    IF NOT p_dry_run THEN
      UPDATE public.recurring_rules SET generated_until = v_horizon WHERE id = r.id;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'dry_run', p_dry_run, 'today', v_today, 'horizon', v_horizon,
    'series_checked', n_checked, 'series_extended', n_extended,
    'meetings_created', n_created, 'of_which_group', n_group,
    'already_present', n_existing, 'not_extended', v_skipped);
END
$function$;
