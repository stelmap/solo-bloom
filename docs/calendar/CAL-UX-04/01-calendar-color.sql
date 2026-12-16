-- CAL-UX-04 · Package 1 of 3 — per-meeting calendar colour.  PROPOSED, NOT APPLIED.
-- Independent of packages 2 and 3. Needs its own owner approval.
--
-- Current state (read from the live schema on 2026-12-16): no table has a colour column
-- (appointments, services, clients, groups, recurring_rules). The calendar colours a block from
-- its status and type only (src/lib/sessionStatusColors.ts, src/lib/calendarVisuals.ts).

-- ── Forward ────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.appointments
  ADD COLUMN calendar_color text
  CONSTRAINT appointments_calendar_color_check
  CHECK (calendar_color IS NULL
         OR calendar_color IN ('blue','green','teal','purple','pink','amber','slate'));
COMMENT ON COLUMN public.appointments.calendar_color IS
  'Optional colour chosen for this one meeting; NULL = default status/type colour.';

-- ── Rollback ───────────────────────────────────────────────────────────────────────────────
-- Loses only the colours chosen after the forward step; every other value is untouched.
-- (The app must stop reading the column first; a plain "stop using it" also works as rollback.)
--   ALTER TABLE public.appointments DROP COLUMN calendar_color;

-- ── Impact ─────────────────────────────────────────────────────────────────────────────────
-- * Nullable, no default: no table rewrite, existing 14,149 meetings stay NULL = today's look.
-- * Services, clients, groups and recurring rules are not touched; a colour never spreads to
--   the client's other meetings or to the rest of a recurring series (each occurrence has its own row).
-- * Access: the existing owner-only policy "Users manage own appointments" covers the column.
-- * Triggers on an update of this column: audit_appointments_w (one audit row, as for any edit),
--   update_appointments_updated_at, aa_practice_write_access (read-only accounts cannot change it).
--   google_calendar_enqueue_appointments is limited to scheduled_at/duration_minutes/status/
--   group_session_id, so a colour change does NOT trigger a Google sync and is never sent to Google.
-- * No money table, invoice or payment status is read or written.
-- * Palette names are stored, not hex values, so the theme decides the actual shade.

-- ── App work after approval (not built yet) ────────────────────────────────────────────────
-- Appointment tab: seven swatches + "Default"; save through the existing appointment update;
-- calendar block uses the colour as an accent while status stays readable as text/icon;
-- refresh the calendar queries on save.

-- ── Acceptance tests ───────────────────────────────────────────────────────────────────────
-- 1. Existing meetings: SELECT count(*) FROM appointments WHERE calendar_color IS NOT NULL  → 0.
-- 2. Owner sets 'teal' on one meeting → only that row changes; sibling meetings of the same
--    client, service and recurring_rule_id still NULL.
-- 3. UPDATE … SET calendar_color = 'red' → rejected by the CHECK.
-- 4. Another signed-in owner cannot read or update the row (existing policy).
-- 5. No new row in google_calendar_sync_queue after a colour-only update.
-- 6. Reload the calendar (week/day/month): colour persists; "Default" restores NULL.
-- 7. payment_status, price, income, expected_payments identical before and after.
