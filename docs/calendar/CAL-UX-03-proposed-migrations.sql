-- CAL-UX-03 — PROPOSED, NOT APPLIED. Each part needs the owner's separate approval.
-- Nothing in the app depends on these yet; no colour control is shown until part 1 is approved.

-- Part 1. Per-meeting calendar colour.
-- Today no table stores a colour (appointments, services, clients, groups have no colour column);
-- the calendar colours a meeting from its saved status only (src/lib/sessionStatusColors.ts).
-- One nullable column on the meeting itself: NULL keeps today's status colour, so existing
-- meetings, the client's other meetings and the service are untouched. Existing owner-only
-- row access on appointments already covers the new column.
ALTER TABLE public.appointments
  ADD COLUMN calendar_color text
  CONSTRAINT appointments_calendar_color_check
  CHECK (calendar_color IS NULL OR calendar_color IN ('blue','green','teal','purple','pink','amber','slate'));
COMMENT ON COLUMN public.appointments.calendar_color IS
  'Optional calendar colour chosen for this one meeting; NULL = default status colour.';

-- Part 2. Paying a cancellation fee through the standard Add payment window (incl. partial payment).
-- recalc_appointment_payment_status currently resets a cancelled / no-show meeting to
-- not_applicable whenever its status is not already a paid one, even when a confirmed payment is
-- linked to it, which would erase the charge. The change below is limited to that branch: with a
-- linked confirmed payment the status follows the payment; without one the behaviour is unchanged.
-- Replace only this block inside the existing function body (everything else stays byte-for-byte):
--
--   IF v_status IN ('cancelled','no-show','rescheduled') THEN
--     IF v_alloc > 0 AND v_status <> 'rescheduled' THEN
--       UPDATE public.appointments
--       SET payment_status = CASE
--         WHEN v_alloc >= COALESCE(v_price, 0) AND COALESCE(v_price, 0) > 0
--           THEN CASE WHEN v_all_prepay THEN 'paid_from_prepayment' ELSE 'paid_now' END
--         WHEN v_any_prepay THEN 'partially_paid_from_prepayment'
--         ELSE 'partially_paid'
--       END
--       WHERE id = p_appointment_id;
--       RETURN;
--     END IF;
--     ... existing UPDATE ... RETURN;   -- unchanged
--   END IF;

-- Part 3 (already described in docs/payments/PAY-01-plan.md, Stage 2). All-or-nothing, duplicate-proof
-- saving of a receipt: one database function in a single transaction plus income.request_key with a
-- unique index (user_id, request_key). Until then a receipt is saved as a chain of browser requests
-- with a client-side double-click guard only.
