CREATE OR REPLACE FUNCTION public.generate_my_payment_invoice(p_income_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_income public.income%ROWTYPE; v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Access denied'; END IF;
  SELECT * INTO v_income FROM public.income WHERE id = p_income_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment not found'; END IF;
  IF v_income.status <> 'confirmed' OR v_income.amount <= 0 OR v_income.source = 'prepayment_withdrawal' OR v_income.payment_source = 'prepaid_balance' THEN
    RAISE EXCEPTION 'Only confirmed received payments can be invoiced'; END IF;
  IF EXISTS (SELECT 1 FROM public.invoices WHERE income_id = p_income_id) OR EXISTS (SELECT 1 FROM public.invoice_payment_coverage WHERE income_id = p_income_id) THEN
    RAISE EXCEPTION 'This payment already has an invoice'; END IF;
  v_id := public._issue_payment_invoice(p_income_id, 'created');
  RETURN v_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.generate_my_payment_invoice(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.generate_my_payment_invoice(uuid) TO authenticated;