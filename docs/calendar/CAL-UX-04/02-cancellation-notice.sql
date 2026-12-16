-- CAL-UX-04 · Package 2 of 3 — editable cancellation notice.  PROPOSED, NOT APPLIED.
-- Independent of packages 1 and 3. Needs its own owner approval.
--
-- Current state: the notice period is not stored anywhere. The card uses the constant
-- DEFAULT_CANCELLATION_NOTICE_HOURS = 24 (src/lib/meetingCard.ts → cancellationRule).
-- booking_availability.min_notice_hours is a different rule (how late a client may BOOK) and is
-- deliberately not reused.

-- ── Forward ────────────────────────────────────────────────────────────────────────────────
-- (a) Practice setting, 24 h by default for every existing and new practice.
ALTER TABLE public.profiles
  ADD COLUMN cancellation_notice_hours integer NOT NULL DEFAULT 24
  CONSTRAINT profiles_cancellation_notice_hours_check
  CHECK (cancellation_notice_hours BETWEEN 0 AND 720);
COMMENT ON COLUMN public.profiles.cancellation_notice_hours IS
  'Free-cancellation notice in hours for the practice; meetings inherit it unless they carry their own value.';

-- (b) Per-meeting value: NULL = inherit the practice setting. Written in two cases only:
--     the owner overrides it for one meeting, or the meeting is cancelled / marked no-show
--     (the value that applied is frozen, so later changes of the practice setting cannot
--     rewrite the conditions of a past decision).
ALTER TABLE public.appointments
  ADD COLUMN cancellation_notice_hours integer
  CONSTRAINT appointments_cancellation_notice_hours_check
  CHECK (cancellation_notice_hours IS NULL OR cancellation_notice_hours BETWEEN 0 AND 720);
COMMENT ON COLUMN public.appointments.cancellation_notice_hours IS
  'Notice (hours) for this meeting; NULL = practice setting. Frozen when the meeting is cancelled.';

-- ── Rollback ───────────────────────────────────────────────────────────────────────────────
-- The app falls back to the 24 h constant when the columns are absent/unused.
--   ALTER TABLE public.appointments DROP COLUMN cancellation_notice_hours;
--   ALTER TABLE public.profiles     DROP COLUMN cancellation_notice_hours;

-- ── Impact ─────────────────────────────────────────────────────────────────────────────────
-- * profiles: constant default, no rewrite; every practice reads 24 = exactly today's behaviour.
-- * appointments: all existing rows stay NULL. Past cancellations are NOT back-filled: the
--   conditions that applied then were never recorded, so the card shows "24 h (default at the
--   time)" for them rather than a guessed value.
-- * The charge decision itself is unchanged: still cancellationRule (therapist → never; client
--   at/before the threshold → never; late or no-show → ask). Only the number of hours becomes data.
-- * No payment, invoice or expected-payment row is read or written by this package.
-- * Not exposed to visitors: public_get_booking_page does not return the column. Showing the
--   policy to clients on the booking page or in emails would be a separate, later decision.
-- * Access: existing owner-only policies on both tables; no new grant, function or trigger.
-- * google_calendar_enqueue_appointments does not fire for this column.

-- ── App work after approval (not built yet) ────────────────────────────────────────────────
-- Settings: one numeric field "Free cancellation up to N hours before". Card, Appointment tab:
-- shows the effective value with "practice setting" / "set for this meeting", editable while the
-- meeting is open. useCancelAppointment writes the effective value together with the status.
-- The resolver already exists and is tested: effectiveNoticeHours() in src/lib/meetingCard.ts.

-- ── Acceptance tests ───────────────────────────────────────────────────────────────────────
-- 1. After migration every profile has 24; every appointment NULL.
-- 2. Practice sets 48: a meeting 30 h away cancelled by the client → "ask whether to charge";
--    with 24 it was free. Exactly 48 h → free (boundary is inclusive, as today).
-- 3. Meeting with its own value 12 while practice is 48 → 12 applies to that meeting only.
-- 4. Cancel at practice = 24, then change practice to 72 → the cancelled meeting still shows 24.
-- 5. Values −1 and 721 rejected by the CHECK.
-- 6. Therapist cancellation never asks to charge regardless of hours.
-- 7. Another owner cannot read or change either value.
