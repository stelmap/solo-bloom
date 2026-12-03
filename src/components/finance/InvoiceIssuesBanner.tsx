import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { describeError } from "@/lib/errorMessages";
import { invoiceIssueCopy } from "@/lib/paymentInvoiceLink";

/** Shows confirmed payments whose automatic invoice failed, with a safe retry. */
export function InvoiceIssuesBanner() {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const copy = invoiceIssueCopy[lang];
  const qc = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const { data: count = 0 } = useQuery({
    queryKey: ["invoice-issues", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { count, error } = await supabase.from("invoice_generation_issues").select("id", { count: "exact", head: true }).is("resolved_at", null);
      if (error) throw error;
      return count ?? 0;
    },
  });
  if (!count) return null;
  const retry = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("retry_my_invoice_generation");
      if (error) throw error;
      toast({ title: copy.done(Number((data as any)?.generated ?? 0)) });
      await Promise.all(["invoice-issues", "invoices", "payment-audit"].map(key => qc.invalidateQueries({ queryKey: [key] })));
    } catch (error) {
      toast({ title: copy.title(count), description: describeError(error instanceof Error ? error.message : "Error"), variant: "destructive" });
    } finally { setBusy(false); }
  };
  return <div role="alert" className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
    <div className="flex gap-3"><AlertTriangle className="h-5 w-5 shrink-0 text-destructive" /><div><p className="font-medium">{copy.title(count)}</p><p className="text-sm text-muted-foreground">{copy.body}</p></div></div>
    <Button size="sm" variant="outline" disabled={busy} onClick={() => void retry()}>{copy.retry}</Button>
  </div>;
}
