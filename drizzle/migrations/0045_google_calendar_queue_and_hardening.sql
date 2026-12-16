REVOKE ALL ON public.app_user_connections, public.google_calendar_connections, public.google_calendar_event_links,
  public.google_calendar_external_blocks, public.google_calendar_sync_state, public.google_calendar_issues
  FROM anon, authenticated;
GRANT SELECT ON public.google_calendar_connections, public.google_calendar_external_blocks, public.google_calendar_issues TO authenticated;

CREATE TABLE public.google_calendar_sync_queue (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('appointment', 'days_off')),
  source_id uuid NOT NULL,
  version bigint NOT NULL DEFAULT 1,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, source_type, source_id)
);
CREATE INDEX google_calendar_sync_queue_due_idx ON public.google_calendar_sync_queue (next_attempt_at, user_id);
REVOKE ALL ON public.google_calendar_sync_queue FROM anon, authenticated;
GRANT ALL ON public.google_calendar_sync_queue TO service_role;
ALTER TABLE public.google_calendar_sync_queue ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.google_calendar_enqueue()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  r record;
  v_user uuid;
  v_id uuid;
  v_type text;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  IF TG_TABLE_NAME = 'appointments' THEN
    IF r.is_demo THEN RETURN NULL; END IF;
    v_type := 'appointment'; v_user := r.user_id; v_id := r.id;
  ELSIF TG_TABLE_NAME = 'group_sessions' THEN
    IF r.is_demo THEN RETURN NULL; END IF;
    v_type := 'appointment'; v_user := r.user_id; v_id := r.appointment_id;
  ELSE
    v_type := 'days_off'; v_user := r.user_id; v_id := r.id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.google_calendar_connections c
     WHERE c.user_id = v_user AND c.is_enabled AND c.destination_calendar_id IS NOT NULL
  ) THEN
    INSERT INTO public.google_calendar_sync_queue AS q (user_id, source_type, source_id)
    VALUES (v_user, v_type, v_id)
    ON CONFLICT (user_id, source_type, source_id) DO UPDATE
      SET version = q.version + 1, attempts = 0, next_attempt_at = now(), last_error = NULL, updated_at = now();
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Export is best effort: it must never block saving a meeting.
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.google_calendar_enqueue() FROM public, anon, authenticated;

CREATE TRIGGER google_calendar_enqueue_appointments
  AFTER INSERT OR DELETE OR UPDATE OF scheduled_at, duration_minutes, status, group_session_id
  ON public.appointments FOR EACH ROW EXECUTE FUNCTION public.google_calendar_enqueue();
CREATE TRIGGER google_calendar_enqueue_group_sessions
  AFTER INSERT OR DELETE ON public.group_sessions
  FOR EACH ROW EXECUTE FUNCTION public.google_calendar_enqueue();
CREATE TRIGGER google_calendar_enqueue_days_off
  AFTER INSERT OR DELETE OR UPDATE OF date, type, custom_start_time, custom_end_time, is_non_working
  ON public.days_off FOR EACH ROW EXECUTE FUNCTION public.google_calendar_enqueue();

CREATE UNIQUE INDEX google_calendar_issues_open_uniq
  ON public.google_calendar_issues (user_id, kind, COALESCE(source_type, ''), COALESCE(source_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE resolved_at IS NULL;