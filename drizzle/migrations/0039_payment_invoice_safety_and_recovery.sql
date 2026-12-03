CREATE TABLE public.invoice_number_counters (
  user_id uuid NOT NULL,
  prefix text NOT NULL,
  last_seq integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, prefix)
);
GRANT ALL ON public.invoice_number_counters TO service_role;
ALTER TABLE public.invoice_number_counters ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.invoice_generation_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  income_id uuid NOT NULL UNIQUE REFERENCES public.income(id) ON DELETE CASCADE,
  error text NOT NULL,
  attempts integer NOT NULL DEFAULT 1,
  first_failed_at timestamptz NOT NULL DEFAULT now(),
  last_failed_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  invoice_id uuid
);
GRANT SELECT ON public.invoice_generation_issues TO authenticated;
GRANT ALL ON public.invoice_generation_issues TO service_role;
ALTER TABLE public.invoice_generation_issues ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own invoice issues" ON public.invoice_generation_issues FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.invoice_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  invoice_id uuid,
  income_id uuid,
  invoice_number text,
  action text NOT NULL CHECK (action IN ('created','deleted','recovered','relinked')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX invoice_audit_events_user_idx ON public.invoice_audit_events(user_id, created_at DESC);
GRANT SELECT ON public.invoice_audit_events TO authenticated;
GRANT ALL ON public.invoice_audit_events TO service_role;
ALTER TABLE public.invoice_audit_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own invoice audit" ON public.invoice_audit_events FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Atomic, never-reused numbering. Seeds from the highest existing suffix.
CREATE OR REPLACE FUNCTION public._next_invoice_number(p_user_id uuid, p_prefix text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_max int; v_seq int; v_number text;
BEGIN
  SELECT COALESCE(max(substring(invoice_number FROM length(p_prefix) + 1)::int), 0) INTO v_max
    FROM public.invoices
   WHERE user_id = p_user_id AND left(invoice_number, length(p_prefix)) = p_prefix
     AND substring(invoice_number FROM length(p_prefix) + 1) ~ '^[0-9]{1,9}$';
  LOOP
    INSERT INTO public.invoice_number_counters AS c (user_id, prefix, last_seq) VALUES (p_user_id, p_prefix, v_max + 1)
    ON CONFLICT (user_id, prefix) DO UPDATE SET last_seq = greatest(c.last_seq, v_max) + 1, updated_at = now()
    RETURNING last_seq INTO v_seq;
    v_number := p_prefix || lpad(v_seq::text, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.invoices WHERE user_id = p_user_id AND invoice_number = v_number);
    v_max := v_seq;
  END LOOP;
  RETURN v_number;
END $$;
REVOKE EXECUTE ON FUNCTION public._next_invoice_number(uuid, text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.generate_invoice_number(p_user_id uuid, p_session_date date)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR p_user_id <> auth.uid() THEN RAISE EXCEPTION 'Access denied'; END IF;
  RETURN public._next_invoice_number(p_user_id, to_char(p_session_date, 'YYYY/MM/DD') || '/');
END $$;

CREATE OR REPLACE FUNCTION public.generate_invoice_number(p_user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR p_user_id <> auth.uid() THEN RAISE EXCEPTION 'Access denied'; END IF;
  RETURN public._next_invoice_number(p_user_id, to_char(CURRENT_DATE, 'YYYY/MM') || '/');
END $$;

-- Single invoice issuing routine for a confirmed payment (idempotent).
CREATE OR REPLACE FUNCTION public._issue_payment_invoice(p_income_id uuid, p_action text DEFAULT 'created')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_income public.income%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_client public.clients%ROWTYPE;
  v_appointment public.appointments%ROWTYPE;
  v_service text; v_date date; v_number text; v_rate numeric; v_net numeric; v_language text; v_id uuid;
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
  v_date := COALESCE(v_appointment.scheduled_at::date, v_income.session_date, v_income.date);
  v_number := public._next_invoice_number(v_income.user_id, to_char(v_date, 'YYYY/MM/DD') || '/');
  v_rate := CASE WHEN COALESCE(v_profile.vat_mode, 'none') = 'none' THEN 0 ELSE COALESCE(v_profile.vat_rate, 0) END;
  v_net := round(v_income.amount / (1 + v_rate / 100), 2);
  PERFORM set_config('app.invoice_audit_action', p_action, true);
  INSERT INTO public.invoices (user_id, income_id, appointment_id, client_id, invoice_number, invoice_date, session_date, service_name, client_name, client_email, client_phone, client_billing_address, client_billing_country, client_billing_tax_id, client_billing_company, provider_name, provider_business_name, provider_email, provider_phone, provider_business_id, provider_business_id_type, provider_business_country, provider_address, payment_status, payment_method, payment_date, net_amount, vat_rate, vat_amount, total_amount, vat_mode, currency, language)
  VALUES (v_income.user_id, v_income.id, v_appointment.id, v_client.id, v_number, CURRENT_DATE, v_date,
    COALESCE(v_service, NULLIF(v_income.description,''), CASE v_language WHEN 'en' THEN 'Payment' WHEN 'ru' THEN 'Оплата' WHEN 'pl' THEN 'Płatność' WHEN 'fr' THEN 'Paiement' WHEN 'de' THEN 'Zahlung' ELSE 'Оплата' END),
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

-- Trigger: payment is always kept; failures are recorded for retry.
CREATE OR REPLACE FUNCTION public.create_confirmed_payment_invoice()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status <> 'confirmed' OR NEW.amount <= 0 OR NEW.source = 'prepayment_withdrawal' OR NEW.payment_source = 'prepaid_balance' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'confirmed' THEN RETURN NEW; END IF;
  BEGIN
    PERFORM public._issue_payment_invoice(NEW.id, 'created');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.invoice_generation_issues (user_id, income_id, error) VALUES (NEW.user_id, NEW.id, left(SQLERRM, 500))
    ON CONFLICT (income_id) DO UPDATE SET error = EXCLUDED.error, attempts = invoice_generation_issues.attempts + 1, last_failed_at = now(), resolved_at = NULL;
  END;
  RETURN NEW;
END $$;

-- Owner retry of recorded failures.
CREATE OR REPLACE FUNCTION public.retry_my_invoice_generation()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_ok int := 0; v_failed int := 0;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Access denied'; END IF;
  FOR r IN SELECT income_id FROM public.invoice_generation_issues WHERE user_id = auth.uid() AND resolved_at IS NULL LOOP
    BEGIN
      IF public._issue_payment_invoice(r.income_id, 'created') IS NOT NULL THEN v_ok := v_ok + 1;
      ELSE UPDATE public.invoice_generation_issues SET resolved_at = now() WHERE income_id = r.income_id; END IF;
    EXCEPTION WHEN OTHERS THEN
      v_failed := v_failed + 1;
      UPDATE public.invoice_generation_issues SET error = left(SQLERRM, 500), attempts = attempts + 1, last_failed_at = now() WHERE income_id = r.income_id;
    END;
  END LOOP;
  RETURN jsonb_build_object('generated', v_ok, 'failed', v_failed);
END $$;
REVOKE EXECUTE ON FUNCTION public.retry_my_invoice_generation() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.retry_my_invoice_generation() TO authenticated;

-- Audit trail of invoice creation and deletion.
CREATE OR REPLACE FUNCTION public.tg_invoice_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_action text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.invoice_audit_events (user_id, invoice_id, income_id, invoice_number, action, details)
    VALUES (OLD.user_id, OLD.id, OLD.income_id, OLD.invoice_number, 'deleted', jsonb_build_object('total_amount', OLD.total_amount, 'invoice_date', OLD.invoice_date, 'appointment_id', OLD.appointment_id, 'actor', auth.uid()));
    RETURN OLD;
  ELSIF TG_OP = 'INSERT' THEN
    v_action := COALESCE(NULLIF(current_setting('app.invoice_audit_action', true), ''), 'created');
    INSERT INTO public.invoice_audit_events (user_id, invoice_id, income_id, invoice_number, action, details)
    VALUES (NEW.user_id, NEW.id, NEW.income_id, NEW.invoice_number, v_action, jsonb_build_object('total_amount', NEW.total_amount, 'invoice_date', NEW.invoice_date, 'appointment_id', NEW.appointment_id, 'actor', auth.uid()));
    RETURN NEW;
  ELSE
    IF OLD.income_id IS NULL AND NEW.income_id IS NOT NULL THEN
      INSERT INTO public.invoice_audit_events (user_id, invoice_id, income_id, invoice_number, action, details)
      VALUES (NEW.user_id, NEW.id, NEW.income_id, NEW.invoice_number, 'relinked', jsonb_build_object('actor', auth.uid()));
    END IF;
    RETURN NEW;
  END IF;
END $$;
CREATE TRIGGER invoice_audit AFTER INSERT OR UPDATE OF income_id OR DELETE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.tg_invoice_audit();

-- Recovery dry-run: classifies every confirmed payment without an invoice linked by payment.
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
  )
  SELECT r.id,
         CASE WHEN l.id IS NOT NULL THEN 'relink'
              WHEN r.appt_status IN ('cancelled','no_show') THEN 'review'
              WHEN EXISTS (SELECT 1 FROM public.invoices v WHERE v.appointment_id = r.appointment_id AND v.user_id = p_user_id) THEN 'review'
              ELSE 'generate' END,
         l.id, l.invoice_number, r.amount, r.date, COALESCE(r.scheduled_at::date, r.session_date, r.date), r.appt_status,
         CASE WHEN l.id IS NULL THEN CURRENT_DATE END,
         CASE WHEN l.id IS NOT NULL THEN 'Existing invoice for the same meeting and amount; link it, no new invoice'
              WHEN r.appt_status IN ('cancelled','no_show') THEN 'Meeting is ' || r.appt_status || ' but payment is confirmed'
              WHEN EXISTS (SELECT 1 FROM public.invoices v WHERE v.appointment_id = r.appointment_id AND v.user_id = p_user_id) THEN 'Meeting already has an invoice with a different amount or payment'
              WHEN r.appointment_id IS NULL THEN 'Manual payment without meeting'
              ELSE 'No invoice found' END
    FROM ranked r
    LEFT JOIN legacy l ON l.appointment_id = r.appointment_id AND l.total_amount = r.amount AND l.rn = r.rn
   ORDER BY r.date, r.created_at;
$$;
REVOKE EXECUTE ON FUNCTION public.invoice_recovery_plan(uuid) FROM public, anon, authenticated;

-- Recovery execution (backend only, idempotent). Relinks first, then generates.
CREATE OR REPLACE FUNCTION public.execute_invoice_recovery(p_user_id uuid, p_include_review boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_relinked int := 0; v_generated int := 0; v_skipped int := 0;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND current_user NOT IN ('postgres','supabase_admin') THEN RAISE EXCEPTION 'Access denied'; END IF;
  FOR r IN SELECT * FROM public.invoice_recovery_plan(p_user_id) LOOP
    IF r.action = 'relink' THEN
      UPDATE public.invoices SET income_id = r.income_id WHERE id = r.existing_invoice_id AND income_id IS NULL AND user_id = p_user_id;
      v_relinked := v_relinked + 1;
    ELSIF r.action = 'generate' OR (r.action = 'review' AND p_include_review) THEN
      PERFORM public._issue_payment_invoice(r.income_id, 'recovered');
      v_generated := v_generated + 1;
    ELSE v_skipped := v_skipped + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('relinked', v_relinked, 'generated', v_generated, 'skipped', v_skipped);
END $$;
REVOKE EXECUTE ON FUNCTION public.execute_invoice_recovery(uuid, boolean) FROM public, anon, authenticated;