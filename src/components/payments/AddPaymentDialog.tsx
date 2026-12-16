import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-time-picker";
import { ClientCombobox } from "@/components/income/ClientCombobox";
import { PaymentMethodPicker } from "@/components/payments/PaymentMethodPicker";
import { useLanguage } from "@/i18n/LanguageContext";
import { useCurrency } from "@/hooks/useCurrency";
import { useDefaultPaymentMethodCode } from "@/hooks/usePaymentMethods";
import { useSaveIncomeConfirmation } from "@/hooks/useData";
import { INCOME_FLOW_COPY, normIncomeLang } from "@/lib/incomeFlowCopy";
import { meetingCardCopy, sessionReceiptSplit } from "@/lib/meetingCard";
import { describeError } from "@/lib/errorMessages";

export interface AddPaymentValues { client_id: string; amount: number; date: string }

/** Meeting the payment is registered for: client and meeting are fixed, the money goes to this meeting first. */
export interface AddPaymentSession {
  appointmentId: string; clientId: string; clientName?: string;
  /** Read-only description of the meeting (date, time, service). */
  label: string;
  /** What this meeting still owes. */
  outstanding: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Payments page: the client is chosen here and `onContinue` opens the next step. */
  clients?: any[];
  initial?: Partial<AddPaymentValues>;
  onContinue?: (values: AddPaymentValues) => void;
  /** Meeting card: saves at once through the shared payment write path, no linking step. */
  session?: AddPaymentSession;
  onSaved?: () => void;
}

const today = () => new Date().toISOString().split("T")[0];

/** The one "Add payment" window: used by Payments and, with a fixed meeting, by the meeting card. */
export function AddPaymentDialog({ open, onOpenChange, clients = [], initial, onContinue, session, onSaved }: Props) {
  const { t, lang } = useLanguage();
  const IL = INCOME_FLOW_COPY[normIncomeLang(lang)];
  const MC = meetingCardCopy(lang);
  const { symbol: cs } = useCurrency();
  const qc = useQueryClient();
  const save = useSaveIncomeConfirmation();
  const defaultMethod = useDefaultPaymentMethodCode();
  const [clientId, setClientId] = useState("");
  const [amount, setAmount] = useState<number>(0);
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState("cash");
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!open) return;
    setClientId(session?.clientId ?? initial?.client_id ?? "");
    setAmount(session ? Number(session.outstanding.toFixed(2)) : Number(initial?.amount || 0));
    setDate(initial?.date || today());
    setMethod(defaultMethod);
    setError(null);
  }, [open, session?.appointmentId]);

  const split = session ? sessionReceiptSplit(amount, session.outstanding) : null;
  const valid = !!clientId && amount > 0 && !!date;

  const submit = async () => {
    if (!valid || busy.current) return;
    if (!session) { onContinue?.({ client_id: clientId, amount, date }); return; }
    busy.current = true;
    setError(null);
    try {
      await save.mutateAsync({
        client_id: session.clientId, amount, date, payment_method: method, status: "confirmed",
        allocations: split!.toSession > 0 ? [{ appointment_id: session.appointmentId, allocated_amount: split!.toSession }] : [],
      });
      ["client-debt", "client-credit-balance", "group-session-payments"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      onSaved?.();
      onOpenChange(false);
    } catch (e: any) {
      // Stay open so nothing looks saved when it was not.
      setError(describeError(e?.message) || MC.saveFailed);
    } finally {
      busy.current = false;
    }
  };

  const money = (n: number) => `${cs}${n.toFixed(2)}`;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!save.isPending) onOpenChange(o); }}>
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md" data-testid="add-payment-dialog">
        <DialogHeader><DialogTitle>{t("income.addIncome")}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t("income.paidBy")} *</Label>
            {session ? (
              <div data-testid="add-payment-context" className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                <p className="font-medium text-foreground">{session.clientName || "—"}</p>
                <p className="text-xs text-muted-foreground">{session.label}</p>
              </div>
            ) : (
              <ClientCombobox clients={clients} value={clientId} onChange={setClientId}
                placeholder={IL.selectOrSearch} searchPlaceholder={IL.searchClients} emptyLabel={IL.noClients} />
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-payment-amount">{t("common.amount").includes(cs) ? t("common.amount") : `${t("common.amount")} (${cs})`} *</Label>
            <Input id="add-payment-amount" type="number" step="0.01" min="0" value={amount || ""}
              onChange={(e) => setAmount(parseFloat(e.target.value) || 0)} />
            {split && amount > 0 && (split.remaining > 0 || split.excess > 0) && (
              <p data-testid="add-payment-split" className="text-xs text-muted-foreground">
                {split.remaining > 0 ? MC.remainsDue.replace("{amount}", money(split.remaining)) : MC.excessToPrepayment.replace("{amount}", money(split.excess))}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label>{t("common.date")} *</Label>
            <DatePicker date={date} onDateChange={setDate} />
          </div>
          {session && <PaymentMethodPicker value={method} onChange={setMethod} />}
          {error && (
            <p role="alert" data-testid="add-payment-error" className="rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">
              {MC.saveFailed} {error !== MC.saveFailed ? `(${error})` : ""}
            </p>
          )}
          <Button data-testid="add-payment-submit" onClick={submit} className="w-full" disabled={!valid || save.isPending}>
            {session ? (save.isPending ? IL.saving : IL.saveIncome) : IL.continue}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
