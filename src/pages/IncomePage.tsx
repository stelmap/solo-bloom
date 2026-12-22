import { PaymentRegistryTable } from "@/components/payments/PaymentRegistryTable";
import { clientImportCopy } from "@/lib/clientExcelImportCopy";
import { BackToCalendar } from "@/components/BackToCalendar";
import { AppLayout } from "@/components/AppLayout";
import { ListSkeleton } from "@/components/ListSkeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-time-picker";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, DollarSign, CheckCircle, Download, ArrowLeft, Wallet, CalendarClock, Search as SearchIcon, Users, ArrowUpDown, Clock } from "lucide-react";
import { downloadCSV } from "@/lib/csvExport";
import { incomeClient, refineIncome, incomePage, NO_CLIENT, type IncomeSort } from "@/lib/incomeRegistry";
import { incomeClientText } from "@/i18n/incomeClientText";
import { Badge } from "@/components/ui/badge";
import { useIncomeRegistry, useIncomeSum, useCreateIncome, useDeleteIncome, useExpectedPayments, useMarkExpectedPaymentPaid, useClients, useCompleteFlexiblePrice, useClientCreditBalance, useProfile } from "@/hooks/useData";
import { FlexiblePriceCompleteDialog } from "@/components/FlexiblePriceCompleteDialog";
import { useSetOnboardingState } from "@/hooks/useOnboardingJourney";

import { localizeIncomeDescription, isPrepaymentDeduction } from "@/lib/incomeDescription";
import { PaymentMethodCards } from "@/components/payments/PaymentMethodCards";
import { pmCopy } from "@/components/payments/paymentMethodsCopy";
import { useDefaultPaymentMethodCode, storedMethodLabel } from "@/hooks/usePaymentMethods";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { IncomeConfirmationDialog } from "@/components/IncomeConfirmationDialog";
import { AddPaymentDialog } from "@/components/payments/AddPaymentDialog";
import { INCOME_FLOW_COPY, INCOME_PAGE_COPY, normIncomeLang } from "@/lib/incomeFlowCopy";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState, useMemo, useEffect, Fragment } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { unpaidPaymentRows, splitUnpaidRows } from "@/lib/unpaidPaymentRows";
import { practiceClock } from "@/lib/calendarClock";
import { calToolbarCopy } from "@/lib/calendarToolbarCopy";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/i18n/LanguageContext";
import { useCurrency } from "@/hooks/useCurrency";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import { startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfQuarter, endOfQuarter, format, parseISO, isWithinInterval, startOfDay, endOfDay } from "date-fns";
import { describeError } from "@/lib/errorMessages";

const PREPAY_LABEL: Record<string, string> = { en: "Prepayment", uk: "Передплата", ru: "Предоплата", pl: "Przedpłata", fr: "Acompte" };

export default function IncomePage() {
  useEffect(() => { import("@/lib/analytics").then(({ track }) => track("income_page_opened")); }, []);
  // Onboarding: opening Income records the real visit for the "view payment" /
  // "view debt" steps, no matter how the user navigated here. The steps only
  // count as done once the matching session data also exists (see the journey hook).
  const { markViewed: markOnboardingViewed } = useSetOnboardingState();
  useEffect(() => {
    markOnboardingViewed("payment");
    markOnboardingViewed("debt");
  }, [markOnboardingViewed]);

  const [page, setPage] = useState(0);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Filters
  const initialRange = searchParams.get("range") || "month";
  const initialTab = searchParams.get("filter") === "unpaid" ? "unpaid" : searchParams.get("tab") === "pending" ? "pending" : "income";
  const fromDashboard = searchParams.has("range") || searchParams.has("tab");
  const [dateRange, setDateRange] = useState(initialRange);
  const [activeTab, setActiveTab] = useState(initialTab);

  const { dateFrom, dateTo, intervalStart, intervalEnd } = useMemo(() => {
    const now = new Date();
    if (dateRange === "today") {
      const d = format(now, "yyyy-MM-dd");
      return { dateFrom: d, dateTo: d, intervalStart: startOfDay(now), intervalEnd: endOfDay(now) };
    }
    if (dateRange === "week") {
      const s = startOfWeek(now, { weekStartsOn: 1 });
      const e = endOfWeek(now, { weekStartsOn: 1 });
      return { dateFrom: format(s, "yyyy-MM-dd"), dateTo: format(e, "yyyy-MM-dd"), intervalStart: startOfDay(s), intervalEnd: endOfDay(e) };
    }
    if (dateRange === "month") {
      const s = startOfMonth(now);
      const e = endOfMonth(now);
      return { dateFrom: format(s, "yyyy-MM-dd"), dateTo: format(e, "yyyy-MM-dd"), intervalStart: startOfDay(s), intervalEnd: endOfDay(e) };
    }
    if (dateRange === "quarter") {
      const s = startOfQuarter(now);
      const e = endOfQuarter(now);
      return { dateFrom: format(s, "yyyy-MM-dd"), dateTo: format(e, "yyyy-MM-dd"), intervalStart: startOfDay(s), intervalEnd: endOfDay(e) };
    }
    return { dateFrom: undefined as string | undefined, dateTo: undefined as string | undefined, intervalStart: undefined as Date | undefined, intervalEnd: undefined as Date | undefined };
  }, [dateRange]);

  const focusIncomeId = searchParams.get("incomeId");
  useEffect(() => { if (!focusIncomeId) return; const id = setInterval(() => { const el = document.getElementById(`income-${focusIncomeId}`); if (el) { el.scrollIntoView({ block: "center" }); clearInterval(id); } }, 300); const stop = setTimeout(() => clearInterval(id), 8000); return () => { clearInterval(id); clearTimeout(stop); }; }, [focusIncomeId]);

  // Reset to first page when filter changes
  useEffect(() => { setPage(0); }, [dateFrom, dateTo]);

  const { data: income = [], isLoading, isError: incomeError } = useIncomeRegistry(dateFrom, dateTo);
  const { data: periodTotal = 0 } = useIncomeSum(dateFrom, dateTo);
  const { data: expectedPayments = [], isLoading: epLoading, error: epError } = useExpectedPayments();
  const { data: profile } = useProfile();
  const { data: clients = [] } = useClients();
  const createIncome = useCreateIncome();
  const deleteIncome = useDeleteIncome();
  const markPaid = useMarkExpectedPaymentPaid();
  const { toast } = useToast();
  const { t, lang } = useLanguage();
  const IL = INCOME_FLOW_COPY[normIncomeLang(lang)];
  const IP = INCOME_PAGE_COPY[normIncomeLang(lang)];
  const CT = calToolbarCopy(lang);
  const qcUnpaid = useQueryClient();
  const { symbol: cs } = useCurrency();
  const [open, setOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [payDialog, setPayDialog] = useState<any>(null);
  const defaultPayMethod = useDefaultPaymentMethodCode();
  const [payMethod, setPayMethod] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().split("T")[0]);
  // Flexible-price clients: the same "actual amount received" modal used when
  // closing a session must also open when confirming an expected payment.
  const [flexTarget, setFlexTarget] = useState<any>(null);
  const completeFlexible = useCompleteFlexiblePrice();
  const { data: flexPrepaid = 0 } = useClientCreditBalance(
    flexTarget ? (flexTarget.client_id ?? flexTarget.clients?.id) : undefined,
  );

  const [formState, setForm] = useState({ amount: 0, date: new Date().toISOString().split("T")[0], description: "", payment_method: "cash", client_id: "" });
  const form = formState;
  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState("all");
  const [sortKey, setSortKey] = useState("name");
  const [linkedOpen, setLinkedOpen] = useState(false);
  const [linkedPrefill, setLinkedPrefill] = useState<{ clientId: string; clientName?: string; amount: number; date: string; payment_method: string; comment?: string } | null>(null);

  const q = search.trim().toLowerCase();
  const ICT = incomeClientText(lang);
  const describeIncome = (entry: any): string => entry.source === "appointment"
    ? `${entry.appointments?.clients?.name} — ${entry.appointments?.services?.name}`
    : localizeIncomeDescription(entry.description, lang) || t("income.manualEntry");

  /** Confirmed income: the whole period is filtered, searched and sorted, then paged. */
  const filtered = useMemo(
    () => refineIncome(income as any[], { search, client: clientFilter, sort: sortKey as IncomeSort, lang, describe: describeIncome }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [income, search, clientFilter, sortKey, lang],
  );
  useEffect(() => { setPage(0); }, [search, clientFilter, sortKey]);
  // A payment opened from elsewhere is shown on whichever page holds it.
  useEffect(() => {
    if (!focusIncomeId) return;
    const at = filtered.findIndex((r: any) => r.id === focusIncomeId);
    if (at >= 0) setPage(Math.floor(at / 50));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusIncomeId, income]);
  const paged = incomePage(filtered, page);
  const refined = !!q || clientFilter !== "all";

  const total = periodTotal;
  // Expected payments are NOT limited by a period: the date-range control was
  // removed from the UI, so an implicit "current month" filter would silently
  // hide older outstanding debts. Debt is always shown in full.
  const filteredExpected = useMemo(() => {
    let list = (expectedPayments as any[]).filter((ep) => {

      if (clientFilter !== "all" && ep.client_id !== clientFilter && ep.clients?.id !== clientFilter) return false;
      if (!q) return true;
      return `${ep.clients?.name || ""} ${ep.appointments?.services?.name || ""}`.toLowerCase().includes(q);
    });
    const at = (ep: any) => new Date(ep.appointments?.scheduled_at || 0).getTime();
    if (sortKey === "name") list = [...list].sort((a, b) => (a.clients?.name || "").localeCompare(b.clients?.name || ""));
    else if (sortKey === "amount") list = [...list].sort((a, b) => Number(b.amount) - Number(a.amount));
    else if (sortKey === "oldest") list = [...list].sort((a, b) => at(a) - at(b));
    else list = [...list].sort((a, b) => at(b) - at(a));
    return list;
  }, [expectedPayments, q, clientFilter, sortKey]);
  const openingDebts = filteredExpected.filter(ep => ep.kind === "opening");
  const unpaidMeetings = unpaidPaymentRows(filteredExpected);
  // Same scope as Dashboard and the Calendar counter: due = meeting time has passed; meetings
  // closed before their start are listed below under their own label, never mixed into the count.
  const unpaidSplit = splitUnpaidRows(unpaidMeetings, practiceClock((profile as any)?.timezone).wallClockMs);
  const unpaidOrdered = [...unpaidSplit.due, ...unpaidSplit.early];
  const unpaidLoading = epLoading;
  const pendingTotal = filteredExpected.reduce((s: number, ep: any) => s + Number(ep.amount), 0);



  const handleCreate = async (values?: { client_id: string; amount: number; date: string }) => {
    const form = { ...formState, ...values };
    if (!form.amount) {
      toast({ title: t("common.error"), description: t("common.amount") + " *", variant: "destructive" });
      return;
    }
    if (!form.client_id) {
      toast({ title: t("income.clientRequired"), variant: "destructive" });
      return;
    }
    const client = (clients as any[]).find((c) => c.id === form.client_id);
    setLinkedPrefill({
      clientId: form.client_id,
      clientName: client?.name,
      amount: form.amount,
      date: form.date,
      payment_method: form.payment_method,
      comment: form.description || undefined,
    });
    setOpen(false);
    setLinkedOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteIncome.mutateAsync(deleteId);
      toast({ title: t("toast.incomeDeleted") });
      setDeleteId(null);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  /**
   * "Record payment" on an expected payment. Flexible-price clients get the
   * same "actual amount received" modal as the session-closure flow, so the
   * entered amount becomes the final session price with no debt/overpayment.
   */
  const openRecordPayment = (ep: any) => {
    const clientId = ep.client_id ?? ep.clients?.id;
    const client = (clients as any[]).find((c) => c.id === clientId);
    if ((client as any)?.flexible_session_price && (ep.kind ?? "individual") === "individual" && ep.appointment_id) {
      setFlexTarget(ep);
      return;
    }
    setPayDialog(ep);
    setPayMethod(defaultPayMethod);
    setPayDate(new Date().toISOString().split("T")[0]);
  };

  const handleFlexibleConfirm = async ({ actualAmount, paymentDate, source }: {
    actualAmount: number; paymentDate: string; source: "new_payment" | "prepaid_balance";
  }) => {
    if (!flexTarget) return;
    try {
      await completeFlexible.mutateAsync({
        appointmentId: flexTarget.appointment_id,
        clientId: flexTarget.client_id ?? flexTarget.clients?.id,
        standardPrice: Number(flexTarget.appointments?.price ?? flexTarget.amount ?? 0),
        actualAmount,
        paymentDate,
        source,
      });
      setFlexTarget(null);
      toast({ title: t("toast.paymentReceived"), description: t("toast.paymentRecordedDesc", { symbol: cs, amount: actualAmount.toFixed(2) }) });
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleMarkPaid = async () => {
    if (!payDialog) return;
    if (!payMethod) {
      toast({ title: t("common.error"), description: pmCopy(lang).label, variant: "destructive" });
      return;
    }

    try {
      await markPaid.mutateAsync({
        id: payDialog.id,
        appointmentId: payDialog.appointment_id ?? null,
        amount: Number(payDialog.amount),
        paymentMethod: payMethod,
        paymentDate: payDate,
        kind: payDialog.kind ?? "individual",
        groupSessionPaymentId: payDialog.group_session_payment_id ?? null,
      });

      setPayDialog(null);
      toast({ title: t("toast.paymentReceived"), description: t("toast.paymentRecordedDesc", { symbol: cs, amount: Number(payDialog.amount).toFixed(2) }) });
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {fromDashboard && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/dashboard")}
            className="self-start -ml-2 text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 mr-1" /> {t("common.backToDashboard")}
          </Button>
        )}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <BackToCalendar />
            <h1 className="text-3xl font-bold text-foreground">{IP.title}</h1>
            <p className="text-muted-foreground mt-1">{IP.subtitle}</p>
          </div>
          <div className="flex flex-col items-stretch sm:items-end gap-2">
            <div className="flex gap-2">
            <Button variant="outline" onClick={() => {
              downloadCSV("income.csv",
                [t("csv.header.date"), t("csv.header.client"), t("csv.header.amount"), t("csv.header.source"), t("csv.header.description"), pmCopy(lang).label],
                filtered.map((i: any) => [i.date, incomeClient(i)?.name || ICT.noClient, String(i.amount), i.source || "", localizeIncomeDescription(i.description, lang), storedMethodLabel(i, t)])
              );
            }}><Download className="h-4 w-4 mr-1" /> {IP.export}</Button>
            <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-1" /> {IP.addIncome}</Button>
            <AddPaymentDialog open={open} onOpenChange={setOpen} clients={clients as any[]}
              initial={{ client_id: form.client_id, amount: form.amount, date: form.date }}
              onContinue={(v) => { setForm((f) => ({ ...f, ...v })); handleCreate(v); }} />
            </div>
            <p className="text-sm text-muted-foreground sm:text-right">{IP.addIncomeHint}</p>
          </div>
        </div>

        {/* Summary cards double as the tab switcher */}
        <div className="grid grid-cols-1 sm:grid-cols-2 rounded-xl border border-border bg-card overflow-hidden animate-fade-in">
          <button
            type="button"
            onClick={() => setActiveTab("income")}
            className={cn(
              "flex items-center gap-4 p-5 text-left transition-colors border-b-2",
              activeTab === "income" ? "bg-primary/5 border-primary" : "border-transparent hover:bg-muted/40",
            )}
          >
            <span className={cn("h-12 w-12 rounded-full grid place-items-center shrink-0", activeTab === "income" ? "bg-primary/10" : "bg-muted")}>
              <Wallet className={cn("h-5 w-5", activeTab === "income" ? "text-primary" : "text-muted-foreground")} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-foreground">{IP.confirmedIncome}</span>
              <span className={cn("block text-2xl font-bold mt-0.5", activeTab === "income" ? "text-primary" : "text-foreground")}>
                {cs}{total.toLocaleString()}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("pending")}
            className={cn(
              "flex items-center gap-4 p-5 text-left transition-colors border-b-2 sm:border-l border-border",
              activeTab === "pending" ? "bg-primary/5 border-b-primary" : "border-b-transparent hover:bg-muted/40",
            )}
          >
            <span className={cn("h-12 w-12 rounded-full grid place-items-center shrink-0", activeTab === "pending" ? "bg-primary/10" : "bg-muted")}>
              <CalendarClock className={cn("h-5 w-5", activeTab === "pending" ? "text-primary" : "text-muted-foreground")} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">{IP.expectedPayments}</span>
              <span className={cn("block text-2xl font-bold mt-0.5", activeTab === "pending" ? "text-primary" : "text-foreground")}>
                {cs}{pendingTotal.toLocaleString()}
              </span>
            </span>
            {filteredExpected.length > 0 && (
              <span className="ml-auto shrink-0 h-8 min-w-8 px-2 rounded-full bg-primary/10 text-primary text-sm font-medium grid place-items-center">
                {filteredExpected.length}
              </span>
            )}
          </button>
        </div>

        {/* Filter bar */}
        <div className="rounded-xl border border-border bg-card p-3 flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={ICT.searchPlaceholder} aria-label={ICT.searchPlaceholder} className="pl-9" />
          </div>
          <Select value={clientFilter} onValueChange={setClientFilter}>
            <SelectTrigger className="lg:w-56">
              <div className="flex items-center gap-2 truncate">
                <Users className="h-4 w-4 text-muted-foreground shrink-0" />
                <SelectValue />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{IP.allClients}</SelectItem>
              <SelectItem value={NO_CLIENT}>{ICT.noClient}</SelectItem>
              {(clients as any[]).map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sortKey} onValueChange={setSortKey}>
            <SelectTrigger className="lg:w-56">
              <div className="flex items-center gap-2 truncate">
                <ArrowUpDown className="h-4 w-4 text-muted-foreground shrink-0" />
                <SelectValue />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="name">{`${IL.sort}: ${IP.sortClientName}`}</SelectItem>
              <SelectItem value="newest">{`${IL.sort}: ${IP.sortDateNewest}`}</SelectItem>
              <SelectItem value="oldest">{`${IL.sort}: ${IP.sortDateOldest}`}</SelectItem>
              <SelectItem value="amount">{`${IL.sort}: ${IP.sortAmount}`}</SelectItem>
            </SelectContent>
          </Select>
        </div>




        <div className="flex flex-wrap gap-2" role="group" aria-label={CT.payment}>
          <Button size="sm" variant={activeTab !== "unpaid" ? "default" : "outline"} className="rounded-full whitespace-nowrap" onClick={() => setActiveTab("income")}>{CT.allPayments}</Button>
          <Button size="sm" variant={activeTab === "unpaid" ? "default" : "outline"} className="rounded-full whitespace-nowrap" onClick={() => setActiveTab("unpaid")}>{CT.unpaid} · <span data-testid="payments-unpaid-count" className="tabular-nums">{epError ? "!" : epLoading ? "…" : unpaidSplit.due.length + openingDebts.length}</span></Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsContent value="unpaid" className="space-y-2">
            {epError && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{CT.unpaidLoadError}</p>}
            {!epError && !unpaidLoading && unpaidSplit.due.length > 0 && (
              <p data-testid="payments-unpaid-summary" className="text-xs text-muted-foreground">{CT.unpaidSummary.replace("{n}", String(unpaidSplit.due.length)).replace("{c}", String(unpaidSplit.dueClients))} · {cs}{unpaidSplit.dueTotal.toLocaleString()}</p>
            )}
            {openingDebts.map(d => <div key={d.id} className="rounded-md border border-border bg-card p-3 flex flex-wrap items-center justify-between gap-3">
              <div><p className="font-semibold text-sm">{d.clients?.name}</p><p className="text-xs text-muted-foreground">{clientImportCopy(lang).opening}</p></div>
              <p className="font-semibold tabular-nums">{cs}{Number(d.amount).toLocaleString()}</p>
              <Button size="sm" onClick={() => openRecordPayment(d)}>{CT.addPayment}</Button>
            </div>)}
            {unpaidLoading ? (
              <ListSkeleton variant="table" count={6} />
            ) : epError ? null : unpaidMeetings.length === 0 && openingDebts.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">{CT.unpaidEmpty}</p>
            ) : unpaidOrdered.map((m, idx) => {
              const clientId = m.debt.client_id;
              const name = m.debt.clients?.name || "—";
              const isEarly = idx >= unpaidSplit.due.length;
              return (
                <Fragment key={m.debt.id}>
                {isEarly && idx === unpaidSplit.due.length && (
                  <p data-testid="payments-unpaid-early" className="pt-3 text-xs font-semibold text-muted-foreground">{CT.earlySection} · <span className="tabular-nums">{unpaidSplit.early.length}</span> · {cs}{unpaidSplit.earlyTotal.toLocaleString()}</p>
                )}
                <div data-testid={isEarly ? "unpaid-row-early" : "unpaid-row-due"} className="rounded-xl border border-border bg-card p-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 sm:w-56">
                    <p className="truncate text-sm font-semibold text-foreground">{name}</p>
                    {isEarly && <span className="inline-flex rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{CT.earlyBadge}</span>}
                    <p className="text-xs text-muted-foreground">{m.debt.appointments?.scheduled_at ? format(parseISO(m.debt.appointments.scheduled_at.slice(0, 19)), "dd.MM.yyyy, HH:mm") : "—"}</p>
                  </div>
                  <div className="grid flex-1 grid-cols-3 gap-2 text-xs">
                    <div><p className="text-muted-foreground">{CT.price}</p><p className="font-medium tabular-nums">{cs}{m.price.toLocaleString()}</p></div>
                    <div><p className="text-muted-foreground">{CT.paid}</p><p className="font-medium tabular-nums">{cs}{m.paid.toLocaleString()}</p></div>
                    <div><p className="text-muted-foreground">{CT.left}</p><p className={cn("font-semibold tabular-nums", isEarly ? "text-foreground" : "text-destructive")}>{cs}{m.remaining.toLocaleString()}</p></div>
                  </div>
                  <Button size="sm" className="shrink-0 whitespace-nowrap" disabled={!clientId} onClick={() => {
                    openRecordPayment(m.debt);
                  }}>{CT.addPayment}</Button>
                </div>
                </Fragment>
              );
            })}
          </TabsContent>


          <TabsContent value="income">
            {refined && !isLoading && !incomeError && (
              <p role="status" className="mb-2 text-sm text-muted-foreground">{ICT.found(filtered.length, (income as any[]).length)}</p>
            )}
            {isLoading ? (
              <ListSkeleton variant="table" count={8} />
            ) : incomeError ? (
              <p role="alert" className="text-destructive text-center py-8">{ICT.loadError}</p>

            ) : filtered.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">{t("income.noIncome")}</p>
            ) : (
              <div className="bg-card rounded-xl border border-border overflow-hidden animate-fade-in">
                <PaymentRegistryTable
                  clientColumn
                  labels={[t("common.date"), ICT.column, t("common.description"), t("common.amount"), pmCopy(lang).label, t("common.source")]}
                  focusId={searchParams.get("incomeId")}
                  onDelete={setDeleteId}
                  rows={paged.rows.map((entry: any) => { const c = incomeClient(entry); return ({
                    id: entry.id, date: entry.date,
                    client: c ? (
                      <span className="inline-flex flex-wrap items-center gap-x-1.5">
                        <Link to={`/clients/${c.id}`} aria-label={ICT.openClient(c.name)} className="text-foreground underline-offset-4 hover:underline focus-visible:underline break-words">{c.name}</Link>
                        {c.archived && <span className="text-xs font-normal text-muted-foreground">({ICT.archived})</span>}
                      </span>
                    ) : <span className="font-normal text-muted-foreground">{ICT.noClient}</span>,
                    description: describeIncome(entry),
                    amount: `${cs}${Number(entry.amount).toFixed(2)}`, method: storedMethodLabel(entry, t),
                    source: <Badge variant={entry.source === "appointment" ? "default" : "secondary"} className="text-xs">{entry.source === "appointment" ? t("income.appointment") : isPrepaymentDeduction(entry.description) ? (PREPAY_LABEL[lang] ?? PREPAY_LABEL.en) : t("income.manual")}</Badge>,
                    canDelete: entry.source !== "appointment",
                  }); })}
                />
                {paged.totalPages > 1 && (
                  <div className="flex items-center justify-between p-4 border-t border-border">
                    <p className="text-sm text-muted-foreground">{paged.from}–{paged.to} / {paged.total}</p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" disabled={paged.page === 0} onClick={() => setPage(paged.page - 1)}>
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="sm" disabled={paged.page >= paged.totalPages - 1} onClick={() => setPage(paged.page + 1)}>
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="pending" className="space-y-3">
            {epLoading ? (
              <ListSkeleton variant="table" count={6} />
            ) : filteredExpected.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">{IP.noPending}</p>
            ) : (
              <>
                <div className="flex items-center gap-2 text-foreground">
                  <Clock className="h-4 w-4 text-primary" />
                  <span className="font-medium">{IP.waiting(filteredExpected.length)}</span>
                </div>
                <div className="bg-card rounded-xl border border-border overflow-hidden animate-fade-in">
                  {filteredExpected.map((ep: any) => {
                    const name = ep.clients?.name || "—";
                    const initials = name.split(" ").filter(Boolean).slice(0, 2).map((p: string) => p[0]?.toUpperCase()).join("");
                    return (
                      <div key={ep.id} className="flex items-center gap-4 p-4 border-b border-border hover:bg-muted/30 transition-colors">
                        <span className="h-11 w-11 shrink-0 rounded-full bg-primary/10 text-primary font-semibold grid place-items-center">
                          {initials || "—"}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-foreground truncate">{name}</p>
                          <p className="text-sm text-muted-foreground truncate">
                            {(ep.appointments?.services?.name || "—")}
                            {ep.appointments?.scheduled_at && ` · ${format(new Date(ep.appointments.scheduled_at), "d MMM yyyy")}`}
                          </p>
                        </div>
                        <span className="font-semibold text-foreground whitespace-nowrap">{cs}{Number(ep.amount).toFixed(2)}</span>
                        <Button
                          variant="outline"
                          className="shrink-0 text-primary border-primary/40 hover:bg-primary/5"
                          onClick={() => openRecordPayment(ep)}
                        >
                          {IP.recordPayment}
                        </Button>

                      </div>
                    );
                  })}
                  <div className="flex items-center justify-end gap-6 p-4 text-sm">
                    <span className="text-muted-foreground">{IP.expectedFrom(new Set(filteredExpected.map((e: any) => e.client_id ?? e.clients?.id)).size)}</span>
                    <span className="text-lg font-semibold text-foreground">{cs}{pendingTotal.toLocaleString()}</span>
                  </div>
                </div>
              </>
            )}
          </TabsContent>

        </Tabs>
      </div>

      {/* Mark as paid dialog */}
      <Dialog open={!!payDialog} onOpenChange={(o) => { if (!o) setPayDialog(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto sm:max-h-none sm:overflow-visible">
          <DialogHeader><DialogTitle>{t("income.confirmPayment")}</DialogTitle></DialogHeader>
          {payDialog && (
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-4 space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">{t("calendar.client")}</span><span className="font-medium text-foreground">{payDialog.clients?.name}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">{t("common.amount")}</span><span className="font-semibold text-foreground">{cs}{Number(payDialog.amount).toFixed(2)}</span></div>
              </div>
              <PaymentMethodCards value={payMethod} onChange={setPayMethod} />
              <div className="space-y-2">
                <Label>{t("common.paymentDate")}</Label>
                <DatePicker date={payDate} onDateChange={setPayDate} />
              </div>
              <Button onClick={handleMarkPaid} className="w-full" disabled={markPaid.isPending || !payMethod}>
                {markPaid.isPending ? t("common.saving") : t("income.confirmPaymentReceived")}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <FlexiblePriceCompleteDialog
        open={!!flexTarget}
        onOpenChange={(o) => { if (!o) setFlexTarget(null); }}
        standardPrice={Number(flexTarget?.appointments?.price ?? flexTarget?.amount ?? 0)}
        prepaidBalance={Number(flexPrepaid) || 0}
        pending={completeFlexible.isPending}
        onConfirm={handleFlexibleConfirm}
      />

      <ConfirmDeleteDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)} onConfirm={handleDelete}

        title={t("income.deleteTitle")} description={t("income.deleteDesc")} loading={deleteIncome.isPending} />

      {linkedPrefill && (
        <IncomeConfirmationDialog
          open={linkedOpen}
          onOpenChange={(o) => {
            setLinkedOpen(o);
            if (!o) {
              setLinkedPrefill(null);
              qcUnpaid.invalidateQueries({ queryKey: ["appointments"] });
              qcUnpaid.invalidateQueries({ queryKey: ["expected-payments"] });
              setForm({ amount: 0, date: new Date().toISOString().split("T")[0], description: "", payment_method: "cash", client_id: "" });
            }
          }}
          clientId={linkedPrefill.clientId}
          clientName={linkedPrefill.clientName}
          prefill={{
            amount: linkedPrefill.amount,
            date: linkedPrefill.date,
            payment_method: linkedPrefill.payment_method,
            comment: linkedPrefill.comment,
          }}
          onBack={() => { setLinkedOpen(false); setOpen(true); }}
        />
      )}
    </AppLayout>
  );
}
