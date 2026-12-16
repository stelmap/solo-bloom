-- CAL-UX-04 · Package 3 of 3 — keep a charged cancellation's payment status.  PROPOSED, NOT APPLIED.
-- Independent of packages 1 and 2. Needs its own owner approval. Touches a money-status function.
--
-- Current state (live definition read 2026-12-16): recalc_appointment_payment_status(), which the
-- app calls after linking or unlinking a payment, treats every cancelled / no-show meeting the
-- same: an already "paid" status is kept, anything else becomes not_applicable. A charged
-- cancellation waits as waiting_for_payment, so linking a receipt to it ERASES the charge instead
-- of marking it paid. That is why the card today pays a cancellation fee through the correction
-- window, and why a partial payment of a fee is not possible.
--
-- Change: one extra branch, only for a cancelled / no-show meeting that already carries a charge
-- (waiting_for_payment, partially_paid, partially_paid_from_prepayment). For those the status
-- follows the linked confirmed money. Every other path is byte-for-byte the current function.
-- Allocation rules, invoices, expected payments and prepayment consumption are not changed.

-- ── Forward ────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.recalc_appointment_payment_status(p_appointment_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid;
  v_price numeric;
  v_scheduled timestamptz;
  v_status text;
  v_pay text;                                   -- NEW
  v_alloc numeric;
  v_min_pay_date date;
  v_all_prepay boolean;
  v_any_prepay boolean;
  v_new_status text;
BEGIN
  SELECT user_id, price, scheduled_at, status, payment_status      -- NEW: payment_status
  INTO v_user, v_price, v_scheduled, v_status, v_pay
  FROM public.appointments WHERE id = p_appointment_id;
  IF v_user IS NULL THEN RETURN; END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() <> v_user AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT COALESCE(SUM(isa.allocated_amount), 0),
         MIN(i.date),
         COALESCE(bool_and(isa.from_prepayment), false),
         COALESCE(bool_or(isa.from_prepayment), false)
  INTO v_alloc, v_min_pay_date, v_all_prepay, v_any_prepay
  FROM public.income_session_allocations isa
  JOIN public.income i ON i.id = isa.income_id
  WHERE isa.appointment_id = p_appointment_id
    AND i.status = 'confirmed';

  IF v_status IN ('cancelled','no-show','rescheduled') THEN
    -- NEW branch: a charged cancellation / no-show keeps its charge and follows the money.
    IF v_status IN ('cancelled','no-show')
       AND v_pay IN ('waiting_for_payment','partially_paid','partially_paid_from_prepayment')
       AND COALESCE(v_price, 0) > 0 THEN
      UPDATE public.appointments
      SET payment_status = CASE
        WHEN v_alloc <= 0 THEN 'waiting_for_payment'
        WHEN v_alloc >= v_price THEN CASE WHEN v_all_prepay THEN 'paid_from_prepayment' ELSE 'paid_now' END
        WHEN v_any_prepay THEN 'partially_paid_from_prepayment'
        ELSE 'partially_paid'
      END
      WHERE id = p_appointment_id;
      RETURN;
    END IF;
    -- END NEW branch

    UPDATE public.appointments
    SET payment_status = CASE
      WHEN payment_status IN ('paid_now','paid_in_advance','partially_paid','paid_from_prepayment','partially_paid_from_prepayment') THEN payment_status
      ELSE 'not_applicable'
    END
    WHERE id = p_appointment_id;
    RETURN;
  END IF;

  IF v_alloc <= 0 THEN
    IF v_status <> 'completed' THEN
      UPDATE public.appointments
      SET payment_status = 'not_applicable'
      WHERE id = p_appointment_id
        AND payment_status NOT IN ('paid_now','paid_in_advance','partially_paid','paid_from_prepayment','partially_paid_from_prepayment');
    ELSE
      UPDATE public.appointments
      SET payment_status = CASE
        WHEN payment_status IN ('paid_now','paid_in_advance','partially_paid','paid_from_prepayment','partially_paid_from_prepayment') THEN 'unpaid'
        WHEN payment_status = 'not_applicable' THEN 'waiting_for_payment'
        ELSE payment_status
      END
      WHERE id = p_appointment_id;
    END IF;
    RETURN;
  END IF;

  IF v_alloc >= COALESCE(v_price, 0) AND COALESCE(v_price,0) > 0 THEN
    IF v_all_prepay THEN
      -- Fully covered by prepayment pool consumption.
      v_new_status := 'paid_from_prepayment';
    ELSIF v_status = 'completed' THEN
      -- Completed sessions never stay "paid_in_advance" — the money is no
      -- longer reserved, it has been earned. Collapse to plain "paid_now".
      v_new_status := 'paid_now';
    ELSIF v_min_pay_date IS NOT NULL AND v_min_pay_date < v_scheduled::date THEN
      v_new_status := 'paid_in_advance';
    ELSE
      v_new_status := 'paid_now';
    END IF;
  ELSE
    IF v_any_prepay THEN
      v_new_status := 'partially_paid_from_prepayment';
    ELSE
      v_new_status := 'partially_paid';
    END IF;
  END IF;

  UPDATE public.appointments
  SET payment_status = v_new_status
  WHERE id = p_appointment_id;
END $function$;

-- ── Rollback ───────────────────────────────────────────────────────────────────────────────
-- Re-create the function with the three NEW parts removed (the v_pay variable, payment_status in
-- the first SELECT, and the block between "NEW branch" and "END NEW branch"). The result is the
-- definition that is live today. No data migration either way: the function only changes a
-- meeting when the app calls it for that meeting. Meetings paid through the new branch keep
-- their paid status after a rollback (the old branch preserves paid statuses).

-- ── Impact ─────────────────────────────────────────────────────────────────────────────────
-- * No backfill and nothing runs at migration time. Signature, owner check, SECURITY DEFINER,
--   search_path and grants are unchanged (CREATE OR REPLACE keeps grants).
-- * Live data today (counts only, read-only query):
--     cancelled · not_applicable        638  (18 have linked money, 1 has an open expected payment)
--     cancelled · paid_now               26  (none has linked money)
--     cancelled · waiting_for_payment     1
--     no-show   · not_applicable         58  (2 have linked money)
--     no-show   · paid_now              112  (2 have linked money)
--   Only the single waiting_for_payment row can ever enter the new branch. The 20 uncharged
--   cancellations with linked money stay not_applicable (the new branch requires an existing
--   charge), and the 138 legacy "paid" cancellations keep their status exactly as today.
-- * Not changed: who decides to charge (cancellationRule / useCancelAppointment), the amount,
--   expected_payments rows, invoices (still one per receipt from the income trigger), prepayment
--   consumption, completed and scheduled meetings.
-- * Known limit that stays: a legacy "paid" cancellation whose money is later unlinked keeps
--   its paid status (existing behaviour, deliberately not altered here).

-- ── App work after approval (not built yet) ────────────────────────────────────────────────
-- Card: a charged cancellation uses the same Add payment window as any meeting (today it uses
-- the correction window); partial receipt leaves the rest as that meeting's open fee; the
-- unpaid list keeps the fee until fully paid. Still saved by the current chain of requests —
-- see the PAY-01 dependency note in README.md.

-- ── Acceptance tests (synthetic owner, isolated rows) ──────────────────────────────────────
-- Fee €80, meeting cancelled, payment_status = waiting_for_payment:
--  1. link €80 confirmed → paid_now; one income row, one invoice, no second charge.
--  2. link €30 → partially_paid; unlink it → waiting_for_payment (never not_applicable).
--  3. link €30 then €50 → paid_now; two receipts, two invoices, total 80.
--  4. link €80 with from_prepayment = true → paid_from_prepayment; no new income.
--  5. no-show with charge behaves as 1–4.
-- Unchanged paths (must give the same result before and after the migration):
--  6. uncharged cancellation (not_applicable), with or without linked money → not_applicable.
--  7. cancelled · paid_now with no linked money → paid_now.
--  8. completed: 0 → waiting_for_payment / unpaid, partial → partially_paid, full → paid_now.
--  9. scheduled with earlier payment date → paid_in_advance.
-- 10. another owner calling the function for this meeting → 'Access denied'.
-- 11. price 0 cancelled meeting → not_applicable.
