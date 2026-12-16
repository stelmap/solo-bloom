# FIN-UX-01 D6 — public page figures: tracking and database plan

Status: **plan only, nothing applied.** D6 approves this in principle; the exact SQL below is shown first because it adds an endpoint visitors can call without signing in and (step 2) touches the booking function. Approve step 1 and step 2 separately.

## What exists today (checked in code and schema)
- Public profile `/therapist/:slug` and booking page `/book/:token` send page views only to the admin analytics table, which owners cannot read. No "Book" click event exists.
- `session_booking_requests` stores every request from the booking page but not whether the visitor came from the profile or from a directly shared link.
- So the Practice Overview card currently says visits are **not measured** (never shown as 0).

## Step 1 — visits and "Book" clicks (new table + two functions, no existing object changed)

```sql
CREATE TABLE public.public_page_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,      -- practice owner
  event_type text NOT NULL CHECK (event_type IN ('profile_view','booking_click','booking_page_view')),
  origin text NOT NULL CHECK (origin IN ('profile','direct')),
  visitor_hash text NOT NULL CHECK (char_length(visitor_hash) = 64),       -- sha256(owner id || random browser key)
  occurred_on date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One row per visitor, event, origin and day: repeat loads the same day are not stored again.
CREATE UNIQUE INDEX public_page_events_daily_uniq
  ON public.public_page_events (user_id, event_type, origin, visitor_hash, occurred_on);
ALTER TABLE public.public_page_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_page_events FROM PUBLIC, anon, authenticated;
-- No policies: nobody reads or writes the table directly; only the two functions below do.

CREATE FUNCTION public.public_record_page_event(p_key text, p_event text, p_origin text, p_visitor text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid;
BEGIN
  IF p_event NOT IN ('profile_view','booking_click','booking_page_view')
     OR p_origin NOT IN ('profile','direct')
     OR p_visitor IS NULL OR char_length(p_visitor) NOT BETWEEN 16 AND 64 THEN RETURN; END IF;
  SELECT bl.user_id INTO v_owner FROM public.booking_links bl
   WHERE bl.is_active AND (bl.token = p_key OR lower(bl.slug) = lower(trim(p_key))) LIMIT 1;
  IF v_owner IS NULL THEN RETURN; END IF;                         -- unknown or inactive link: ignore
  IF auth.uid() = v_owner THEN RETURN; END IF;                    -- the owner's own signed-in visits
  INSERT INTO public.public_page_events (user_id, event_type, origin, visitor_hash)
  VALUES (v_owner, p_event, p_origin, encode(digest(v_owner::text || p_visitor, 'sha256'), 'hex'))
  ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.public_record_page_event(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_record_page_event(text,text,text,text) TO anon, authenticated;

CREATE FUNCTION public.get_my_public_page_stats(p_from date, p_to date)
RETURNS TABLE(origin text, event_type text, visitors bigint, events bigint, first_day date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT e.origin, e.event_type, count(DISTINCT e.visitor_hash), count(*), min(e.occurred_on)
  FROM public.public_page_events e
  WHERE e.user_id = auth.uid() AND e.occurred_on BETWEEN p_from AND p_to
  GROUP BY 1, 2
$$;
REVOKE ALL ON FUNCTION public.get_my_public_page_stats(date,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_public_page_stats(date,date) TO authenticated;
```

Rollback: `DROP FUNCTION` both, `DROP TABLE public.public_page_events` (removes only the new counters).

Privacy and limits
- Stored: owner id, event name, origin, a one-way hash, a day. **Not stored:** IP address, browser details, name, email, request id, any clinical or client data. Nothing is sent to an external tool.
- The browser key is created only after the visitor accepts analytics cookies and is deleted when consent is withdrawn; without consent nothing is recorded, so figures are a lower bound and are labelled as such.
- Excluded reliably: the owner's signed-in visits, previews and localhost (the app does not call the function there), mockup and demo routes. Not reliably excluded: the owner browsing signed out, and scripted traffic that mimics a browser — this is the remaining ANA-PROD-01 dependency.
- The daily unique index caps what one browser key can add, but a script rotating keys can still inflate counts; request limiting is not available on this platform, so the card would call these "measured visits", not audited figures.
- History: counting starts on the day of approval; earlier periods show "not measured", never 0 (`first_day` drives that label).

## Step 2 — page versus direct link for bookings (one nullable column + one optional parameter)

```sql
ALTER TABLE public.session_booking_requests
  ADD COLUMN origin text CHECK (origin IS NULL OR origin IN ('profile','direct'));
```
plus an optional `p_origin text DEFAULT NULL` on `public_create_booking`, written into the new column and into nothing else. The slot check, the advisory lock and the Google busy-time check stay byte-for-byte. Existing requests stay NULL = "origin not recorded".
Rollback: drop the column; restore the previous function text.

With step 2 the detailed screen can show two separate funnels (page: visit → Book click → request → confirmed → new client; direct link: opened → request → confirmed → new client). "New" = the client record did not exist before the request; pending and cancelled are listed separately; unique clients are counted apart from appointments. Without step 2, bookings are shown as one combined figure and no conversion rate is calculated.

## App work after approval
`src/lib/publicPageTracking.ts` (consent-gated call), calls in the public profile and booking pages, `usePublicPageStats`, the Practice Overview card and the detailed screen from the mockup; tests for consent off, owner visit, preview host, duplicate same-day view, month boundary and "not measured before first_day".
