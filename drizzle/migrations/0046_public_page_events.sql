CREATE TABLE public.public_page_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('profile_view','booking_click','booking_page_view')),
  origin text NOT NULL CHECK (origin IN ('profile','direct')),
  visitor_hash text NOT NULL CHECK (char_length(visitor_hash) = 64),
  occurred_on date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  views integer NOT NULL DEFAULT 1 CHECK (views BETWEEN 1 AND 50),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX public_page_events_daily_uniq
  ON public.public_page_events (user_id, event_type, origin, visitor_hash, occurred_on);
CREATE INDEX public_page_events_owner_day_idx ON public.public_page_events (user_id, occurred_on);

REVOKE ALL ON public.public_page_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.public_page_events TO service_role;
ALTER TABLE public.public_page_events ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.public_record_page_event(p_key text, p_event text, p_origin text, p_visitor text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_owner uuid;
  v_today date := (now() AT TIME ZONE 'UTC')::date;
BEGIN
  IF p_event IS NULL OR p_event NOT IN ('profile_view','booking_click','booking_page_view')
     OR p_origin IS NULL OR p_origin NOT IN ('profile','direct')
     OR p_visitor IS NULL OR p_visitor !~ '^[A-Za-z0-9_-]{16,64}$' THEN
    RETURN;
  END IF;
  SELECT bl.user_id INTO v_owner
    FROM public.booking_links bl
   WHERE bl.is_active = true AND (bl.token = p_key OR lower(bl.slug) = lower(trim(coalesce(p_key, ''))))
   LIMIT 1;
  IF v_owner IS NULL THEN RETURN; END IF;
  IF auth.uid() = v_owner THEN RETURN; END IF;
  IF (SELECT count(*) FROM public.public_page_events e WHERE e.user_id = v_owner AND e.occurred_on = v_today) >= 5000 THEN
    RETURN;
  END IF;
  INSERT INTO public.public_page_events (user_id, event_type, origin, visitor_hash, occurred_on)
  VALUES (v_owner, p_event, p_origin, encode(sha256(convert_to(v_owner::text || p_visitor, 'UTF8')), 'hex'), v_today)
  ON CONFLICT (user_id, event_type, origin, visitor_hash, occurred_on)
  DO UPDATE SET views = LEAST(public.public_page_events.views + 1, 50);
END $$;
REVOKE ALL ON FUNCTION public.public_record_page_event(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_record_page_event(text, text, text, text) TO anon, authenticated;

CREATE FUNCTION public.get_my_public_page_stats(p_from date, p_to date)
RETURNS TABLE(origin text, event_type text, visitors bigint, views bigint, first_day date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.origin, e.event_type, count(DISTINCT e.visitor_hash), sum(e.views)::bigint,
         (SELECT min(x.occurred_on) FROM public.public_page_events x WHERE x.user_id = auth.uid())
    FROM public.public_page_events e
   WHERE e.user_id = auth.uid() AND e.occurred_on BETWEEN p_from AND p_to
   GROUP BY e.origin, e.event_type
$$;
REVOKE ALL ON FUNCTION public.get_my_public_page_stats(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_public_page_stats(date, date) TO authenticated;