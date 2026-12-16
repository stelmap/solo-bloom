-- FIN-UX-03 · step 2 · profile page versus direct link for booking requests.  APPLIED 16 Dec 2026 as drizzle/migrations/0047_booking_request_origin.sql (this file is the reviewed copy with notes and rollback).
-- Change from the plan of 16 Dec: the live booking function public_create_booking is NOT touched.
-- Adding a parameter to it would mean dropping and recreating the function every booking depends on;
-- instead the booking page reports the origin right after a successful request through a small
-- set-once function. Existing requests stay NULL = "origin not recorded".

ALTER TABLE public.session_booking_requests
  ADD COLUMN origin text CHECK (origin IS NULL OR origin IN ('profile','direct'));
COMMENT ON COLUMN public.session_booking_requests.origin IS
  'Where the visitor opened the booking form from: public profile page or a directly shared link. NULL = not recorded.';

CREATE FUNCTION public.public_set_booking_origin(p_request_id uuid, p_origin text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  -- Only the visitor who just made the request knows its id; the value can be set once, within ten
  -- minutes, and only to one of two labels. Nothing else on the request can be changed through this.
  UPDATE public.session_booking_requests
     SET origin = p_origin
   WHERE id = p_request_id AND origin IS NULL
     AND p_origin IN ('profile','direct')
     AND created_at > now() - interval '10 minutes'
$$;
REVOKE ALL ON FUNCTION public.public_set_booking_origin(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_set_booking_origin(uuid, text) TO anon, authenticated;

-- Side effect to know about: the update refreshes updated_at on the request (existing trigger
-- session_booking_requests_updated_at) and is seen by the owner's live booking inbox as a change.
-- Rollback:
--   DROP FUNCTION public.public_set_booking_origin(uuid, text);
--   ALTER TABLE public.session_booking_requests DROP COLUMN origin;
