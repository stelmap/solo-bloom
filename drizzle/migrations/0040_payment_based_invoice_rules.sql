CREATE OR REPLACE FUNCTION public._issue_payment_invoice(p_income_id uuid, p_action text DEFAULT 'created')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_income public.income%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_client public.clients%ROWTYPE;
  v_appointment public.appointments%ROWTYPE;
  v_service text; v_date date; v_number text; v_rate numeric; v_net numeric; v_language text; v_id uuid; v_cancel text;
BEGIN
  SELECT * INTO v_income FROM public.income WHERE id = p_income_id;
  IF NOT FOUND OR v_income.status <> 'confirmed' OR v_income.amount <= 0
     OR v_income.source = 'prepayment_withdrawal' OR v_income.payment_source = 'prepaid_balance' THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('invoice:' || v_income.user_id::text, 0));
  SELECT id INTO v_id FROM public.invoices WHERE income_id = v_income.id;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  SELECT * INTO v_profile FROM public.profiles WHERE user_id = v_income.user_id;
  SELECT * INTO v_client FROM public.clients WHERE id = v_income.client_id AND user_id = v_income.user_id;
  SELECT * INTO v_appointment FROM public.appointments WHERE id = v_income.appointment_id AND user_id = v_income.user_id;
  SELECT name INTO v_service FROM public.services WHERE id = v_appointment.service_id AND user_id = v_income.user_id;
  v_language := COALESCE(v_profile.language, 'uk');
  v_service := COALESCE(v_service, NULLIF(v_income.description,''), CASE v_language WHEN 'en' THEN 'Payment' WHEN 'ru' THEN 'Оплата' WHEN 'pl' THEN 'Płatność' WHEN 'fr' THEN 'Paiement' WHEN 'de' THEN 'Zahlung' ELSE 'Оплата' END);
  IF v_appointment.status IN ('cancelled','no_show') THEN
    v_cancel := CASE v_language WHEN 'en' THEN 'Cancellation fee' WHEN 'ru' THEN 'Плата за отмену' WHEN 'pl' THEN 'Opłata za odwołanie' WHEN 'fr' THEN 'Frais d''annulation' WHEN 'de' THEN 'Stornogebühr' ELSE 'Плата за скасування' END;
    v_service := v_cancel || ' — ' || v_service;
  END IF;
  v_date := COALESCE(v_appointment.scheduled_at::date, v_income.session_date, v_income.date);
  v_number := public._next_invoice_number(v_income.user_id, to_char(v_date, 'YYYY/MM/DD') || '/');
  v_rate := CASE WHEN COALESCE(v_profile.vat_mode, 'none') = 'none' THEN 0 ELSE COALESCE(v_profile.vat_rate, 0) END;
  v_net := round(v_income.amount / (1 + v_rate / 100), 2);
  PERFORM set_config('app.invoice_audit_action', p_action, true);
  INSERT INTO public.invoices (user_id, income_id, appointment_id, client_id, invoice_number, invoice_date, session_date, service_name, client_name, client_email, client_phone, client_billing_address, client_billing_country, client_billing_tax_id, client_billing_company, provider_name, provider_business_name, provider_email, provider_phone, provider_business_id, provider_business_id_type, provider_business_country, provider_address, payment_status, payment_method, payment_date, net_amount, vat_rate, vat_amount, total_amount, vat_mode, currency, language)
  VALUES (v_income.user_id, v_income.id, v_appointment.id, v_client.id, v_number, CURRENT_DATE, v_date, v_service,
    COALESCE(v_client.name, CASE v_language WHEN 'en' THEN 'Client' WHEN 'ru' THEN 'Клиент' WHEN 'pl' THEN 'Klient' WHEN 'fr' THEN 'Client' WHEN 'de' THEN 'Kunde' ELSE 'Клієнт' END),
    v_client.email, v_client.phone, v_client.billing_address, v_client.billing_country, v_client.billing_tax_id, v_client.billing_company_name,
    v_profile.full_name, v_profile.business_name, v_profile.public_email, v_profile.phone, v_profile.business_id, v_profile.tax_id_type, v_profile.business_country, v_profile.business_address,
    'paid_now', CASE WHEN v_income.payment_method IN ('cash','card','bank_transfer') THEN v_income.payment_method ELSE COALESCE(v_income.payment_method_name, v_income.payment_method) END, v_income.date,
    v_net, v_rate, v_income.amount - v_net, v_income.amount, COALESCE(v_profile.vat_mode, 'none'), COALESCE(v_income.currency, v_profile.currency, 'EUR'), v_language)
  RETURNING id INTO v_id;
  PERFORM set_config('app.invoice_audit_action', '', true);
  UPDATE public.invoice_generation_issues SET resolved_at = now(), invoice_id = v_id WHERE income_id = v_income.id AND resolved_at IS NULL;
  RETURN v_id;
END $$;
REVOKE EXECUTE ON FUNCTION public._issue_payment_invoice(uuid, text) FROM public, anon, authenticated;

-- Payment-based recovery plan: relink exact legacy matches; payments whose meetings
-- (direct or allocated) are already documented by other unlinked historical invoices are
-- 'covered' (full) or 'partial' and are never auto-invoiced; everything else is 'generate'.
CREATE OR REPLACE FUNCTION public.invoice_recovery_plan(p_user_id uuid)
RETURNS TABLE (income_id uuid, action text, existing_invoice_id uuid, existing_invoice_number text, amount numeric, payment_date date, session_date date, appointment_status text, proposed_invoice_date date, reason text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH uncovered AS (
    SELECT i.*, a.status AS appt_status, a.scheduled_at
      FROM public.income i LEFT JOIN public.appointments a ON a.id = i.appointment_id AND a.user_id = i.user_id
     WHERE i.user_id = p_user_id AND i.status = 'confirmed' AND i.amount > 0
       AND COALESCE(i.source,'') <> 'prepayment_withdrawal' AND COALESCE(i.payment_source,'') <> 'prepaid_balance'
       AND NOT EXISTS (SELECT 1 FROM public.invoices v WHERE v.income_id = i.id)
  ), legacy AS (
    SELECT v.id, v.invoice_number, v.appointment_id, v.total_amount,
           row_number() OVER (PARTITION BY v.appointment_id, v.total_amount ORDER BY v.created_at, v.id) rn
      FROM public.invoices v WHERE v.user_id = p_user_id AND v.income_id IS NULL AND v.appointment_id IS NOT NULL
  ), ranked AS (
    SELECT u.*, row_number() OVER (PARTITION BY u.appointment_id, u.amount ORDER BY u.created_at, u.id) rn FROM uncovered u
  ), matched AS (
    SELECT r.*, l.id AS lid, l.invoice_number AS lnum
      FROM ranked r LEFT JOIN legacy l ON l.appointment_id = r.appointment_id AND l.total_amount = r.amount AND l.rn = r.rn
  ), cov AS (
    SELECT m.*, c.total AS other_total, c.nums AS other_nums
      FROM matched m
      LEFT JOIN LATERAL (
        SELECT sum(v.total_amount) total, string_agg(v.invoice_number, ', ' ORDER BY v.invoice_number) nums
          FROM public.invoices v
         WHERE m.lid IS NULL AND v.user_id = p_user_id AND v.income_id IS NULL
           AND NOT EXISTS (SELECT 1 FROM matched x WHERE x.lid = v.id)
           AND v.appointment_id IN (SELECT m.appointment_id UNION SELECT s.appointment_id FROM public.income_session_allocations s WHERE s.income_id = m.id)
      ) c ON true
  )
  SELECT c.id,
         CASE WHEN c.lid IS NOT NULL THEN 'relink'
              WHEN COALESCE(c.other_total,0) >= c.amount THEN 'covered'
              WHEN COALESCE(c.other_total,0) > 0 THEN 'partial'
              ELSE 'generate' END,
         c.lid, COALESCE(c.lnum, c.other_nums), c.amount, c.date, COALESCE(c.scheduled_at::date, c.session_date, c.date), c.appt_status,
         CASE WHEN c.lid IS NULL AND COALESCE(c.other_total,0) = 0 THEN CURRENT_DATE END,
         CASE WHEN c.lid IS NOT NULL THEN 'Existing invoice for the same meeting and amount; link it, no new invoice'
              WHEN COALESCE(c.other_total,0) >= c.amount THEN 'Already documented by historical invoice(s) ' || c.other_nums || '; no new invoice'
              WHEN COALESCE(c.other_total,0) > 0 THEN 'Partly documented (' || c.other_total || ') by ' || c.other_nums || '; remaining ' || (c.amount - c.other_total) || ' needs a decision'
              WHEN c.appt_status IN ('cancelled','no_show') THEN 'Retained payment for ' || c.appt_status || ' meeting; cancellation fee invoice'
              WHEN c.appointment_id IS NULL THEN 'Manual payment without meeting'
              ELSE 'No invoice found' END
    FROM cov c
   ORDER BY c.date, c.created_at;
$$;
REVOKE EXECUTE ON FUNCTION public.invoice_recovery_plan(uuid) FROM public, anon, authenticated;