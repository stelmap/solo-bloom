import { useClientSources } from "@/hooks/useClientSources";
import { fx as fxRaw, FX_LANGS as FX_LANGS_ALL, type FxKey as FxKeyT } from "@/i18n/finUxText";
import { Collapsible as FxCollapsible, CollapsibleContent as FxCollapsibleContent, CollapsibleTrigger as FxCollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown as FxChevronDown } from "lucide-react";
import { SourcePicker, type SourceValue } from "@/components/sources/SourcePicker";
import { clientImportCopy } from "@/lib/clientExcelImportCopy";
import { PrepaidSessionsCard } from "@/components/clients/PrepaidSessionsCard";
import { useParams, useNavigate, useSearchParams, Link } from "react-router-dom";
import { AppLayout } from "@/components/AppLayout";
import { SessionDetailSheet } from "@/components/SessionDetailSheet";
import { ClientNotesCard } from "@/components/ClientNotesCard";
import { LastSessionNotesCard } from "@/components/LastSessionNotesCard";
import { ClientAgreementsCard } from "@/components/ClientAgreementsCard";
import { ChildFields, todayIso } from "@/components/clients/ChildFields";
import { GuardiansCard } from "@/components/clients/GuardiansCard";
import { childGuardianText, relationText } from "@/i18n/childGuardianText";
import { parentWorkText } from "@/i18n/parentWorkText";
import { ParentsTab } from "@/components/clients/ParentsTab";
import { useGuardianLinks } from "@/hooks/useGuardians";
import { participantLabel, participantsOf } from "@/lib/familyParticipants";
import { byKind, meetingKind, type KindFilter, receiptsByMeeting } from "@/lib/parentWork";
import { ageOn, validDateOfBirth } from "@/lib/childGuardians";
import { CHILD_UI_ENABLED } from "@/lib/featureVisibility";
import { ClientLanguageSelect } from "@/components/ClientLanguageSelect";
import { CLIENT_LANGUAGES, type ClientLanguage } from "@/lib/clientLanguage";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import {
  useClient, useUpdateClient, useDeleteClient, useUnarchiveClient,
  useClientAppointments, useClientNotes, useCreateClientNote, useDeleteClientNote,
  useClientAttachments, useUploadAttachment, useDeleteAttachment, useProfile,
  useClientPriceHistory, useCreatePriceChange, useClientIncome,
  useClientCreditBalance, useClientAllocations, useClientDebt,
  useServices,
} from "@/hooks/useData";
import { useSupervisions, useSupervisionCount } from "@/hooks/useSupervisions";
import { SUPERVISION_UI_ENABLED } from "@/lib/featureVisibility";
import { supabase } from "@/integrations/supabase/client";
import {
  ArrowLeft, Phone, Mail, Send, Calendar, Pencil, Trash2, Plus, Paperclip, FileText, Image, Download, X, Bell, DollarSign, History, CreditCard, ClipboardList, ShieldCheck, Archive, ArchiveRestore,
} from "lucide-react";
import { ArchiveClientDialog } from "@/components/ArchiveClientDialog";
import { ClientAuditDialog } from "@/components/ClientAuditDialog";
import { useAuth } from "@/contexts/AuthContext";
import { ClipboardCheck, ChevronRight, MoreHorizontal } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useState, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { getDateLocale } from "@/lib/dateLocale";
import { useMemo } from "react";
import { formatScheduledTime } from "@/lib/timeFormat";
import { cn } from "@/lib/utils";
import { computeClientBalance } from "@/lib/clientBalance";
import { useLanguage } from "@/i18n/LanguageContext";
import { useCurrency } from "@/hooks/useCurrency";
import { useDemoMode } from "@/hooks/useDemoWorkspace";
import {
  isCompleted,
  isDelivered,
  isPaid,
  isAwaiting,
  isCancelled,
  isPrepaid,
  isRealSession,
} from "@/lib/paymentClassifiers";
import { describeError } from "@/lib/errorMessages";
import { isValidOptionalEmail } from "@/lib/validateEmail";


export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t, lang } = useLanguage();
  const fxText = (k: FxKeyT, ...a: Array<string | number>) => fxRaw(((FX_LANGS_ALL as readonly string[]).includes(lang) ? lang : "en") as any, k, ...a);
  const qc = useQueryClient();
  const dateLocale = getDateLocale(lang);
  const { symbol: cs } = useCurrency();
  const { isDemoMode } = useDemoMode();
  const { data: client, isLoading } = useClient(id);
  const updateClient = useUpdateClient();
  const deleteClient = useDeleteClient();
  const unarchiveClient = useUnarchiveClient();
  const { data: appointments = [], isLoading: aptsLoading, isError: aptsError } = useClientAppointments(id);
  const { data: notes = [] } = useClientNotes(id);
  const createNote = useCreateClientNote();
  const deleteNote = useDeleteClientNote();
  const { data: attachments = [] } = useClientAttachments(id);
  const uploadAttachment = useUploadAttachment();
  const deleteAttachment = useDeleteAttachment();
  const { data: profile } = useProfile();
  const { data: priceHistory = [] } = useClientPriceHistory(id);
  const createPriceChange = useCreatePriceChange();
  const { data: clientIncome = [], isLoading: incomeLoading, isError: incomeError } = useClientIncome(id);
  const { data: supervisionCount = 0 } = useSupervisionCount(id);
  const { data: clientSupervisions = [] } = useSupervisions(id);
  // CHILD-07: child / parents / joint views. Adults never load guardian links and see no change.
  const isChild = CHILD_UI_ENABLED && !!(client as any)?.is_child;
  const { data: allGuardianLinks = [] } = useGuardianLinks(isChild);
  const childLinks = useMemo(() => (isChild ? allGuardianLinks.filter((l) => l.client_id === id) : []), [isChild, allGuardianLinks, id]);
  const childLinksById = useMemo(() => new Map(childLinks.map((l) => [l.id, l])), [childLinks]);
  const PT = parentWorkText(lang);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [searchParams] = useSearchParams();

  const [editOpen, setEditOpen] = useState(false);
  const [editEmailError, setEditEmailError] = useState<string | null>(null);
  const [thirdPartyPayer, setThirdPartyPayer] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const { user } = useAuth();
  const isAdmin = user?.email?.toLowerCase() === "o.gilevich@gmail.com";
  const [noteText, setNoteText] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [acq, setAcq] = useState<SourceValue>({ source_id: null, campaign_id: null });
  const { data: clientSourcesList = [] } = useClientSources();
  const [editForm, setEditForm] = useState<{ name: string; phone: string; email: string; notes: string; telegram: string; notification_preference: string; confirmation_required: boolean; pricing_mode: string; base_price: string; billing_address: string; billing_country: string; billing_tax_id: string; billing_company_name: string; communication_language: "" | ClientLanguage; flexible_session_price: boolean; is_child: boolean; date_of_birth: string }>({ is_child: false, date_of_birth: "", name: "", phone: "", email: "", notes: "", telegram: "", notification_preference: "no_reminder", confirmation_required: false, pricing_mode: "fixed", base_price: "", billing_address: "", billing_country: "", billing_tax_id: "", billing_company_name: "", communication_language: "", flexible_session_price: false });
  const [sessionApt, setSessionApt] = useState<any>(null);
  const [sessionSheetOpen, setSessionSheetOpen] = useState(false);
  type StatFilter = "all" | "completed" | "paid" | "awaiting" | "cancelled" | "prepaid" | "supervision";
  const [statFilter, setStatFilter] = useState<StatFilter>("all");
  const [activeTab, setActiveTab] = useState<"overview" | "sessions" | "agreements" | "finance" | "files" | "parents">(searchParams.get("tab") === "parents" ? "parents" : "overview");
  const PAGE_SIZE = 20;
  const [page, setPage] = useState(1);
  const setFilter = (f: StatFilter) => { setStatFilter(f); setPage(1); };
  const use12h = (profile as any)?.time_format === "12h";

  const SESSION_STATUS_STYLES: Record<string, { label: string; color: string }> = {
    scheduled: { label: t("status.scheduled"), color: "bg-muted text-muted-foreground" },
    reminder_sent: { label: t("status.reminderSent"), color: "bg-accent text-accent-foreground" },
    confirmed: { label: t("status.confirmed"), color: "bg-primary/15 text-primary" },
    completed: { label: t("status.completed"), color: "bg-success/15 text-success" },
    cancelled: { label: t("status.cancelled"), color: "bg-destructive/15 text-destructive" },
    "no-show": { label: t("status.noShow"), color: "bg-warning/15 text-warning" },
    rescheduled: { label: t("status.rescheduled"), color: "bg-accent text-accent-foreground" },
  };

  const PAYMENT_STATUS_STYLES: Record<string, { label: string; color: string }> = {
    unpaid: { label: t("payment.unpaid"), color: "bg-destructive/10 text-destructive" },
    waiting_for_payment: { label: t("payment.waiting"), color: "bg-warning/10 text-warning" },
    paid_now: { label: t("payment.paid"), color: "bg-success/10 text-success" },
    paid_in_advance: { label: t("payment.paidAdvance"), color: "bg-success/10 text-success" },
    paid_from_prepayment: { label: t("payment.paidAdvance"), color: "bg-success/10 text-success" },
    partially_paid: { label: t("incomeConfirm.partial"), color: "bg-warning/15 text-warning" },
    partially_paid_from_prepayment: { label: t("incomeConfirm.partial"), color: "bg-warning/15 text-warning" },
    not_applicable: { label: t("payment.na"), color: "bg-muted text-muted-foreground" },
  };


  const { data: creditBalance = 0 } = useClientCreditBalance(id);
  const { data: clientDebtData } = useClientDebt(id);

  // Auto-apply existing prepayment credits + aggregate overpayment to outstanding completed sessions.
  const autoApplyRanRef = useRef<string | null>(null);
  useEffect(() => {
    if (!id) return;
    const hasOutstanding = (appointments as any[]).some(
      (a) => a.status === "completed" &&
        ["waiting_for_payment", "unpaid", "partially_paid"].includes(a.payment_status),
    );
    if (!hasOutstanding) return;
    const key = `${id}:${creditBalance}:${(appointments as any[]).length}`;
    if (autoApplyRanRef.current === key) return;
    autoApplyRanRef.current = key;
    (async () => {
      try {
        if (Number(creditBalance) > 0) {
          await (supabase as any).rpc("auto_apply_credits_to_client_outstanding", { p_client_id: id });
        }
        await (supabase as any).rpc("settle_client_debts_from_overpayment", { p_client_id: id });
      } catch (e) {
        console.warn("auto-settle debts failed", e);
      } finally {
        ["appointments", "client-allocations", "client-credit-balance", "client-debt", "expected-payments"].forEach(
          (k) => qc.invalidateQueries({ queryKey: [k] }),
        );
      }
    })();
  }, [id, creditBalance, appointments]);


  const { data: clientAllocs = [], isLoading: allocsLoading, isError: allocsError } = useClientAllocations(id);
  const allocByApt = useMemo(() => {
    const map: Record<string, { paid: number; minDate: string | null }> = {};
    for (const a of clientAllocs as any[]) {
      if (a.income?.status !== "confirmed") continue;
      const amt = Number(a.allocated_amount || 0);
      if (amt <= 0) continue;
      const cur = map[a.appointment_id] || { paid: 0, minDate: null };
      cur.paid += amt;
      const d = a.income?.date as string | undefined;
      if (d && (!cur.minDate || d < cur.minDate)) cur.minDate = d;
      map[a.appointment_id] = cur;
    }
    return map;
  }, [clientAllocs]);

  // Sort: upcoming (nearest first), then past (newest first)
  const { sortedAppointments, nextUpcomingId, upcomingSessions, pastSessions } = useMemo(() => {
    const now = new Date();
    const upcoming: any[] = [];
    const past: any[] = [];
    for (const apt of appointments as any[]) {
      const d = new Date(apt.scheduled_at);
      if (d >= now && (apt.status === "scheduled" || apt.status === "confirmed" || apt.status === "reminder_sent")) {
        upcoming.push(apt);
      } else {
        past.push(apt);
      }
    }
    upcoming.sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
    past.sort((a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime());
    const sorted = [...upcoming, ...past];
    return { sortedAppointments: sorted, nextUpcomingId: upcoming.length > 0 ? upcoming[0].id : null, upcomingSessions: upcoming, pastSessions: past };
  }, [appointments]);

  // Predicates — single source of truth for both card counts and filtered list.
  // See src/lib/paymentClassifiers.ts (unit-tested).

  // Total = real sessions only (completed / cancelled / no-show / upcoming).
  // Excludes past-dated `scheduled` orphans so the counter matches DB reality.
  const realSessions = (appointments as any[]).filter(isRealSession);
  const totalSessions = realSessions.length;
  // Delivered = true completions + billed cancellations (late-cancel fee, paid
  // from prepayment, or debt). Cancelled counter intentionally still includes
  // billed cancellations, so the two counters overlap by design — finance and
  // session-management stay independent.
  const completedSessions = realSessions.filter(isDelivered).length;
  const cancelledSessions = realSessions.filter(isCancelled).length;


  // Total Paid = sum of REAL payments received from this client (confirmed income only).
  // Never derived from appointment.price.
  const paidAmount = useMemo(() => {
    return (clientIncome as any[])
      .filter((i: any) => (i.status ?? "confirmed") === "confirmed")
      .reduce((s: number, i: any) => s + Number(i.amount || 0), 0);
  }, [clientIncome]);

  // See src/lib/clientBalance.ts for the auto-coverage logic (unit-tested).
  const balanceComputation = useMemo(
    () =>
      computeClientBalance({
        appointments: appointments as any[],
        allocByApt,
        totalPaid: paidAmount,
      }),
    [appointments, paidAmount, allocByApt],
  );

  // Effective predicates — treat auto-covered (paid from prepaid pool) sessions as paid,
  // so the count cards and the "Awaiting Payment" filter agree with the badges shown
  // by derivePaymentStatus(). Without this, a session can be auto-covered by prepayment
  // (badge: "Paid from prepayment") yet still counted as awaiting because its raw
  // payment_status column is still "waiting_for_payment" / "partially_paid".
  const FULLY_PAID_PSTATUSES = new Set(["paid_now", "paid_in_advance", "paid_from_prepayment"]);
  // A session is fully covered by direct allocations when allocated amount >= price.
  // This catches cases (e.g. group participants) where payment_status column is stale
  // ("waiting_for_payment") but an income allocation row already covers the price.
  const isAllocationCovered = (a: any) => {
    const price = Number(a.price || 0);
    if (price <= 0) return false;
    const paid = Number(allocByApt[a.id]?.paid || 0);
    return paid + 0.001 >= price;
  };
  const isEffectivelyPaid = (a: any) =>
    isPaid(a) ||
    (a.status === "completed" &&
      (balanceComputation.autoCoveredApptIds.has(a.id) || isAllocationCovered(a)));
  const isEffectivelyAwaiting = (a: any) =>
    isAwaiting(a) &&
    !balanceComputation.autoCoveredApptIds.has(a.id) &&
    !isAllocationCovered(a) &&
    !FULLY_PAID_PSTATUSES.has(String(a.payment_status));

  const paidSessions = (appointments as any[]).filter(isEffectivelyPaid).length;
  const awaitingSessions = (appointments as any[]).filter(isEffectivelyAwaiting).length;

  // Prepaid balance = actual unspent client funds derived from confirmed
  // financial transactions (see useClientCreditBalance). It is INDEPENDENT of
  // whether future sessions exist or their `paid_in_advance` status.
  // Prepaid sessions = floor(balance / current service price). A residual
  // balance smaller than one session price still shows as a non-zero balance
  // with 0 prepaid sessions.
  const { data: services = [] } = useServices();
  const { prepaidSessions, prepaidAmount } = useMemo(() => {
    const amount = Number(creditBalance || 0);
    let price = Number((client as any)?.base_price || 0);
    if (!price || price <= 0) {
      // Fallback: cheapest individual-service price the therapist offers.
      const prices = (services as any[])
        .map((s) => Number(s?.price))
        .filter((p) => Number.isFinite(p) && p > 0);
      if (prices.length > 0) price = Math.min(...prices);
    }
    const sessions = price > 0 ? Math.floor(amount / price) : 0;
    return { prepaidSessions: sessions, prepaidAmount: amount };
  }, [creditBalance, client, services]);




  // Apply selected statistic filter using the SAME predicates as the top counters
  // so the Session History list length matches the card numbers exactly.
  const filteredAppointments = useMemo(() => {
    const sorted = sortedAppointments as any[];
    // Base for "all" mirrors the Total counter (realSessions): includes upcoming
    // scheduled/confirmed and excludes past-scheduled orphans.
    const realSorted = sorted.filter(isRealSession);
    switch (statFilter) {
      // realSessions-based counters
      case "completed": return realSorted.filter(isDelivered);
      case "cancelled": return realSorted.filter(isCancelled);
      // payment-status counters run over the full appointment list (matches top cards)
      case "paid": return sorted.filter(isEffectivelyPaid);
      case "awaiting": return sorted.filter(isEffectivelyAwaiting);
      case "prepaid": {
        const ACTIVE = new Set(["scheduled", "confirmed", "reminder_sent"]);
        return sorted.filter((a: any) => a.payment_status === "paid_in_advance" && ACTIVE.has(a.status));
      }
      case "supervision": return [];
      default: return realSorted;
    }
  }, [sortedAppointments, statFilter, balanceComputation]);
  const shownAppointments = useMemo(() => (isChild ? byKind(filteredAppointments, kindFilter) : filteredAppointments), [isChild, filteredAppointments, kindFilter]);

  const filterLabelMap: Record<StatFilter, string> = {
    all: t("clientDetail.totalSessions"),
    completed: t("clientDetail.completedSessions"),
    paid: t("clientDetail.paidSessions"),
    awaiting: t("clientDetail.pendingPayments"),
    cancelled: t("clientDetail.cancelled"),
    prepaid: t("clientDetail.prepaidSessions"),
    supervision: t("clientDetail.supervisionSessions"),
  };

  if (isLoading) {
    return <AppLayout><div className="flex items-center justify-center h-64 text-muted-foreground">{t("clientDetail.loading")}</div></AppLayout>;
  }
  if (!client) {
    return <AppLayout><div className="text-center py-16 text-muted-foreground">{t("clientDetail.notFound")}</div></AppLayout>;
  }

  const openEdit = () => {
    setAcq({ source_id: (client as any).source_id ?? null, campaign_id: (client as any).campaign_id ?? null, referred_by_client_id: (client as any).referred_by_client_id ?? null, referred_by_name: (client as any).referred_by_name ?? null });
    setEditForm({
      name: client.name, phone: client.phone || "", email: client.email || "",
      notes: client.notes || "", telegram: (client as any).telegram || "",
      notification_preference: (client as any).notification_preference || "no_reminder",
      confirmation_required: (client as any).confirmation_required || false,
      pricing_mode: (client as any).pricing_mode || "fixed",
      base_price: (client as any).base_price != null ? String((client as any).base_price) : "",
      billing_address: (client as any).billing_address || "",
      billing_country: (client as any).billing_country || "",
      billing_tax_id: (client as any).billing_tax_id || "",
      billing_company_name: (client as any).billing_company_name || "",
      communication_language: (CLIENT_LANGUAGES as readonly string[]).includes((client as any).communication_language) ? (client as any).communication_language as ClientLanguage : "",
      flexible_session_price: !!(client as any).flexible_session_price,
      is_child: !!(client as any).is_child,
      date_of_birth: (client as any).date_of_birth || "",
    });
    setThirdPartyPayer(
      !!((client as any).billing_company_name || (client as any).billing_address || (client as any).billing_tax_id),
    );
    setEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editForm.name.trim()) return;
    if (!isValidOptionalEmail(editForm.email)) {
      setEditEmailError(t("errors.validation.invalidEmail"));
      return;
    }
    if (!editForm.communication_language) {
      toast({ title: t("clientLang.required"), variant: "destructive" });
      return;
    }
    if (editForm.is_child && !validDateOfBirth(editForm.date_of_birth, todayIso())) {
      toast({ title: childGuardianText(lang).dobInvalid, variant: "destructive" });
      return;
    }
    try {
      const oldBasePrice = (client as any).base_price;
      const newBasePrice = editForm.base_price ? Number(editForm.base_price) : null;
      const basePriceChanged = oldBasePrice !== newBasePrice && newBasePrice !== null;

      await updateClient.mutateAsync({
        id: client.id,
        name: editForm.name, phone: editForm.phone, email: editForm.email,
        notes: editForm.notes, telegram: editForm.telegram,
        notification_preference: editForm.notification_preference,
        confirmation_required: editForm.confirmation_required,
        pricing_mode: editForm.pricing_mode,
        base_price: newBasePrice,
        billing_address: editForm.billing_address || undefined,
        billing_country: editForm.billing_country || undefined,
        billing_tax_id: editForm.billing_tax_id || undefined,
        billing_company_name: editForm.billing_company_name || undefined,
        communication_language: editForm.communication_language || undefined,
        flexible_session_price: editForm.flexible_session_price,
        // the date of birth is kept when the mark is removed, so nothing is lost by an accidental click
        ...(CHILD_UI_ENABLED ? { is_child: editForm.is_child, date_of_birth: editForm.date_of_birth || null } : {}),
        ...acq,
      } as any);

      if (basePriceChanged) {
        await createPriceChange.mutateAsync({
          client_id: client.id,
          old_price: oldBasePrice ?? undefined,
          new_price: newBasePrice!,
          reason: "Base price updated",
          change_type: "base_price_change",
        });
      }

      setEditOpen(false);
      toast({ title: t("toast.clientUpdated") });
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteClient.mutateAsync(client.id);
      toast({ title: t("toast.clientDeleted") });
      navigate("/clients");
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleAddNote = async () => {
    if (!noteText.trim()) return;
    try {
      await createNote.mutateAsync({ client_id: client.id, content: noteText.trim() });
      setNoteText("");
      toast({ title: t("toast.noteAdded") });
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await uploadAttachment.mutateAsync({ file, clientId: client.id });
      toast({ title: t("toast.fileUploaded") });
    } catch (err: any) {
      toast({ title: t("toast.uploadFailed"), description: describeError(err.message), variant: "destructive" });
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const getSignedUrl = async (path: string) => {
    const { data, error } = await supabase.storage.from("client-attachments").createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) return "";
    return data.signedUrl;
  };

  const statusBadge = (status: string) => {
    const s = SESSION_STATUS_STYLES[status] || SESSION_STATUS_STYLES.scheduled;
    return <Badge className={cn("text-xs", s.color)}>{s.label}</Badge>;
  };


  const derivePaymentStatus = (apt: any): string => {
    if (apt.status === "cancelled" || apt.status === "no-show") {
      // Therapist may have chosen to bill the cancelled / missed session.
      // Respect the stored payment_status; otherwise N/A.
      if (
        apt.payment_status === "waiting_for_payment" ||
        apt.payment_status === "unpaid" ||
        apt.payment_status === "partially_paid" ||
        apt.payment_status === "paid_now" ||
        apt.payment_status === "paid_in_advance" ||
        apt.payment_status === "paid_from_prepayment"
      ) {
        return apt.payment_status;
      }
      return "not_applicable";
    }
    if (apt.status === "rescheduled") return "not_applicable";
    // Non-completed (planned/confirmed/reminder_sent) → not payable yet
    if (apt.status !== "completed") {
      const info = allocByApt[apt.id];
      const paid = info?.paid || 0;
      if (paid > 0) {
        // Pre-payment exists
        const price = Number(apt.price || 0);
        if (price > 0 && paid + 0.001 >= price) return "paid_in_advance";
        return "partially_paid";
      }
      return "not_applicable";
    }

    const price = Number(apt.price || 0);
    const info = allocByApt[apt.id];
    const paid = info?.paid || 0;
    if (paid <= 0 || price <= 0) {
      // Prepaid pool may auto-cover a fully-unpaid completed session.
      if (balanceComputation.autoCoveredApptIds.has(apt.id)) return "paid_from_prepayment";
      return apt.payment_status === "not_applicable" ? "waiting_for_payment" : (apt.payment_status || "waiting_for_payment");
    }
    if (paid + 0.001 >= price) {
      const aptDate = (apt.scheduled_at || "").slice(0, 10);
      if (info?.minDate && aptDate && info.minDate < aptDate) return "paid_in_advance";
      return "paid_now";
    }
    // Partially paid — but if the remaining gap is auto-covered from prepaid pool, treat as paid.
    if (balanceComputation.autoCoveredApptIds.has(apt.id)) return "paid_from_prepayment";
    return "partially_paid";
  };

  const paymentBadge = (apt: any) => {
    const status = derivePaymentStatus(apt);
    const s = PAYMENT_STATUS_STYLES[status] || PAYMENT_STATUS_STYLES.unpaid;
    return <Badge variant="outline" className={cn("text-xs", s.color)}>{s.label}</Badge>;
  };

  const initials = client.name.split(" ").map(n => n[0]).join("").toUpperCase();

  const renderSessionRow = (apt: any, opts?: { highlight?: boolean }) => {
    const notePreview = apt.notes ? (apt.notes.length > 80 ? apt.notes.slice(0, 80) + "…" : apt.notes) : null;
    const isNextUpcoming = opts?.highlight ?? apt.id === nextUpcomingId;
    const dimmed = apt.status === "cancelled" || apt.status === "no-show";
    const info = allocByApt[apt.id];
    const paid = info?.paid || 0;
    const price = Number(apt.price || 0);
    const partial = paid > 0 && paid + 0.001 < price;
    return (
      <div
        key={apt.id}
        role="button"
        tabIndex={0}
        onClick={() => { setSessionApt(apt); setSessionSheetOpen(true); }}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSessionApt(apt); setSessionSheetOpen(true); } }}
        className={cn(
          "p-3 rounded-lg border text-sm cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:ring-1 hover:ring-ring/20",
          isNextUpcoming ? "bg-primary/5 border-primary/30" :
          dimmed ? "bg-muted/30 border-border opacity-70" :
          "bg-muted/50 border-border"
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-medium text-foreground">
                {format(new Date(apt.scheduled_at), "MMM d, yyyy", { locale: dateLocale })}
              </p>
              <span className="text-xs text-muted-foreground">
                {formatScheduledTime(apt.scheduled_at, use12h)}
              </span>
              {isNextUpcoming && (
                <Badge className="text-[10px] px-1.5 py-0 bg-primary/15 text-primary border-0">
                  {t("ov.next")}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground truncate">
              {apt.services?.name ?? "—"} · {apt.duration_minutes} {t("common.min")}
              {isChild && !apt.group_session_id && (() => {
                const who = participantLabel(participantsOf(apt), childLinksById, (l) => relationText(childGuardianText(lang), l), childGuardianText(lang));
                return who ? <span className="font-medium text-foreground"> · {who}</span> : null;
              })()}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="font-semibold text-foreground">{cs}{price.toFixed(0)}</span>
            {partial && (
              <span className="text-[10px] text-muted-foreground">
                {cs}{paid.toFixed(0)} / {cs}{price.toFixed(0)}
              </span>
            )}
            <div className="flex gap-1 flex-wrap justify-end">
              {statusBadge(apt.status)}
              {paymentBadge(apt)}
            </div>
          </div>
        </div>
        {notePreview && (
          <p className="mt-2 pt-2 border-t border-border/50 text-xs text-muted-foreground italic">
            📝 {notePreview}
          </p>
        )}
      </div>
    );
  };

  // A child's Overview lists only meetings with the child alone; parent and joint ones live on the Parents tab.
  const overviewUpcoming = isChild ? byKind(upcomingSessions as any[], "client") : (upcomingSessions as any[]);
  const overviewRecent = (isChild ? byKind(pastSessions as any[], "client") : (pastSessions as any[])).filter(isRealSession);
  const { outstanding } = balanceComputation;
  const financeTiles = (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <div className="text-xs text-muted-foreground">{t("balance.totalPaid")}</div>
        <div className="text-lg font-semibold text-foreground break-words">{cs}{Number(paidAmount || 0).toFixed(2)}</div>
      </div>
      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <div className="text-xs text-muted-foreground">{t("balance.outstanding")}</div>
        <div className={cn("text-lg font-semibold break-words", outstanding > 0 ? "text-destructive" : "text-foreground")}>{cs}{outstanding.toFixed(2)}</div>
      </div>
      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <div className="text-xs text-muted-foreground">{t("balance.prepaid")}</div>
        <div className={cn("text-lg font-semibold break-words", prepaidAmount > 0 ? "text-success" : "text-foreground")}>{cs}{prepaidAmount.toFixed(2)}</div>
      </div>
      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <div className="text-xs text-muted-foreground">{t("clientDetail.pendingPayments")}</div>
        <div className={cn("text-lg font-semibold", awaitingSessions > 0 ? "text-warning" : "text-foreground")}>{awaitingSessions}</div>
      </div>
    </div>
  );

  const statCards = (
    <div className={cn("grid grid-cols-2 sm:grid-cols-3 gap-4", SUPERVISION_UI_ENABLED ? "lg:grid-cols-6" : "lg:grid-cols-5")}>
      {([
        { key: "all", value: totalSessions, label: t("clientDetail.totalSessions"), color: "text-foreground", border: "border-border" },
        { key: "prepaid", value: prepaidSessions, label: t("clientDetail.prepaidSessions"), color: prepaidSessions > 0 ? "text-success" : "text-muted-foreground", border: "border-success/30", sub: prepaidSessions > 0 ? `${cs}${prepaidAmount.toFixed(0)}` : undefined },
        { key: "paid", value: paidSessions, label: t("clientDetail.paidSessions"), color: "text-primary", border: "border-primary/30", icon: <CreditCard className="h-4 w-4 text-primary" />, sub: `${cs}${paidAmount.toFixed(0)}` },
        { key: "awaiting", value: awaitingSessions, label: t("clientDetail.pendingPayments"), color: "text-warning", border: "border-border" },
        { key: "cancelled", value: cancelledSessions, label: t("clientDetail.cancelled"), color: "text-destructive", border: "border-border" },
        { key: "supervision", value: supervisionCount, label: t("clientDetail.supervisionSessions"), color: "text-primary", border: "border-primary/20", icon: <ClipboardList className="h-4 w-4 text-primary" /> },
      ] as Array<{ key: StatFilter; value: number; label: string; color: string; border: string; icon?: any; sub?: string }>).filter((card) => SUPERVISION_UI_ENABLED || card.key !== "supervision").map((card) => {
        const active = statFilter === card.key;
        return (
          <button
            key={card.key}
            type="button"
            onClick={() => setFilter(card.key)}
            aria-pressed={active}
            className={cn(
              "bg-card rounded-xl border p-4 text-center transition-all hover:ring-2 hover:ring-ring/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              card.border,
              active && "ring-2 ring-primary border-primary shadow-sm"
            )}
          >
            <div className="flex items-center justify-center gap-1">
              {card.icon}
              <p className={cn("text-2xl font-bold", card.color)}>{card.value}</p>
            </div>
            <p className="text-xs text-muted-foreground">{card.label}</p>
            {card.sub && <p className="text-[10px] text-muted-foreground mt-0.5">{card.sub}</p>}
          </button>
        );
      })}
    </div>
  );

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* 1. Compact client header */}
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" aria-label={t("common.back")} onClick={() => navigate("/clients")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold text-foreground break-words">{client.name}</h1>
              {CHILD_UI_ENABLED && (client as any).is_child && (
                <Badge variant="outline" data-testid="child-badge">
                  {childGuardianText(lang).childBadge}
                  {ageOn((client as any).date_of_birth, todayIso()) != null && ` · ${childGuardianText(lang).age(ageOn((client as any).date_of_birth, todayIso())!)}`}
                </Badge>
              )}
              {client.status === "archived" && <Badge variant="secondary">{t("archive.badge")}</Badge>}
            </div>
            <div className="flex items-center gap-x-4 gap-y-1 flex-wrap text-sm text-muted-foreground mt-1">
              {client.phone && <span className="flex items-center gap-1.5 break-all"><Phone className="h-3.5 w-3.5 text-primary" />{client.phone}</span>}
              {client.email && <span className="flex items-center gap-1.5 break-all"><Mail className="h-3.5 w-3.5 text-primary" />{client.email}</span>}
              <span className="flex items-center gap-1.5">
                <span className="text-xs">{t("clientLang.label")}:</span>
                {(client as any).communication_language ? (
                  <Badge variant="secondary" className="text-xs">{t(`clientLang.option.${(client as any).communication_language}` as any)}</Badge>
                ) : (
                  <Badge variant="destructive" className="text-xs">{t("clientLang.notSelected")}</Badge>
                )}
              </span>
              <span className="flex items-center gap-1.5" data-testid="client-source">
                <span className="text-xs">{fxText("source")}:</span>
                <Badge variant="secondary" className="text-xs">{(clientSourcesList as any[]).find((x) => x.id === (client as any).source_id)?.name ?? fxText("s_unknown")}</Badge>
              </span>
              <span className="text-xs">{t("clientDetail.clientSince", { date: format(new Date(client.created_at), "MMM yyyy", { locale: dateLocale }) })}</span>
            </div>
          </div>
          {!isDemoMode && (
            <div className="flex items-center gap-2 shrink-0">
              <Button size="sm" onClick={openEdit}><Pencil className="h-3.5 w-3.5 mr-1" /> {t("common.edit")}</Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" aria-label={t("ov.more")}>
                    <MoreHorizontal className="h-4 w-4 mr-1" /> {t("ov.more")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {isAdmin && (
                    <DropdownMenuItem onSelect={() => setAuditOpen(true)}>
                      <ClipboardCheck className="h-4 w-4 mr-2" /> Full audit
                    </DropdownMenuItem>
                  )}
                  {client.status === "archived" ? (
                    <DropdownMenuItem onSelect={async () => {
                      try { await unarchiveClient.mutateAsync(client.id); toast({ title: t("archive.toast.unarchived") }); }
                      catch (e: any) { toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" }); }
                    }}>
                      <ArchiveRestore className="h-4 w-4 mr-2" /> {t("archive.action.unarchive")}
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onSelect={() => setArchiveOpen(true)}>
                      <Archive className="h-4 w-4 mr-2" /> {t("archive.action.archive")}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setDeleteOpen(true)}>
                    <Trash2 className="h-4 w-4 mr-2" /> {t("common.delete")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>

        {client.status === "archived" && (
          <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            {t("archive.banner.message")}
          </div>
        )}

        {/* 2. Compact financial summary */}
        {financeTiles}

        {/* 3. Tabs */}
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="space-y-6">
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="overview">{t("ov.tab.overview")}</TabsTrigger>
            <TabsTrigger value="sessions">{t("ov.tab.sessions")}</TabsTrigger>
            <TabsTrigger value="agreements">{t("ov.tab.agreements")}</TabsTrigger>
            <TabsTrigger value="finance">{t("ov.tab.finance")}</TabsTrigger>
            <TabsTrigger value="files">{t("ov.tab.files")}</TabsTrigger>
            {isChild && <TabsTrigger value="parents">{PT.tab}</TabsTrigger>}
          </TabsList>

          {/* ---------- Overview ---------- */}
          <TabsContent value="overview" className="space-y-6 mt-0">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                {/* Upcoming sessions */}
                <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-foreground flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-primary" /> {isChild ? PT.upcomingChild : t("ov.upcoming")}
                    </h3>
                    {overviewUpcoming.length > 3 && (
                      <Button variant="ghost" size="sm" onClick={() => setActiveTab("sessions")}>
                        {t("ov.viewAll")} <ChevronRight className="h-3.5 w-3.5 ml-1" />
                      </Button>
                    )}
                  </div>
                  {overviewUpcoming.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-2">{isChild ? PT.noUpcomingChild : t("ov.noUpcoming")}</p>
                  ) : (
                    <div className="space-y-2">
                      {overviewUpcoming.slice(0, 3).map((apt, i) => renderSessionRow(apt, { highlight: i === 0 }))}
                    </div>
                  )}
                </div>

                {/* Recent sessions */}
                <div className="bg-card rounded-xl border border-border p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-foreground flex items-center gap-2">
                      <History className="h-4 w-4 text-primary" /> {isChild ? PT.recentChild : t("ov.recent")}
                    </h3>
                    <Button variant="ghost" size="sm" onClick={() => setActiveTab("sessions")}>
                      {t("ov.viewAll")} <ChevronRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                  {overviewRecent.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-2">{isChild ? PT.noRecentChild : t("ov.noRecent")}</p>
                  ) : (
                    <div className="space-y-2">
                      {overviewRecent.slice(0, 5).map((apt) => renderSessionRow(apt, { highlight: false }))}
                    </div>
                  )}
                </div>

                {/* Client settings summary */}
                <div className="bg-card rounded-xl border border-border p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-foreground flex items-center gap-2">
                      <Bell className="h-4 w-4 text-primary" /> {t("ov.settings")}
                    </h3>
                    {!isDemoMode && (
                      <Button variant="ghost" size="sm" onClick={openEdit}>
                        <Pencil className="h-3.5 w-3.5 mr-1" /> {t("common.edit")}
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">{t("notification.channel")}</span>
                      <Badge variant="outline" className="text-xs">
                        {(client as any).notification_preference === "email_only" || (client as any).notification_preference === "email_and_telegram" ? t("notification.emailOnly") : t("notification.noReminder")}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">{t("notification.confirmationRequired")}</span>
                      <Badge variant="outline" className={cn("text-xs", (client as any).confirmation_required ? "text-primary" : "text-muted-foreground")}>
                        {(client as any).confirmation_required ? "✓" : "—"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">{t("pricing.mode")}</span>
                      <Badge variant="outline" className="text-xs">
                        {(client as any).flexible_session_price
                          ? t("pricing.flexible")
                          : (client as any).pricing_mode === "dynamic"
                            ? t("pricing.dynamic")
                            : t("pricing.fixed")}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">{t("pricing.currentBase")}</span>
                      <span className="font-semibold text-foreground">
                        {(client as any).flexible_session_price
                          ? t("pricing.flexibleBase")
                          : (client as any).base_price != null
                            ? `${cs}${Number((client as any).base_price).toFixed(0)}`
                            : t("pricing.notSet")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                {CHILD_UI_ENABLED && (client as any).is_child && <GuardiansCard clientId={id!} readOnly={isDemoMode} />}
                {!isDemoMode && <ClientNotesCard client={client as any} mode="preview" inlineEdit collapsible />}
                {!isDemoMode && <ClientAgreementsCard clientId={id!} clientEmail={(client as any).email ?? null} clientName={client.name} maxItems={1} />}
                {!isDemoMode && <LastSessionNotesCard clientId={id!} />}
              </div>
            </div>
          </TabsContent>

          {/* ---------- Sessions ---------- */}
          <TabsContent value="sessions" className="space-y-6 mt-0">
            {statCards}
            <div className="bg-card rounded-xl border border-border p-5 space-y-4 flex flex-col w-full">
              {(() => {
                const totalForFilter = statFilter === "supervision" ? (clientSupervisions as any[]).length : shownAppointments.length;
                const labelLower = (statFilter === "all" ? t("dashboard.sessions") : filterLabelMap[statFilter]).toLowerCase();
                const totalPages = Math.max(1, Math.ceil(totalForFilter / PAGE_SIZE));
                const safePage = Math.min(page, totalPages);
                const start = (safePage - 1) * PAGE_SIZE;
                const end = Math.min(start + PAGE_SIZE, totalForFilter);
                const shown = Math.max(end - start, 0);
                const countText = totalForFilter > PAGE_SIZE
                  ? t("clientDetail.resultCount", { shown: String(shown), total: String(totalForFilter), label: labelLower })
                  : t("clientDetail.resultCountSimple", { count: String(totalForFilter), label: labelLower });
                return (
                  <h3 className="font-semibold text-foreground flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-primary" /> {t("clientDetail.sessionHistory")}
                    <span className="text-xs text-muted-foreground ml-auto">{countText}</span>
                  </h3>
                );
              })()}

              {isChild && statFilter !== "supervision" && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={PT.tab}>
                  {(["all", "client", "guardians", "joint"] as KindFilter[]).map((k) => (
                    <Button key={k} size="sm" variant={kindFilter === k ? "default" : "outline"} className="h-7 text-xs"
                      onClick={() => { setKindFilter(k); setPage(1); }}>
                      {k === "all" ? PT.filterAll : k === "client" ? PT.filterChild : k === "guardians" ? PT.filterParents : PT.filterJoint}
                      {" · "}{byKind(filteredAppointments, k).length}
                    </Button>
                  ))}
                </div>
              )}

              {statFilter !== "all" && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2">
                  <span className="text-xs text-foreground">
                    {t("clientDetail.filterShowing", { filter: filterLabelMap[statFilter] })}
                  </span>
                  <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setFilter("all")}>
                    <X className="h-3 w-3 mr-1" /> {t("clientDetail.clearFilter")}
                  </Button>
                </div>
              )}

              {(() => {
                const isSup = statFilter === "supervision";
                const fullList: any[] = isSup ? (clientSupervisions as any[]) : shownAppointments;
                const total = fullList.length;
                const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
                const safePage = Math.min(page, totalPages);
                const start = (safePage - 1) * PAGE_SIZE;
                const pageItems = fullList.slice(start, start + PAGE_SIZE);

                if (!isSup && appointments.length === 0) {
                  return <p className="text-sm text-muted-foreground text-center py-8">{t("clientDetail.noSessions")}</p>;
                }
                if (total === 0) {
                  return <p className="text-sm text-muted-foreground text-center py-8">{t("clientDetail.noFilterResults")}</p>;
                }

                return (
                  <>
                    <div className="space-y-2">
                      {isSup
                        ? pageItems.map((sup: any) => (
                            <div key={sup.id} onClick={() => navigate("/supervision")}
                              className="flex items-center justify-between p-4 rounded-lg border border-border bg-muted/50 cursor-pointer hover:ring-2 hover:ring-ring/20">
                              <div className="flex items-center gap-3">
                                <ClipboardList className="h-4 w-4 text-primary" />
                                <div>
                                  <p className="text-sm font-medium text-foreground">{format(new Date(sup.supervision_date + "T00:00:00"), "MMM d, yyyy", { locale: dateLocale })}</p>
                                  <p className="text-xs text-muted-foreground">{(sup.imported_notes_snapshot || []).length} notes</p>
                                </div>
                              </div>
                              <span className="text-sm font-semibold text-foreground">{cs}{Number(sup.paid_amount).toFixed(0)}</span>
                            </div>
                          ))
                        : pageItems.map((apt: any) => renderSessionRow(apt))}
                    </div>

                    {totalPages > 1 && (
                      <div className="flex items-center justify-between pt-3 border-t border-border">
                        <span className="text-xs text-muted-foreground">
                          {t("clientDetail.pageOf", { page: String(safePage), total: String(totalPages) })}
                        </span>
                        <div className="flex gap-2">
                          <Button variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
                            {t("common.previous")}
                          </Button>
                          <Button variant="outline" size="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
                            {t("common.next")}
                          </Button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </TabsContent>

          {/* ---------- Parents (child clients only) ---------- */}
          {isChild && (
            <TabsContent value="parents" className="mt-0">
              <ParentsTab
                clientId={id!}
                appointments={appointments as any[]}
                links={childLinks}
                paidByApt={receiptsByMeeting(clientAllocs as any[], clientIncome as any[])}
                moneyLoading={aptsLoading || allocsLoading || incomeLoading}
                moneyError={aptsError || allocsError || incomeError}
                coveredIds={balanceComputation.autoCoveredApptIds}
                currency={cs}
                statusLabels={Object.fromEntries(Object.entries(SESSION_STATUS_STYLES).map(([k, v]) => [k, v.label]))}
                renderRow={(apt) => renderSessionRow(apt, { highlight: false })}
                readOnly={isDemoMode}
              />
            </TabsContent>
          )}

          {/* ---------- Agreements ---------- */}
          <TabsContent value="agreements" className="space-y-6 mt-0">
            {!isDemoMode
              ? <ClientAgreementsCard clientId={id!} clientEmail={(client as any).email ?? null} clientName={client.name} />
              : <p className="text-sm text-muted-foreground">{t("ov.tab.agreements")}</p>}
          </TabsContent>

          {/* ---------- Finance ---------- */}
          <TabsContent value="finance" className="space-y-6 mt-0">
            <div className="bg-card rounded-xl border border-border p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <CreditCard className="h-5 w-5 text-primary" />
                  <div>
                    <h3 className="font-semibold text-foreground">{t("balance.title")}</h3>
                    <p className="text-xs text-muted-foreground">{t("audit.movedHint")}</p>
                  </div>
                </div>
                <Button size="sm" asChild disabled={!id}>
                  <Link to={`/finances/payment-audit?client=${encodeURIComponent(id ?? "")}`}>
                    <ShieldCheck className="h-4 w-4 mr-1" /> {t("audit.openAuditForClient")}
                  </Link>
                </Button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                  <div className="text-xs text-muted-foreground">{t("balance.totalPaid")}</div>
                  <div className="text-base font-semibold text-foreground">{cs}{Number(paidAmount || 0).toFixed(2)}</div>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                  <div className="text-xs text-muted-foreground">{t("balance.outstanding")}</div>
                  <div className={cn("text-base font-semibold", outstanding > 0 ? "text-destructive" : "text-foreground")}>{cs}{outstanding.toFixed(2)}</div>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                  <div className="text-xs text-muted-foreground">{t("balance.prepaid")}</div>
                  <div className={cn("text-base font-semibold", prepaidAmount > 0 ? "text-success" : "text-foreground")}>{cs}{prepaidAmount.toFixed(2)}</div>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                  <div className="text-xs text-muted-foreground">{t("balance.totalUnpaid")}</div>
                  <div className={cn("text-base font-semibold", outstanding > 0 ? "text-destructive" : "text-foreground")}>{cs}{outstanding.toFixed(2)}</div>
                </div>
              </div>
            </div>

            {clientDebtData && clientDebtData.items?.length > 0 && (
              <div className="bg-card rounded-xl border border-warning/30 p-5 space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="font-semibold text-foreground">{t("clientDetail.outstandingDebt")}</h3>
                    <p className="text-xs text-muted-foreground">{t("clientDetail.outstandingDebtHint")}</p>
                  </div>
                  <div className="text-lg font-semibold text-destructive">{cs}{Number(clientDebtData.total).toFixed(2)}</div>
                </div>
                <div className="space-y-2">
                  {clientDebtData.items.map((d: any) => {
                    const apt = d.appointment;
                    const dateStr = apt?.scheduled_at
                      ? format(new Date(apt.scheduled_at), "MMM d, yyyy", { locale: dateLocale })
                      : "—";
                    return (
                      <div key={d.id} className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm">
                        <div>
                          <p className="font-medium text-foreground">{d.kind === "opening" ? clientImportCopy(lang).opening : apt?.service?.name ?? t("session.title")}</p>
                          <p className="text-xs text-muted-foreground">{dateStr}</p>
                        </div>
                        <div className="font-semibold text-destructive">{cs}{Number(d.amount).toFixed(2)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {priceHistory.length > 0 && (
              <div className="bg-card rounded-xl border border-border p-5 space-y-4">
                <h3 className="font-semibold text-foreground flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" /> {t("pricing.history")}
                </h3>
                <div className="space-y-2">
                  {priceHistory.map((ph: any) => (
                    <div key={ph.id} className="bg-muted/50 rounded-lg p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-foreground">
                          {ph.change_type === "session_override" ? t("pricing.sessionOverrideLabel") : t("pricing.basePriceChange")}
                        </span>
                        <span className="text-xs text-muted-foreground">{format(new Date(ph.created_at), "MMM d, yyyy", { locale: dateLocale })}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        {ph.old_price != null && <span className="text-muted-foreground line-through">{cs}{Number(ph.old_price).toFixed(0)}</span>}
                        <span className="text-foreground font-semibold">{cs}{Number(ph.new_price).toFixed(0)}</span>
                      </div>
                      {ph.reason && <p className="text-xs text-muted-foreground mt-1 italic">"{ph.reason}"</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {client && <PrepaidSessionsCard client={client} />}

            {SUPERVISION_UI_ENABLED && (
            <div className="bg-card rounded-xl border border-border p-5 space-y-4">
              <h3 className="font-semibold text-foreground flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-primary" /> {t("supervision.history")}
                <span className="text-xs text-muted-foreground ml-auto">{supervisionCount}</span>
              </h3>
              {clientSupervisions.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">{t("supervision.noSupervisions")}</p>
              ) : (
                <div className="space-y-2">
                  {clientSupervisions.map((sup: any) => (
                    <div key={sup.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border text-sm cursor-pointer hover:ring-1 hover:ring-ring/20" onClick={() => navigate("/supervision")}>
                      <div>
                        <p className="font-medium text-foreground">{format(new Date(sup.supervision_date + "T00:00:00"), "MMM d, yyyy", { locale: dateLocale })}</p>
                        <p className="text-xs text-muted-foreground">{(sup.imported_notes_snapshot || []).length} notes</p>
                      </div>
                      <span className="font-semibold text-foreground">{cs}{Number(sup.paid_amount).toFixed(0)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            )}
          </TabsContent>

          {/* ---------- Files ---------- */}
          <TabsContent value="files" className="space-y-6 mt-0">
            <div className="bg-card rounded-xl border border-border p-5 space-y-4">
              <h3 className="font-semibold text-foreground flex items-center gap-2"><Paperclip className="h-4 w-4 text-primary" /> {t("clientDetail.attachments")}</h3>
              {!isDemoMode && <>
                <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileUpload} />
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadAttachment.isPending}>
                  <Plus className="h-4 w-4 mr-1" /> {uploadAttachment.isPending ? t("clientDetail.uploading") : t("clientDetail.uploadFile")}
                </Button>
              </>}
              <div className="space-y-2">
                {(attachments as any[]).length === 0 && <p className="text-xs text-muted-foreground py-2">{t("clientDetail.noAttachments")}</p>}
                {(attachments as any[]).map((att: any) => (
                  <div key={att.id} className="flex items-center gap-3 p-2 rounded-lg bg-muted/50 group">
                    {att.file_type === "image" ? <Image className="h-4 w-4 text-primary shrink-0" /> : <FileText className="h-4 w-4 text-primary shrink-0" />}
                    <span className="text-sm text-foreground truncate flex-1">{att.file_name}</span>
                    <div className="flex gap-1">
                      <button aria-label={t("common.download")} onClick={async () => {
                        const url = await getSignedUrl(att.file_path);
                        if (url) window.open(url, "_blank");
                      }} className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground">
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      {!isDemoMode && <button aria-label={t("common.delete")} onClick={() => deleteAttachment.mutate({ id: att.id, filePath: att.file_path, clientId: client.id })} className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-3xl w-[calc(100vw-2rem)] max-h-[90vh] p-0 gap-0 flex flex-col overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b border-border shrink-0">
            <DialogTitle>{t("clientDetail.editClient")}</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-5 space-y-6">
            {/* 1. Client Profile */}
            <section className="space-y-4">
              <h4 className="text-sm font-semibold text-foreground">{fxText("contacts")}</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2 sm:col-span-2"><Label>{t("common.name")} *</Label><Input value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} /></div>
                {CHILD_UI_ENABLED && (
                  <div className="sm:col-span-2">
                    <ChildFields
                      idPrefix="edit-client"
                      value={{ is_child: editForm.is_child, date_of_birth: editForm.date_of_birth }}
                      note={editForm.is_child && !(client as any).is_child ? childGuardianText(lang).childRemindersOff : undefined}
                      onChange={(v) => setEditForm(f => ({
                        ...f, ...v,
                        // marking a client as a child switches email invitations off; the owner can switch them back on below
                        ...(v.is_child && !f.is_child ? { confirmation_required: false, notification_preference: "no_reminder" } : {}),
                      }))}
                    />
                  </div>
                )}
                <div className="space-y-2"><Label>{t("common.phone")}</Label><Input value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} /></div>
                <div className="space-y-2">
                  <Label>{t("common.email")}</Label>
                  <Input
                    type="email"
                    value={editForm.email}
                    aria-invalid={!!editEmailError}
                    onChange={e => { setEditForm(f => ({ ...f, email: e.target.value })); if (editEmailError) setEditEmailError(null); }}
                    onBlur={e => setEditEmailError(isValidOptionalEmail(e.target.value) ? null : t("errors.validation.invalidEmail"))}
                  />
                  {editEmailError && <p className="text-xs text-destructive">{editEmailError}</p>}
                </div>
                
              </div>
            </section>

            {/* 2. Client Location and Language */}
            <section className="border-t border-border pt-5 space-y-4">
              <h4 className="text-sm font-semibold text-foreground">{fxText("comm")}</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-1.5">
                  <Label htmlFor="client-country">{t("client.country")}</Label>
                  <Input
                    id="client-country"
                    value={editForm.billing_country}
                    onChange={e => setEditForm(f => ({ ...f, billing_country: e.target.value }))}
                    placeholder={t("client.countryPlaceholder")}
                  />
                </div>
                <ClientLanguageSelect
                  id="client-language"
                  value={editForm.communication_language}
                  onChange={(v) => setEditForm(f => ({ ...f, communication_language: v }))}
                  required
                />
              </div>
              <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
                <div className="min-w-0">
                  <Label htmlFor="email-invite">{t("notification.emailInviteLabel")}</Label>
                  <p className="text-xs text-muted-foreground mt-1">{t("notification.emailInviteDesc")}</p>
                  {!editForm.email.trim() && (
                    <p className="text-xs text-destructive mt-1">{t("notification.emailInviteRequiresEmail")}</p>
                  )}
                </div>
                <Switch
                  id="email-invite"
                  checked={editForm.confirmation_required && !!editForm.email.trim()}
                  disabled={!editForm.email.trim()}
                  onCheckedChange={v => setEditForm(f => ({
                    ...f,
                    confirmation_required: v,
                    notification_preference: v ? "email_only" : "no_reminder",
                  }))}
                />
              </div>
            </section>

            {/* 3. Where did the client hear about you? */}
            <section className="border-t border-border pt-5 space-y-4">
              <SourcePicker value={acq} onChange={setAcq} withReferral excludeClientId={client.id} title={fxText("heard")} />
            </section>

            {/* Special conditions: third-party payer and flexible price, collapsed with a summary */}
            <FxCollapsible className="border-t border-border pt-4" defaultOpen={false}>
              <FxCollapsibleTrigger data-testid="special-conditions" className="group flex w-full items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="text-sm font-semibold text-foreground">{fxText("special")}: <span className="font-normal text-muted-foreground" data-testid="special-summary">{[thirdPartyPayer ? fxText("payerShort") : "", editForm.flexible_session_price ? fxText("flexShort") : ""].filter(Boolean).join(", ") || fxText("none")}</span></span>
                <FxChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
              </FxCollapsibleTrigger>
              <FxCollapsibleContent className="space-y-4 pt-3">
              <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
                <div className="min-w-0">
                  <Label htmlFor="third-party-payer">{t("client.thirdPartyPayer")}</Label>
                  <p className="text-xs text-muted-foreground mt-1">{t("client.thirdPartyPayerDesc")}</p>
                </div>
                <Switch
                  id="third-party-payer"
                  checked={thirdPartyPayer}
                  onCheckedChange={setThirdPartyPayer}
                />
              </div>
              <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
                <div className="min-w-0">
                  <Label htmlFor="flexible-session-price">{t("flexPrice.toggle")}</Label>
                  <p className="text-xs text-muted-foreground mt-1">{t("flexPrice.toggleDesc")}</p>
                </div>
                <Switch
                  id="flexible-session-price"
                  checked={editForm.flexible_session_price}
                  onCheckedChange={(v) => setEditForm(f => ({ ...f, flexible_session_price: v }))}
                />
              </div>
              {thirdPartyPayer && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2"><Label>{t("client.billingCompany")} *</Label><Input value={editForm.billing_company_name} onChange={e => setEditForm(f => ({ ...f, billing_company_name: e.target.value }))} /></div>
                  <div className="space-y-2"><Label>{t("client.billingTaxId")}</Label><Input value={editForm.billing_tax_id} onChange={e => setEditForm(f => ({ ...f, billing_tax_id: e.target.value }))} /></div>
                  <div className="space-y-2 sm:col-span-2"><Label>{t("client.billingAddress")} *</Label><Input value={editForm.billing_address} onChange={e => setEditForm(f => ({ ...f, billing_address: e.target.value }))} /></div>
                </div>
              )}
              </FxCollapsibleContent>
            </FxCollapsible>

          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-6 py-4 border-t border-border bg-background shrink-0">
            <Button variant="outline" onClick={() => setEditOpen(false)} disabled={updateClient.isPending}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleSaveEdit} disabled={updateClient.isPending || !editForm.name.trim()}>
              {updateClient.isPending ? t("common.saving") : t("common.save")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog open={deleteOpen} onOpenChange={setDeleteOpen} onConfirm={handleDelete}
        title={t("clientDetail.deleteClient")} description={t("clients.deleteDesc")}
        loading={deleteClient.isPending} />

      {client && (
        <ArchiveClientDialog
          open={archiveOpen}
          onOpenChange={setArchiveOpen}
          clientId={client.id}
          clientName={client.name}
        />
      )}

      {isAdmin && client && (
        <ClientAuditDialog
          open={auditOpen}
          onOpenChange={setAuditOpen}
          clientId={client.id}
          currencySymbol={cs}
          ui={{
            totalSessions,
            completedSessions,
            cancelledSessions,
            prepaidSessions,
            awaitingSessions,
            paidSessions,
            supervisionSessions: supervisionCount,
            totalPaid: paidAmount,
          }}
        />
      )}

      <SessionDetailSheet
        appointment={sessionApt ? (appointments as any[]).find((a) => a.id === sessionApt.id) ?? sessionApt : null}
        open={sessionSheetOpen}
        onOpenChange={(o) => { setSessionSheetOpen(o); if (!o) setSessionApt(null); }}
        use12h={use12h}
      />

    </AppLayout>
  );
}
