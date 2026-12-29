import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-time-picker";
import { Loader2 } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { useCurrency } from "@/hooks/useCurrency";
import { sessionReceiptText } from "@/i18n/sessionReceiptText";
import { PaymentMethodPicker } from "@/components/payments/PaymentMethodPicker";
import { useActivePaymentMethods, storedMethodLabel } from "@/hooks/usePaymentMethods";
import { useReceiptEditContext, useSaveReceiptEdit } from "@/hooks/useSessionReceiptEdit";
import { planReceiptEdit, receiptLock } from "@/lib/sessionReceiptEdit";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  incomeId: string | null;
  appointmentId: string;
  /** Shown read-only: client and when the meeting is. */
  contextLabel?: string;
  onSaved?: () => void;
}

/** Edits one existing receipt of a meeting that is not closed. Never creates a payment or touches the meeting. */
export function SessionReceiptEditDialog({ open, onOpenChange, incomeId, appointmentId, contextLabel, onSaved }: Props) {
  const { t, lang } = useLanguage();
  const T = sessionReceiptText(lang);
  const { symbol: cs } = useCurrency();
  const money = (n: number) => `${cs}${Number(n || 0).toFixed(2)}`;
  const { data: ctx, isLoading, isError } = useReceiptEditContext(incomeId ?? undefined, appointmentId, open);
  const { data: methods } = useActivePaymentMethods();
  const save = useSaveReceiptEdit();
  const busy = useRef(false); // isPending alone lets a fast second click through

  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [method, setMethod] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prefill from the recorded payment itself, never from the meeting's price.
  useEffect(() => {
    if (!open || !ctx) return;
    setAmount(String(ctx.receipt.amount));
    setDate(ctx.receipt.date);
    setMethod(ctx.receipt.payment_method ?? null);
    setReason(""); setConfirmed(false); setError(null);
  }, [open, ctx?.receipt.id, ctx?.receipt.updated_at]);

  const lock = ctx ? receiptLock(ctx) : null;
  const next = { amount: Number(amount), date, payment_method: method };
  const plan = useMemo(() => (ctx && !lock ? planReceiptEdit(ctx, next) : null), [ctx, lock, amount, date, method]);
  const blocker = lock ?? (plan && !plan.ok ? (plan as any).blocker : null);
  const ok = plan && plan.ok ? plan : null;
  const methodEditable = !!method && methods.some((m) => m.code === method);
  const canSave = !!ok && ok.changed && (!ok.needsConfirmation || confirmed) && !save.isPending;

  const errorText = (code: string) =>
    code.startsWith("RECEIPT_BLOCKED:") ? T.blocked[code.split(":")[1] as keyof typeof T.blocked] ?? T.errGeneric
      : code === "RECEIPT_CHANGED" ? T.errChanged
      : code === "RECEIPT_CONFIRM_REQUIRED" ? T.errConfirm
      : code === "RECALC_FAILED" ? T.errRecalc
      : /SUBSCRIPTION_REQUIRED/.test(code) ? T.errAccess
      : T.errGeneric;

  const submit = async () => {
    if (!ctx || !ok || !canSave || busy.current) return;
    busy.current = true;
    setError(null);
    try {
      await save.mutateAsync({
        incomeId: ctx.receipt.id, appointmentId, ...next,
        expectedUpdatedAt: ctx.receipt.updated_at ?? null, confirmed, reason,
      });
      onSaved?.();
      onOpenChange(false); // closes only after a successful save
    } catch (e: any) {
      setError(errorText(String(e?.message ?? "")));
    } finally {
      busy.current = false;
    }
  };

  const hardBlock = lock ? T.blocked[lock].replace("{n}", ctx?.invoice?.invoice_number ?? "") : null;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!save.isPending) onOpenChange(o); }}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md" data-testid="receipt-edit-dialog">
        <DialogHeader>
          <DialogTitle>{T.title}</DialogTitle>
          <DialogDescription>{T.intro}</DialogDescription>
        </DialogHeader>

        {isLoading || (!ctx && !isError) ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : isError || !ctx ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{T.errGeneric}</p>
        ) : (
          <div className="space-y-4">
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
              {contextLabel && <p className="font-medium text-foreground">{contextLabel}</p>}
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{T.meetingPrice}</span>
                <span data-testid="receipt-edit-price" className="font-medium tabular-nums">{money(ctx.session.price)}</span>
              </div>
              <p className="text-xs text-muted-foreground">{T.priceNote}</p>
            </div>

            {hardBlock ? (
              <div role="alert" data-testid="receipt-edit-blocked" className="space-y-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
                <p>{hardBlock}</p>
                <div className="space-y-1 text-muted-foreground">
                  <p>{T.amount}: <span className="font-medium text-foreground tabular-nums">{money(ctx.receipt.amount)}</span></p>
                  <p>{T.date}: <span className="font-medium text-foreground">{ctx.receipt.date}</span></p>
                  <p>{T.method}: <span className="font-medium text-foreground">{storedMethodLabel(ctx.receipt as any, t as any)}</span></p>
                </div>
                {lock === "invoice" ? (
                  <Button asChild size="sm" variant="outline"><Link to="/finances/registers/invoices">{T.openInvoices}</Link></Button>
                ) : lock !== "closed" && lock !== "group" ? (
                  <Button asChild size="sm" variant="outline"><Link to={`/payments?range=all&incomeId=${ctx.receipt.id}`}>{T.openInPayments}</Link></Button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="receipt-edit-amount">{`${T.amount} (${cs})`} *</Label>
                  <Input id="receipt-edit-amount" type="number" inputMode="decimal" step="0.01" min="0" value={amount}
                    onChange={(e) => { setAmount(e.target.value); setConfirmed(false); setError(null); }} />
                </div>
                <DatePicker date={date} onDateChange={(d) => { setDate(d); setError(null); }} label={`${T.date} *`} />
                {methodEditable ? (
                  <PaymentMethodPicker value={method!} onChange={setMethod} />
                ) : (
                  <div className="space-y-1">
                    <Label>{T.method}</Label>
                    <p className="text-sm text-muted-foreground">{T.methodInactive.replace("{method}", storedMethodLabel(ctx.receipt as any, t as any))}</p>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="receipt-edit-reason">{T.reason}</Label>
                  <Textarea id="receipt-edit-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)}
                    placeholder={T.reasonPlaceholder} className="min-h-[60px]" />
                </div>

                {blocker && (
                  <div role="alert" data-testid="receipt-edit-blocked" className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
                    <p>{T.blocked[blocker as keyof typeof T.blocked]}</p>
                    {blocker === "shared_shortfall" && (
                      <Button asChild size="sm" variant="outline"><Link to={`/payments?range=all&incomeId=${ctx.receipt.id}`}>{T.openInPayments}</Link></Button>
                    )}
                  </div>
                )}

                {ok && ok.fields.amount && (
                  <div data-testid="receipt-edit-impact" className="space-y-1 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                    <p className="font-medium text-foreground">{T.impact}</p>
                    <p>{T.toMeeting.replace("{before}", money(ok.session.before)).replace("{after}", money(ok.session.after))}</p>
                    <p>{T.remains.replace("{amount}", money(ok.session.dueAfter))}</p>
                    {(ok.prepayment.before > 0.001 || ok.prepayment.after > 0.001) && (
                      <p>{T.prepayment.replace("{before}", money(ok.prepayment.before)).replace("{after}", money(ok.prepayment.after))}</p>
                    )}
                  </div>
                )}
                {ok && ok.changed && ok.others.count > 0 && (
                  <p data-testid="receipt-edit-others" className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
                    {T.others.replace("{n}", String(ok.others.count)).replace("{amount}", money(ok.others.total))}
                  </p>
                )}
                {ok?.invoiceKept && (
                  <div data-testid="receipt-edit-invoice" className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
                    <p>{T.invoiceKept.replace("{n}", ok.invoiceKept.invoice_number).replace("{amount}", money(Number(ok.invoiceKept.total_amount || 0)))}</p>
                    <Button asChild size="sm" variant="outline"><Link to="/finances/registers/invoices">{T.openInvoices}</Link></Button>
                  </div>
                )}
                {ok?.needsConfirmation && (
                  <label className="flex items-start gap-2 text-sm">
                    <Checkbox data-testid="receipt-edit-confirm" checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} className="mt-0.5" />
                    <span>{T.confirm}</span>
                  </label>
                )}
              </>
            )}

            {error && (
              <p role="alert" data-testid="receipt-edit-error" className="rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">{error}</p>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>{T.cancel}</Button>
              {!hardBlock && (
                <Button data-testid="receipt-edit-save" onClick={submit} disabled={!canSave}>
                  {save.isPending ? T.saving : T.save}
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
