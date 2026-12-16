-- ENG-01 · PROPOSED, NOT APPLIED. Needs the owner's explicit approval (the earlier database
-- permission covered public-page analytics only).
--
-- Why: today "already celebrated" lives in the `growth` key of profiles.onboarding_state. Two
-- devices that open the app in the same second could both read "not yet" and both celebrate, and
-- a save from one device replaces the whole settings value. One row per practice, achievement and
-- period with a unique key makes the first writer win, whatever the timing.
--
-- Adds one table and one function. Changes no existing table, function or policy.

CREATE TABLE public.practice_achievements (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement text NOT NULL CHECK (achievement ~ '^[a-z0-9_]{2,40}$'),
  period text NOT NULL DEFAULT '' CHECK (period = '' OR period ~ '^\d{4}-\d{2}$'),  -- '' = lifetime
  recorded_on date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  silent boolean NOT NULL DEFAULT false,            -- recorded without a celebration (first run, import, correction)
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, achievement, period)
);
ALTER TABLE public.practice_achievements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.practice_achievements FROM PUBLIC, anon;
GRANT SELECT ON public.practice_achievements TO authenticated;
GRANT ALL ON public.practice_achievements TO service_role;
CREATE POLICY "Owners read own achievements" ON public.practice_achievements
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
-- No insert/update/delete policy: rows are added only through the function below.

-- Returns true only for the caller that actually inserted the row, so exactly one device celebrates.
CREATE FUNCTION public.claim_achievement(p_achievement text, p_period text, p_silent boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rows integer;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  INSERT INTO public.practice_achievements (user_id, achievement, period, silent)
  VALUES (auth.uid(), p_achievement, coalesce(p_period, ''), coalesce(p_silent, false))
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows = 1;
END $$;
REVOKE ALL ON FUNCTION public.claim_achievement(text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_achievement(text, text, boolean) TO authenticated, service_role;

-- Rollback:
--   DROP FUNCTION public.claim_achievement(text, text, boolean);
--   DROP TABLE public.practice_achievements;
