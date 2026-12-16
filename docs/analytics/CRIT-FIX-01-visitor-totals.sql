-- CRIT-FIX-01 / BUG-06 — exact "Visitors" on the owner's public page card.
-- STATUS: NOT APPLIED to the live database. Needs separate owner approval.
-- Verified only on the disposable local test database (three browsers: card showed 5, now 3).
--
-- Why: get_my_public_page_stats returns one row per (origin, page). The same browser appears in
-- several of those rows, and the rows cannot be added up outside the database because the visit
-- table is not readable by the app. This adds ONE read-only function that counts each
-- practice-scoped anonymous browser key once. Nothing existing is changed or removed:
-- no table change, no new stored data, same consent rules, same owner scoping (auth.uid()).
CREATE OR REPLACE FUNCTION public.get_my_public_page_totals(p_from date, p_to date)
 RETURNS TABLE(visitors bigint, views bigint, click_visitors bigint, first_day date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT count(DISTINCT e.visitor_hash) FILTER (WHERE e.event_type IN ('profile_view','booking_page_view')),
         coalesce(sum(e.views) FILTER (WHERE e.event_type IN ('profile_view','booking_page_view')), 0)::bigint,
         count(DISTINCT e.visitor_hash) FILTER (WHERE e.event_type = 'booking_click'),
         (SELECT min(x.occurred_on) FROM public.public_page_events x WHERE x.user_id = auth.uid())
    FROM public.public_page_events e
   WHERE e.user_id = auth.uid() AND e.occurred_on BETWEEN p_from AND p_to
$function$;
REVOKE ALL ON FUNCTION public.get_my_public_page_totals(date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_public_page_totals(date, date) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_my_public_page_totals(date, date) TO authenticated, service_role;

-- ROLLBACK
-- DROP FUNCTION IF EXISTS public.get_my_public_page_totals(date, date);
