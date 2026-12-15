ALTER TABLE public.days_off ADD COLUMN series_id uuid;
COMMENT ON COLUMN public.days_off.series_id IS 'Shared by every occurrence of one recurring unavailable-time block; NULL for one-off rows.';
CREATE INDEX days_off_series_id_idx ON public.days_off (series_id) WHERE series_id IS NOT NULL;

-- Link existing recurring blocks: occurrences created by one save share user and created_at.
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
WITH g AS (
  SELECT user_id, created_at, gen_random_uuid() AS sid
  FROM public.days_off
  WHERE type = 'blocked_time'
  GROUP BY user_id, created_at
  HAVING count(*) > 1
)
UPDATE public.days_off d
SET series_id = g.sid
FROM g
WHERE d.type = 'blocked_time' AND d.user_id = g.user_id AND d.created_at = g.created_at;
SELECT set_config('request.jwt.claims', '', true);

CREATE OR REPLACE FUNCTION public.update_blocked_time_series(
  p_block_id uuid, p_scope text, p_date date, p_start text, p_end text
) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v public.days_off;
  v_shift integer;
  v_series uuid;
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED' USING ERRCODE = '42501'; END IF;
  IF p_scope IS NULL OR p_scope NOT IN ('this', 'following', 'all') THEN
    RAISE EXCEPTION 'INVALID_SCOPE' USING ERRCODE = '22023';
  END IF;
  IF p_date IS NULL OR p_start IS NULL OR p_end IS NULL
     OR p_start !~ '^[0-2][0-9]:[0-5][0-9]:[0-5][0-9]$'
     OR p_end !~ '^[0-2][0-9]:[0-5][0-9]:[0-5][0-9]$'
     OR p_end <= p_start THEN
    RAISE EXCEPTION 'INVALID_RANGE' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v FROM public.days_off
  WHERE id = p_block_id AND user_id = auth.uid() AND type = 'blocked_time'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BLOCK_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;

  IF p_scope = 'this' OR v.series_id IS NULL THEN
    UPDATE public.days_off
    SET date = p_date, custom_start_time = p_start, custom_end_time = p_end, updated_at = now()
    WHERE id = v.id;
    RETURN 1;
  END IF;

  v_shift := p_date - v.date;
  -- "This and following" splits the series so earlier occurrences stay as they were.
  v_series := CASE WHEN p_scope = 'following' THEN gen_random_uuid() ELSE v.series_id END;

  UPDATE public.days_off
  SET date = date + v_shift, custom_start_time = p_start, custom_end_time = p_end,
      series_id = v_series, updated_at = now()
  WHERE user_id = auth.uid() AND type = 'blocked_time' AND series_id = v.series_id
    AND (p_scope = 'all' OR date >= v.date);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.delete_blocked_time_series(p_block_id uuid, p_scope text)
RETURNS SETOF public.days_off
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v public.days_off;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED' USING ERRCODE = '42501'; END IF;
  IF p_scope IS NULL OR p_scope NOT IN ('this', 'following', 'all') THEN
    RAISE EXCEPTION 'INVALID_SCOPE' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v FROM public.days_off
  WHERE id = p_block_id AND user_id = auth.uid() AND type = 'blocked_time'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BLOCK_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;

  RETURN QUERY
  DELETE FROM public.days_off d
  WHERE d.user_id = auth.uid() AND d.type = 'blocked_time'
    AND (
      d.id = v.id
      OR (p_scope <> 'this' AND v.series_id IS NOT NULL AND d.series_id = v.series_id
          AND (p_scope = 'all' OR d.date >= v.date))
    )
  RETURNING d.*;
END $$;

REVOKE ALL ON FUNCTION public.update_blocked_time_series(uuid, text, date, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_blocked_time_series(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_blocked_time_series(uuid, text, date, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_blocked_time_series(uuid, text) TO authenticated, service_role;