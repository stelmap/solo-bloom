import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { useDateLocale } from "@/lib/dateLocale";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-time-picker";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useLanguage } from "@/i18n/LanguageContext";
import { useCurrency } from "@/hooks/useCurrency";
import { useToast } from "@/hooks/use-toast";
import { useClientAppointments, useSaveIncomeConfirmation } from "@/hooks/useData";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { formatScheduledTime } from "@/lib/timeFormat";
import { AlertTriangle } from "lucide-react";
import { matchesFilter, type FilterKey as BucketFilterKey } from "@/lib/incomeAppointmentFilters";
import { INCOME_FLOW_COPY, normIncomeLang } from "@/lib/incomeFlowCopy";
import { Search } from "lucide-react";
import { describeError } from "@/lib/errorMessages";
import { PaymentMethodPicker } from "@/components/payments/PaymentMethodPicker";
import { meetingCardCopy } from "@/lib/meetingCard";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  clientId: string;
  clientName?: string;
  use12h?: boolean;
  existingIncome?: any | null;
  prefill?: { amount?: number; date?: string; payment_method?: string; comment?: string } | null;
  /** Step 1 of the add-income wizard — shown as a "Back"/"Edit" action. */
  onBack?: () => void;
  /** Meeting the dialog was opened from: ticked once if it still owes money. */
  preselectAppointmentId?: string;
}

type FilterKey = BucketFilterKey;
type SortKey = "oldest" | "newest" | "lowest" | "highest";

export function IncomeConfirmationDialog({ open, onOpenChange, clientId, clientName, use12h = false, existingIncome, prefill, onBack, preselectAppointmentId }: Props) {
  const { t, lang } = useLanguage();
  const IL = INCOME_FLOW_COPY[normIncomeLang(lang)];
  const dateLocale = useDateLocale();
  const { symbol: cs } = useCurrency();
  const { toast } = useToast();
  const save = useSaveIncomeConfirmation();
  const { data: appointments = [] } = useClientAppointments(clientId);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("oldest");

  const today = new Date().toISOString().split("T")[0];
  const isEdit = !!existingIncome?.id;

  const [amount, setAmount] = useState<string>("");
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState("cash");
  const [status, setStatus] = useState<"confirmed" | "draft" | "cancelled">("confirmed");
  const [comment, setComment] = useState("");
  const [filter, setFilter] = useState<FilterKey>("unpaid");
  const [allocs, setAllocs] = useState<Record<string, string>>({});
  const [confirmUnlinked, setConfirmUnlinked] = useState(false);

  const [existingAllocByApt, setExistingAllocByApt] = useState<Record<string, number>>({});
  // Appointments whose current fully-paid status comes from THIS income being edited.
  // For those we must not treat payment_status=paid_* as "already covered", otherwise
  // the remaining cap collapses to 0 and the user can't change the allocation.
  const [thisIncomeApts, setThisIncomeApts] = useState<Set<string>>(new Set());
  const [allocsLoaded, setAllocsLoaded] = useState(false);
  useEffect(() => {
    if (!open || !clientId) return;
    setAllocsLoaded(false);
    (async () => {
      const aptIds = (appointments as any[]).map((a) => a.id);
      if (aptIds.length === 0) { setExistingAllocByApt({}); setThisIncomeApts(new Set()); return; }
      const { data } = await (supabase as any)
        .from("income_session_allocations")
        .select("appointment_id, allocated_amount, income_id")
        .in("appointment_id", aptIds);
      const map: Record<string, number> = {};
      const own = new Set<string>();
      for (const row of (data ?? []) as any[]) {
        if (existingIncome?.id && row.income_id === existingIncome.id) {
          own.add(row.appointment_id);
          continue;
        }
        map[row.appointment_id] = (map[row.appointment_id] || 0) + Number(row.allocated_amount || 0);
      }
      setExistingAllocByApt(map);
      setThisIncomeApts(own);
      setAllocsLoaded(true);
    })();
  }, [open, clientId, appointments.length, existingIncome?.id]);

  useEffect(() => {
    if (!open) return;
    if (isEdit && existingIncome) {
      setAmount(String(existingIncome.amount ?? ""));
      setDate(existingIncome.date ?? today);
      setMethod(existingIncome.payment_method ?? "cash");
      setStatus((existingIncome.status as any) ?? "confirmed");
      setComment(existingIncome.comment ?? "");
      (async () => {
        const { data } = await (supabase as any)
          .from("income_session_allocations")
          .select("appointment_id, allocated_amount")
          .eq("income_id", existingIncome.id);
        const map: Record<string, string> = {};
        for (const r of (data ?? []) as any[]) {
          map[r.appointment_id] = String(r.allocated_amount);
        }
        setAllocs(map);
      })();
    } else {
      setAmount(prefill?.amount != null ? String(prefill.amount) : "");
      setDate(prefill?.date ?? today);
      setMethod(prefill?.payment_method ?? "cash");
      setStatus("confirmed");
      setComment(prefill?.comment ?? "");
      setAllocs({});
    }
    setConfirmUnlinked(false);
    setFilter("unpaid");
  }, [open, existingIncome?.id]);


  const enrichedAppointments = useMemo(() => {
    const PAID = new Set(["paid_now", "paid_in_advance", "paid_from_prepayment"]);
    return (appointments as any[]).map((a) => {
      const price = Number(a.price || 0);
      const allocated = existingAllocByApt[a.id] || 0;
      // Exclude the CURRENT income's own allocation so editing frees capacity.
      // Only fall back to "fully paid via other means" when no other allocation exists
      // AND this session isn't paid through the income we're editing.
      const otherPaid = allocated > 0
        ? allocated
        : (!thisIncomeApts.has(a.id) && PAID.has(a.payment_status) ? price : 0);
      const remaining = Math.max(price - otherPaid, 0);
      return { ...a, _price: price, _otherPaid: otherPaid, _remaining: remaining };
    });
  }, [appointments, existingAllocByApt, thisIncomeApts]);

  const filteredAppointments = useMemo(() => {
    const now = new Date();
    return enrichedAppointments
      .filter((a: any) =>
        matchesFilter(
          {
            status: a.status,
            payment_status: a.payment_status,
            scheduled_at: a.scheduled_at,
            price: a._price,
            remaining: a._remaining,
            otherPaid: a._otherPaid,
          },
          filter,
          now,
        ),
      )
      .sort(
        (a: any, b: any) =>
          new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime(),
      );
  }, [enrichedAppointments, filter]);

  /**
   * Simplified flow: only sessions that still owe money (unpaid or partially
   * paid), searchable and sortable. Fully paid and non-billable cancellations
   * never show up.
   */
  const outstandingAppointments = useMemo(() => {
    const now = new Date();
    const q = query.trim().toLowerCase();
    const list = enrichedAppointments.filter((a: any) => {
      const input = {
        status: a.status,
        payment_status: a.payment_status,
        scheduled_at: a.scheduled_at,
        price: a._price,
        remaining: a._remaining,
        otherPaid: a._otherPaid,
      };
      if (!(matchesFilter(input, "unpaid", now) || matchesFilter(input, "partial", now))) return false;
      if (a._remaining <= 0 && !allocs[a.id]) return false;
      if (!q) return true;
      const haystack = [
        a.services?.name || "",
        format(new Date(a.scheduled_at), "PPP p", { locale: dateLocale }),
        format(new Date(a.scheduled_at), "yyyy-MM-dd"),
        String(a._price),
        String(a._remaining),
      ].join(" ").toLowerCase();
      return haystack.includes(q);
    });
    const byDate = (a: any, b: any) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime();
    switch (sort) {
      case "newest": return [...list].sort((a, b) => byDate(b, a));
      case "lowest": return [...list].sort((a, b) => a._remaining - b._remaining || byDate(a, b));
      case "highest": return [...list].sort((a, b) => b._remaining - a._remaining || byDate(a, b));
      default: return [...list].sort(byDate);
    }
  }, [enrichedAppointments, query, sort, dateLocale, allocs]);

  // Opened from a meeting: link the payment to that meeting once, if it is in the outstanding list.
  const [preselected, setPreselected] = useState<string | null>(null);
  useEffect(() => { if (!open) setPreselected(null); }, [open]);
  useEffect(() => {
    if (!open || isEdit || !allocsLoaded || !preselectAppointmentId || preselected === preselectAppointmentId) return;
    const target = outstandingAppointments.find((a: any) => a.id === preselectAppointmentId);
    if (!target || target._remaining <= 0) return;
    setPreselected(preselectAppointmentId);
    setAllocs((prev) => (Object.keys(prev).length > 0 ? prev
      : { [target.id]: String(Math.min(target._remaining, Number(prefill?.amount) || target._remaining)) }));
  }, [open, isEdit, allocsLoaded, preselectAppointmentId, preselected, outstandingAppointments, prefill?.amount]);

  const allocSum = useMemo(() => Object.values(allocs).reduce((s, v) => s + (Number(v) || 0), 0), [allocs]);
  const numAmount = Number(amount) || 0;
  const remainder = Math.max(numAmount - allocSum, 0);
  const linkedCount = Object.values(allocs).filter((v) => Number(v) > 0).length;
  const isUnlinked = linkedCount === 0;
  const allocOver = allocSum > numAmount + 0.001;

  // Opened from a meeting that still owes money: the payment goes to that meeting, so only
  // amount, date and method are asked. The full list stays one click away and nothing else changes:
  // the same allocations are saved and anything above the amount due becomes a prepayment.
  const MC = meetingCardCopy(lang);
  const [manualAlloc, setManualAlloc] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => { if (!open) { setManualAlloc(false); setSaveFailed(false); } }, [open]);
  const boundTarget = !isEdit && !onBack && preselected
    ? (enrichedAppointments.find((a: any) => a.id === preselected) ?? null) : null;
  const compact = !!boundTarget && !manualAlloc;
  const boundShare = boundTarget ? Number(Math.min(numAmount, Number(boundTarget._remaining)).toFixed(2)) : 0;
  useEffect(() => {
    if (!compact || !boundTarget) return;
    setAllocs(boundShare > 0 ? { [boundTarget.id]: String(boundShare) } : {});
  }, [compact, boundTarget?.id, boundShare]);

  const toggleApt = (apt: any, checked: boolean) => {
    setAllocs((prev) => {
      const next = { ...prev };
      if (checked) {
        const leftover = Math.max(numAmount - Object.values(next).reduce((s, v) => s + (Number(v) || 0), 0), 0);
        const allocate = Math.min(apt._remaining, leftover);
        next[apt.id] = String(allocate > 0 ? allocate : apt._remaining);
      } else {
        delete next[apt.id];
      }
      return next;
    });
  };

  const updateAlloc = (aptId: string, value: string) => {
    const apt = enrichedAppointments.find((a: any) => a.id === aptId);
    const cap = apt ? Number(apt._remaining) : Infinity;
    const n = Number(value);
    const capped = Number.isFinite(n) && n > cap ? String(cap) : value;
    setAllocs((prev) => ({ ...prev, [aptId]: capped }));
  };

  const autoAllocate = () => {
    let leftover = numAmount;
    const next: Record<string, string> = {};
    const source = isEdit
      ? filteredAppointments
      : [...outstandingAppointments].sort(
          (a: any, b: any) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime(),
        );
    for (const a of source) {
      if (leftover <= 0) break;
      if (a._remaining <= 0) continue;
      const take = Math.min(a._remaining, leftover);
      next[a.id] = String(Number(take.toFixed(2)));
      leftover -= take;
    }
    setAllocs(next);
  };


  const handleSave = async () => {
    if (!numAmount) {
      toast({ title: t("incomeConfirm.amountRequired"), variant: "destructive" });
      return;
    }
    if (allocOver) {
      toast({ title: t("incomeConfirm.allocExceeds"), variant: "destructive" });
      return;
    }
    // AC3: per-session cap — cannot allocate more than remaining debt
    for (const [aptId, v] of Object.entries(allocs)) {
      const apt = enrichedAppointments.find((a: any) => a.id === aptId);
      if (apt && Number(v) > Number(apt._remaining) + 0.001) {
        toast({
          title: t("incomeConfirm.allocExceeds"),
          description: `${cs}${Number(apt._remaining).toFixed(2)} max`,
          variant: "destructive",
        });
        return;
      }
    }
    // In the simplified add flow an unlinked payment is a valid prepayment,
    // so only the edit dialog keeps the extra confirmation step.
    if (isEdit && isUnlinked && !confirmUnlinked) {
      toast({ title: t("incomeConfirm.unlinkedWarning"), variant: "destructive" });
      setConfirmUnlinked(true);
      return;
    }
    try {
      setSaveFailed(false);
      await save.mutateAsync({
        income_id: existingIncome?.id,
        client_id: clientId,
        amount: numAmount,
        date,
        payment_method: method,
        status,
        comment: comment.trim() || undefined,
        allocations: Object.entries(allocs)
          .map(([appointment_id, v]) => ({ appointment_id, allocated_amount: Number(v) || 0 }))
          .filter((a) => a.allocated_amount > 0),
      });
      toast({ title: t("incomeConfirm.saved") });
      onOpenChange(false);
    } catch (e: any) {
      // Stay open so nothing looks saved when it was not.
      setSaveFailed(true);
      toast({ title: t("common.error"), description: describeError(e?.message), variant: "destructive" });
    }
  };

  if (!isEdit) {
    const allocatedTotal = allocSum;
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl w-[calc(100vw-2rem)] max-h-[85vh] p-0 gap-0 flex flex-col overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b border-border shrink-0">
            <DialogTitle>{compact ? MC.registerPayment : IL.linkTitle}</DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {/* Compact, non-editable payment summary */}
            <div className="rounded-lg border border-border bg-muted/30 px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
              <span className="font-semibold text-foreground">{clientName}</span>
              {compact && boundTarget ? (
                <span className="text-sm text-muted-foreground">
                  {format(new Date(boundTarget.scheduled_at), "MMM d, yyyy", { locale: dateLocale })} · {formatScheduledTime(boundTarget.scheduled_at, use12h)}
                  {boundTarget.services?.name ? ` · ${boundTarget.services.name}` : ""}
                </span>
              ) : (<>
              <span className="text-sm">
                <span className="font-semibold text-foreground">{cs}{numAmount.toFixed(2)}</span>{" "}
                <span className="text-muted-foreground">{IL.amountLabel}</span>
              </span>
              <span className="text-sm">
                <span className="font-medium text-foreground">{date}</span>{" "}
                <span className="text-muted-foreground">{IL.paymentDate}</span>
              </span>
              </>)}
              {onBack && (
                <Button variant="link" size="sm" className="ml-auto h-auto p-0" onClick={onBack}>
                  {IL.edit}
                </Button>
              )}
            </div>

            {!onBack && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>{IL.amountLabel} *</Label>
                  <Input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>{IL.paymentDate} *</Label>
                  <DatePicker date={date} onDateChange={setDate} />
                </div>
                <div className="sm:col-span-2">
                  <PaymentMethodPicker value={method} onChange={setMethod} />
                </div>
              </div>
            )}

            {compact && boundTarget && (
              <div data-testid="bound-allocation" className="space-y-1 rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-foreground">{MC.appliesToThis}</span>
                  <span data-testid="bound-share" className="font-semibold tabular-nums text-foreground">{cs}{boundShare.toFixed(2)}</span>
                </div>
                {Number(boundTarget._remaining) - boundShare > 0.001 && (
                  <p data-testid="bound-remains" className="text-xs text-muted-foreground">
                    {MC.remainsDue.replace("{amount}", `${cs}${(Number(boundTarget._remaining) - boundShare).toFixed(2)}`)}
                  </p>
                )}
                {remainder > 0.001 && (
                  <p data-testid="bound-excess" className="text-xs text-muted-foreground">
                    {MC.excessToPrepayment.replace("{amount}", `${cs}${remainder.toFixed(2)}`)}
                  </p>
                )}
                <Button type="button" variant="link" size="sm" data-testid="allocate-other" className="h-auto p-0 text-xs" onClick={() => setManualAlloc(true)}>
                  {MC.allocateOther}
                </Button>
              </div>
            )}
            {saveFailed && (
              <p role="alert" data-testid="payment-save-error" className="rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">{MC.saveFailed}</p>
            )}

            {!compact && (<>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={IL.searchSessions}
                  className="pl-9 h-9"
                />
              </div>
              <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
                <SelectTrigger className="h-9 w-[190px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="oldest">{`${IL.sort}: ${IL.sortOldest}`}</SelectItem>
                  <SelectItem value="newest">{`${IL.sort}: ${IL.sortNewest}`}</SelectItem>
                  <SelectItem value="lowest">{`${IL.sort}: ${IL.sortLowest}`}</SelectItem>
                  <SelectItem value="highest">{`${IL.sort}: ${IL.sortHighest}`}</SelectItem>
                </SelectContent>
              </Select>
              <Button type="button" variant="outline" size="sm" className="h-9" onClick={autoAllocate} disabled={!numAmount}>
                {IL.autoAllocate}
              </Button>
            </div>

            <div className="rounded-lg border border-border overflow-hidden">
              <div className="grid grid-cols-[36px_1.4fr_1.4fr_repeat(3,minmax(64px,0.8fr))_112px] gap-2 px-3 py-2 bg-muted/40 text-xs font-medium text-muted-foreground">
                <span />
                <span>{IL.colDateTime}</span>
                <span>{IL.colService}</span>
                <span className="text-right">{IL.colPrice}</span>
                <span className="text-right">{IL.colPaid}</span>
                <span className="text-right">{IL.colRemaining}</span>
                <span className="text-right pr-1">{IL.colAllocate}</span>
              </div>
              <div className="max-h-[280px] overflow-y-auto divide-y divide-border">
                {outstandingAppointments.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">{IL.noSessions}</p>
                ) : outstandingAppointments.map((a: any) => {
                  const checked = allocs[a.id] !== undefined;
                  return (
                    <div
                      key={a.id}
                      className={cn(
                        "grid grid-cols-[36px_1.4fr_1.4fr_repeat(3,minmax(64px,0.8fr))_112px] gap-2 items-center px-3 py-2 text-sm",
                        checked && "bg-primary/5",
                      )}
                    >
                      <Checkbox checked={checked} onCheckedChange={(v) => toggleApt(a, !!v)} />
                      <span className="truncate">
                        {format(new Date(a.scheduled_at), "MMM d, yyyy", { locale: dateLocale })}{" "}
                        <span className="text-muted-foreground">{formatScheduledTime(a.scheduled_at, use12h)}</span>
                      </span>
                      <span className="truncate text-muted-foreground">{a.services?.name || "—"}</span>
                      <span className="text-right tabular-nums">{cs}{a._price.toFixed(2)}</span>
                      <span className="text-right tabular-nums text-muted-foreground">{cs}{a._otherPaid.toFixed(2)}</span>
                      <span className="text-right tabular-nums font-medium">{cs}{a._remaining.toFixed(2)}</span>
                      <Input
                        type="number" step="0.01" min="0"
                        disabled={!checked}
                        className="h-8 text-sm text-right"
                        value={allocs[a.id] ?? ""}
                        onChange={(e) => updateAlloc(a.id, e.target.value)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg bg-muted/40 grid grid-cols-3 divide-x divide-border text-center py-3">
              <div>
                <p className="text-xs text-muted-foreground">{IL.received}</p>
                <p className="text-lg font-semibold text-foreground">{cs}{numAmount.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{IL.allocated}</p>
                <p className={cn("text-lg font-semibold", allocOver ? "text-destructive" : "text-primary")}>{cs}{allocatedTotal.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{IL.unallocated}</p>
                <p className="text-lg font-semibold text-foreground">{cs}{remainder.toFixed(2)}</p>
              </div>
            </div>
            {allocOver && <p className="text-xs text-destructive">{IL.overAllocated}</p>}
            {remainder > 0 && (
              <p className="text-xs text-muted-foreground">
                {cs}{remainder.toFixed(2)} {IL.prepayment}
              </p>
            )}
            </>)}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-6 py-4 border-t border-border bg-background shrink-0">
            <Button variant="outline" onClick={() => (onBack ? onBack() : onOpenChange(false))} disabled={save.isPending}>
              {IL.back}
            </Button>
            <Button onClick={handleSave} disabled={save.isPending || allocOver || !numAmount}>
              {save.isPending ? IL.saving : IL.saveIncome}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl w-[calc(100vw-2rem)] max-h-[90vh] p-0 gap-0 flex flex-col overflow-hidden">
        <DialogHeader className="px-6 py-4 border-b border-border shrink-0">
          <DialogTitle>{isEdit ? t("incomeConfirm.editTitle") : t("incomeConfirm.title")}</DialogTitle>
          {clientName && <DialogDescription>{clientName}</DialogDescription>}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t("incomeConfirm.amount")} *</Label>
              <Input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("incomeConfirm.date")} *</Label>
              <DatePicker date={date} onDateChange={setDate} />
            </div>
            <div className="space-y-2">
              <Label>{t("incomeConfirm.status")} *</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="confirmed">{t("incomeConfirm.statusConfirmed")}</SelectItem>
                  <SelectItem value="draft">{t("incomeConfirm.statusDraft")}</SelectItem>
                  <SelectItem value="cancelled">{t("incomeConfirm.statusCancelled")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>{t("incomeConfirm.comment")} <span className="text-muted-foreground text-xs">({t("common.optional")})</span></Label>
              <Textarea value={comment} onChange={(e) => setComment(e.target.value)} className="min-h-[60px]" />
            </div>
          </div>

          <Separator />

          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-semibold">{t("incomeConfirm.linkedSessions")}</h4>
              <p className="text-xs text-muted-foreground">{t("incomeConfirm.linkedDescription")}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              {([
                { k: "unpaid", l: t("incomeConfirm.filterUnpaid") },
                { k: "partial", l: t("incomeConfirm.filterPartial") },
                { k: "future", l: t("incomeConfirm.filterFuture") },
                { k: "cancelled_billable", l: t("incomeConfirm.filterCancelledBillable") },
                { k: "all", l: t("incomeConfirm.filterAll") },
              ] as { k: FilterKey; l: string }[]).map((f) => (
                <Button key={f.k} type="button" size="sm"
                  variant={filter === f.k ? "default" : "outline"}
                  onClick={() => setFilter(f.k)}>
                  {f.l}
                </Button>
              ))}
              <div className="ml-auto">
                <Button type="button" size="sm" variant="ghost" onClick={autoAllocate} disabled={!numAmount}>
                  {t("incomeConfirm.autoAllocate")}
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-border divide-y divide-border max-h-[360px] overflow-y-auto">
              {/* AC10: ~5 rows visible without scroll (each row ~72px). Overflow scrolls the list only. */}
              {filteredAppointments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  {filter === "unpaid" && t("incomeConfirm.emptyUnpaid")}
                  {filter === "partial" && t("incomeConfirm.emptyPartial")}
                  {filter === "future" && t("incomeConfirm.emptyFuture")}
                  {filter === "cancelled_billable" && t("incomeConfirm.emptyCancelledBillable")}
                  {filter === "all" && t("incomeConfirm.emptyAll")}
                </p>
              ) : filteredAppointments.map((a: any) => {
                const checked = !!allocs[a.id] && Number(allocs[a.id]) > 0;
                const isCancelled = a.status === "cancelled" || a.status === "no-show";
                return (
                  <div key={a.id} className={cn("flex items-center gap-3 p-3", checked && "bg-primary/5")}>
                    <Checkbox checked={checked} onCheckedChange={(v) => toggleApt(a, !!v)} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-medium">{format(new Date(a.scheduled_at), "MMM d, yyyy", { locale: dateLocale })}</span>
                        <span className="text-muted-foreground">{formatScheduledTime(a.scheduled_at, use12h)}</span>
                        <span className="text-muted-foreground truncate">· {a.services?.name || "—"}</span>
                        {isCancelled && <Badge variant="outline" className="text-[10px]">{a.status}</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {cs}{a._price.toFixed(2)} · {t("incomeConfirm.alreadyPaid")}: {cs}{a._otherPaid.toFixed(2)} · {t("incomeConfirm.remaining")}: {cs}{a._remaining.toFixed(2)}
                      </div>
                    </div>
                    {checked && (
                      <Input
                        type="number" step="0.01" min="0"
                        className="w-24 h-8 text-sm"
                        value={allocs[a.id] || ""}
                        onChange={(e) => updateAlloc(a.id, e.target.value)}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="rounded-lg bg-muted/40 p-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("incomeConfirm.allocated")}</span>
                <span className={cn("font-medium", allocOver && "text-destructive")}>{cs}{allocSum.toFixed(2)} / {cs}{numAmount.toFixed(2)}</span>
              </div>
              {linkedCount > 0 && (
                <div className="text-xs text-muted-foreground">{t("incomeConfirm.coversN", { count: String(linkedCount) })}</div>
              )}
              {remainder > 0 && status === "confirmed" && (
                <div className="text-xs text-success">{t("incomeConfirm.prepayLine", { amount: `${cs}${remainder.toFixed(2)}` })}</div>
              )}
            </div>

            {isUnlinked && numAmount > 0 && (
              <div className="rounded-lg border border-warning/40 bg-warning/5 p-3 flex gap-2 text-sm">
                <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                <div>
                  <p>{t("incomeConfirm.unlinkedWarning")}</p>
                  {confirmUnlinked && <p className="mt-1 text-xs text-muted-foreground">{t("incomeConfirm.confirmUnlinked")} ✓</p>}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-6 py-4 border-t border-border bg-background shrink-0">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>{t("common.cancel")}</Button>
          <Button onClick={handleSave} disabled={save.isPending || allocOver}>
            {save.isPending ? t("common.saving") : (isUnlinked && numAmount > 0 && !confirmUnlinked ? t("incomeConfirm.confirmUnlinked") : t("common.save"))}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
