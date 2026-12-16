ALTER TABLE public.session_booking_requests
  ADD COLUMN origin text CHECK (origin IS NULL OR origin IN ('profile','direct'));
COMMENT ON COLUMN public.session_booking_requests.origin IS
  'Where the visitor opened the booking form from: public profile page or a directly shared link. NULL = not recorded.';

CREATE FUNCTION public.public_set_booking_origin(p_request_id uuid, p_origin text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.session_booking_requests
     SET origin = p_origin
   WHERE id = p_request_id AND origin IS NULL
     AND p_origin IN ('profile','direct')
     AND created_at > now() - interval '10 minutes'
$$;
REVOKE ALL ON FUNCTION public.public_set_booking_origin(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_set_booking_origin(uuid, text) TO anon, authenticated;