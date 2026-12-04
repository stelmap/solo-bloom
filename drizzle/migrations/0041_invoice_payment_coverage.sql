CREATE TABLE public.invoice_payment_coverage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE RESTRICT,
  income_id uuid NOT NULL REFERENCES public.income(id) ON DELETE RESTRICT,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (invoice_id, income_id)
);
CREATE INDEX ON public.invoice_payment_coverage (income_id);
GRANT SELECT ON public.invoice_payment_coverage TO authenticated;
GRANT ALL ON public.invoice_payment_coverage TO service_role;
ALTER TABLE public.invoice_payment_coverage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read own coverage" ON public.invoice_payment_coverage FOR SELECT TO authenticated USING (user_id = auth.uid());
COMMENT ON TABLE public.invoice_payment_coverage IS 'Historical amount-bearing invoice↔payment coverage where one invoice covers several payments or one payment spans several invoices; invoices.income_id remains the primary 1:1 link.';