import { MeetingDurationInput } from "@/components/MeetingDurationInput";
import { parseMeetingDuration, meetingEndTime, durationFromEnd, serviceMeetingDuration } from "@/lib/meetingDuration";
import { usePrepaidSummaries } from "@/hooks/usePrepaidSessions";
import { prepaidCopy, prepaidStatus } from "@/lib/prepaidSessions";
import { invalidatePrepaid } from "@/components/clients/PrepaidSessionsCard";
import { PaymentMethodPicker } from "@/components/payments/PaymentMethodPicker";
import { pmCopy } from "@/components/payments/paymentMethodsCopy";
import { AddPaymentDialog } from "@/components/payments/AddPaymentDialog";
import { completionRoute, meetingPaymentSummary, sessionPaymentView, meetingCardCopy, cancellationRule, cancelReasonLabel, effectiveNoticeHours, type CancelKind, reminderSavePatch } from "@/lib/meetingCard";
import { practiceClock } from "@/lib/calendarClock";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useDefaultPaymentMethodCode, storedMethodLabel } from "@/hooks/usePaymentMethods";
import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";

import { ClientPicker } from "@/components/ClientPicker";
import { FamilyParticipantsField } from "@/components/calendar/FamilyParticipantsField";
import { useGuardianLinks } from "@/hooks/useGuardians";
import { childGuardianText, relationText } from "@/i18n/childGuardianText";
import { CLIENT_ONLY, familyErrorCode, participantFields, participantLabel, participantNames, participantsFitClient, participantsOf, sameParticipants, type MeetingParticipants } from "@/lib/familyParticipants";
import { DateTimePicker, DatePicker } from "@/components/ui/date-time-picker";
import { format } from "date-fns";
import { useDateLocale } from "@/lib/dateLocale";
import { formatTime, formatScheduledTime } from "@/lib/timeFormat";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import {
  CheckCircle, XCircle, Ban, Clock, Pencil, Trash2, DollarSign, Repeat, Save, X, FileText, Bell, Send, Users, Check, MinusCircle, ChevronRight, ChevronDown, User, Tag, Calendar as CalendarIcon, CreditCard, Coins,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useLanguage } from "@/i18n/LanguageContext";
import { RepeatControl } from "@/components/calendar/RepeatControl";
import { repeatDayOf } from "@/lib/recurringSeries";
import { useCurrency } from "@/hooks/useCurrency";
import { useToast } from "@/hooks/use-toast";
import {
  useUpdateAppointment, useDeleteAppointment, useCompleteAppointment,
  useCancelAppointment, useClients, useServices,
  useDeleteRecurringAppointments, useEditRecurringAppointments, useConvertAppointmentToSeries,
  useProfile, useCreatePriceChange, useReopenAppointment,
  useClientCreditBalance, useCompleteFromPrepayment, useClientDebt, useAppointmentAllocations,
  useCompleteFlexiblePrice,

} from "@/hooks/useData";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useGroupAttendance, useUpdateAttendance, useGroup, useGroupMembers, useCompleteGroupSession, useGroupSessionPayments, useUpdateSupervisionParticipation } from "@/hooks/useGroups";
import { groupsText } from "@/i18n/groupsExtra";
import { PaymentEditDialog } from "@/components/PaymentEditDialog";
import { useSessionReceipts, useRemoveSessionReceipt } from "@/hooks/useSessionReceiptEdit";
import type { SessionReceiptRow } from "@/lib/sessionReceiptStore";
import { sessionReceiptText } from "@/i18n/sessionReceiptText";
import { FlexiblePriceCompleteDialog } from "@/components/FlexiblePriceCompleteDialog";
import { showsFlexibleLabel } from "@/lib/flexiblePrice";
import { SessionNotesDialog } from "@/components/SessionNotesDialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Checkbox } from "@/components/ui/checkbox";
import { clientChangeBlock, clientChangeBlockText, priceAfterServiceChange, recurringScopeAllowed, meetingEditCopy, type ClientChangeBlock } from "@/lib/meetingCard";
import { describeError } from "@/lib/errorMessages";
import { requestEmail } from "@/lib/emailOutcome";
import { emailFailureMessage } from "@/i18n/emailOutcomeText";

interface SessionDetailSheetProps {
  appointment: any | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  use12h?: boolean;
}

const DAY_KEYS = ["day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat", "day.sun"];

export function SessionDetailSheet({ appointment: apt, open, onOpenChange, use12h = false }: SessionDetailSheetProps) {
  const navigate = useNavigate();
  const { summaries: prepaidSummaries } = usePrepaidSummaries();
  const prepaidQc = useQueryClient();
  const [prepaidBusy, setPrepaidBusy] = useState(false);
  const goTo = (path: string) => { onOpenChange(false); setTimeout(() => navigate(path), 50); };

  const { t, lang } = useLanguage();
  const emailLocaleMap: Record<string, string> = { en: "en-US", fr: "fr-FR", pl: "pl-PL", uk: "uk-UA" };
  const emailLocale = emailLocaleMap[lang] || "en-US";
  const dateLocale = useDateLocale();
  const { symbol: cs } = useCurrency();
  const { toast } = useToast();
  const { data: clients = [] } = useClients();
  const { data: services = [] } = useServices();
  const { data: profile } = useProfile();
  const updateAppointment = useUpdateAppointment();
  const deleteAppointment = useDeleteAppointment();
  const completeAppointment = useCompleteAppointment();
  const completeFromPrepayment = useCompleteFromPrepayment();
  const cancelAppointment = useCancelAppointment();
  const deleteRecurring = useDeleteRecurringAppointments();
  const editRecurring = useEditRecurringAppointments();
  const convertToSeries = useConvertAppointmentToSeries();
  const reopenAppointment = useReopenAppointment();
  const completeFlexible = useCompleteFlexiblePrice();
  const [flexDialogOpen, setFlexDialogOpen] = useState(false);
  const { data: clientCredit = 0 } = useClientCreditBalance(apt?.client_id);
  const { data: existingAllocations = [] } = useAppointmentAllocations(apt?.id);
  // Receipts already recorded for a meeting that is not closed yet: each can be reopened and edited.
  const { data: sessionReceipts = [] } = useSessionReceipts(apt?.id, !!apt && ["scheduled", "confirmed", "reminder_sent"].includes(apt.status));
  const { data: clientDebtData } = useClientDebt(apt?.client_id);
  const clientDebt = Number(clientDebtData?.total ?? 0);

  // Previous session notes for this client (last completed session, excluding current one)
  const { data: previousNotes } = useQuery({
    queryKey: ["session_notes", "previous", apt?.client_id, apt?.id],
    enabled: !!apt?.client_id && !!apt?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("session_notes")
        .select("session_summary, has_homework, homework_text, transference, created_at, appointment_id")
        .eq("client_id", apt.client_id)
        .neq("appointment_id", apt.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  // Where the meeting came from: an online booking request linked to it, if any.
  const { data: fromBooking = false } = useQuery({
    queryKey: ["appointment-source", apt?.id],
    enabled: !!apt?.id && !apt?.group_session_id && !apt?.recurring_rule_id,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("session_booking_requests").select("id").eq("appointment_id", apt.id).limit(1);
      if (error) throw error;
      return (data ?? []).length > 0;
    },
  });
  const { data: recurringRule } = useQuery({
    queryKey: ["recurring-rule", apt?.recurring_rule_id],
    enabled: !!apt?.recurring_rule_id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("recurring_rules").select("days_of_week, interval_weeks").eq("id", apt.recurring_rule_id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  // Current appointment's saved notes (for edit)
  const { data: currentNotes } = useQuery({
    queryKey: ["session_notes", "current", apt?.id],
    enabled: !!apt?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("session_notes")
        .select("id, session_summary, has_homework, homework_text, transference, updated_at")
        .eq("appointment_id", apt.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });




  // Group attendance hooks — must be before any early return
  const groupSessionId = apt?.group_session_id
    ? ((apt as any).group_sessions?.id || apt.group_session_id)
    : undefined;
  const groupId = (apt as any)?.group_sessions?.group_id || undefined;
  const { data: groupAttendance = [], isLoading: groupAttendanceLoading } = useGroupAttendance(groupSessionId);
  const { data: groupData, isLoading: groupDataLoading } = useGroup(groupId);
  const { data: groupMembers = [] } = useGroupMembers(groupId);
  const { data: existingPayments = [] } = useGroupSessionPayments(groupSessionId);
  const updateAttendance = useUpdateAttendance();
  const updateSupervision = useUpdateSupervisionParticipation();
  const completeGroupSession = useCompleteGroupSession();
  const createPriceChange = useCreatePriceChange();

  const [mode, setMode] = useState<"view" | "edit" | "complete">("view");
  const [notes, setNotes] = useState("");
  const [notesDirty, setNotesDirty] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [recurDeleteOpen, setRecurDeleteOpen] = useState(false);
  const [recurEditScopeOpen, setRecurEditScopeOpen] = useState(false);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [paymentEditOpen, setPaymentEditOpen] = useState(false);
  const [receiptToRemove, setReceiptToRemove] = useState<SessionReceiptRow | null>(null);
  const removeReceipt = useRemoveSessionReceipt();
  const removeLock = useRef(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelKind, setCancelKind] = useState<CancelKind | null>(null);
  const [tab, setTab] = useState("session");
  useEffect(() => { setTab("session"); }, [apt?.id]);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [feeRecord, setFeeRecord] = useState(false);
  const completeLock = useRef(false);
  // Edit form: turning this one-off meeting into a repeating one (off until switched on).
  const [repeatOn, setRepeatOn] = useState(false);
  const [repeatInterval, setRepeatInterval] = useState(1);
  const [repeatDays, setRepeatDays] = useState<number[]>([1]);
  const [repeatEnd, setRepeatEnd] = useState("");
  const editSaveLock = useRef(false);
  useEffect(() => { setRepeatOn(false); }, [apt?.id]);
  useEffect(() => { setDetailsOpen(false); setNotesOpen(false); }, [apt?.id]);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [notesDialogOpen, setNotesDialogOpen] = useState(false);
  const [notesDialogAppointmentId, setNotesDialogAppointmentId] = useState<string | null>(null);
  const [notesDialogMode, setNotesDialogMode] = useState<"post-complete" | "edit">("post-complete");
  const qc = useQueryClient();
  const [editingNotes, setEditingNotes] = useState(false);
  const [draftSummary, setDraftSummary] = useState("");
  const [draftHasHomework, setDraftHasHomework] = useState(false);
  const [draftHomework, setDraftHomework] = useState("");
  const [draftTransference, setDraftTransference] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);



  // Edit form
  const [editFocus, setEditFocus] = useState<null | "client" | "service">(null);
  const [priceKept, setPriceKept] = useState(false);
  const [editForm, setEditForm] = useState({ client_id: "", service_id: "", date: "", time: "", duration_minutes: "60", notes: "", price: 0, days_of_week: [1] as number[], interval_weeks: 1, price_override_reason: "" });

  // CHILD-03: the people on this meeting. Written only when changed, so history is never replaced silently.
  const [editPart, setEditPart] = useState<MeetingParticipants>(CLIENT_ONLY);
  const { data: guardianLinks = [] } = useGuardianLinks();
  const CT = childGuardianText(lang);
  const guardianLinksById = useMemo(() => new Map(guardianLinks.map((l) => [l.id, l])), [guardianLinks]);
  useEffect(() => {
    // Only a deliberate move to another client drops the previous child's people; the saved ones are never reset here.
    if (!editForm.client_id || editForm.client_id === apt?.client_id) return;
    setEditPart((p) => (participantsFitClient(p, editForm.client_id, guardianLinks) ? p : CLIENT_ONLY));
  }, [editForm.client_id, apt?.client_id, guardianLinks]);
  const familyError = (e: any) => {
    const code = familyErrorCode(e);
    return code === "archived" ? CT.errParticipantArchived : code ? CT.errParticipants : describeError(e.message);
  };

  // Completion (group participant billing) form
  const defaultMethodCode = useDefaultPaymentMethodCode();
  const [paymentMethod, setPaymentMethod] = useState("cash");
  useEffect(() => { setPaymentMethod(defaultMethodCode); }, [apt?.id, defaultMethodCode]);
  const [groupPaymentState, setGroupPaymentState] = useState("paid_now");
  const [groupPaymentMethod, setGroupPaymentMethod] = useState("cash");

  useEffect(() => {
    if (apt) {
      setNotes(apt.notes || "");
      setNotesDirty(false);
      setMode("view");
    }
  }, [apt?.id, apt?.notes]);

  // Opened from the pencil beside Client or Service: put the cursor on that field.
  useEffect(() => {
    if (mode !== "edit" || !editFocus) return;
    const id = requestAnimationFrame(() => {
      const el = document.getElementById(editFocus === "client" ? "edit-meeting-client" : "edit-meeting-service");
      (editFocus === "client" ? el?.querySelector("button") : el)?.focus();
      el?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(id);
  }, [mode, editFocus]);

  // Group billing data — must be before early return
  const isGroupSession = !!apt?.group_session_id;
  const groupBillingData = useMemo(() => {
    if (!isGroupSession || !groupData || groupAttendance.length === 0) return [];
    const sessionPrice = Number(apt?.price || 0);
    return groupAttendance.map((att: any) => {
      const member = groupMembers.find((m: any) => m.client_id === att.client_id);
      const memberPrice = member?.price_per_session != null ? Number(member.price_per_session) : sessionPrice;
      const billable =
        (att.status === "attended" && groupData.bill_present) ||
        ((att.status === "absent" || att.status === "skipped") && groupData.bill_absent);
      return {
        clientId: att.client_id,
        clientName: att.clients?.name || "Unknown",
        attendanceStatus: att.status,
        billable: !!billable,
        amount: memberPrice,
      };
    });
  }, [isGroupSession, groupData, groupAttendance, groupMembers, apt?.price]);

  const groupBillingSummary = useMemo(() => {
    const total = groupBillingData.length;
    const billable = groupBillingData.filter(p => p.billable);
    const expectedAmount = billable.reduce((sum, p) => sum + p.amount, 0);
    return { total, billableCount: billable.length, expectedAmount };
  }, [groupBillingData]);


  if (!apt) return null;

  const STATUSES: Record<string, { label: string; color: string }> = {
    scheduled: { label: t("status.scheduled"), color: "bg-muted text-muted-foreground" },
    reminder_sent: { label: t("status.reminderSent"), color: "bg-accent text-accent-foreground" },
    confirmed: { label: t("status.confirmed"), color: "bg-primary/15 text-primary" },
    completed: { label: t("status.completed"), color: "bg-success/15 text-success" },
    cancelled: { label: t("status.cancelled"), color: "bg-destructive/15 text-destructive" },
    "no-show": { label: t("status.noShow"), color: "bg-warning/15 text-warning" },
  };

  const hasPrepayment = Number(clientCredit) > 0.001;
  const sessionPrice = Number(apt.price || 0);
  const prepaymentCovers = Math.min(Number(clientCredit), sessionPrice);
  const prepaymentRemainingAfter = Math.max(0, Number(clientCredit) - sessionPrice);

  // Income already allocated to THIS session (e.g. prepaid in advance for this slot).
  const alreadyAllocated = (existingAllocations ?? []).reduce(
    (s: number, r: any) => s + Number(r.allocated_amount || 0), 0
  );
  const fullyPreallocated = sessionPrice > 0 && alreadyAllocated + 0.001 >= sessionPrice;

  // When the session is already covered by an existing prepayment or by the
  // client's prepaid balance, the only valid completion outcome is "paid in
  // advance". Hide all other payment options so the user cannot accidentally
  // record a duplicate payment or leave it pending.
  const fullyCoveredByPrepayment =
    !isGroupSession && (fullyPreallocated || (hasPrepayment && prepaymentCovers >= sessionPrice - 0.001));

  const PAYMENT_STATUSES = [
    { value: "paid_now", label: t("payment.paidNow"), description: t("payment.paidNowDesc") },
    { value: "waiting_for_payment", label: t("payment.waitingForPayment"), description: t("payment.waitingForPaymentDesc") },
  ];

  const priceStr = `${cs}${sessionPrice.toFixed(2)}`;
  const PM = pmCopy(lang);
  const MC = meetingCardCopy(lang);

  const PAYMENT_STATUS_STYLES: Record<string, { label: string; color: string }> = {
    unpaid: { label: t("payment.unpaid"), color: "text-destructive" },
    waiting_for_payment: { label: t("payment.waiting"), color: "text-warning" },
    paid_now: { label: t("payment.paid"), color: "text-success" },
    paid_in_advance: { label: t("payment.paidAdvance"), color: "text-success" },
    paid_from_prepayment: { label: t("payment.paidFromPrepaymentShort"), color: "text-success" },
    partially_paid_from_prepayment: { label: t("payment.partiallyPaidFromPrepayment"), color: "text-warning" },
    partially_paid: { label: t("payment.partiallyPaid"), color: "text-warning" },
    not_applicable: { label: t("payment.na"), color: "text-muted-foreground" },
  };


  const statusInfo = STATUSES[apt.status] || STATUSES.scheduled;
  const fmtTime = (dateStr: string) => formatScheduledTime(dateStr, use12h);
  const isActive = apt.status === "scheduled" || apt.status === "confirmed" || apt.status === "reminder_sent";
  // If a scheduled/active session is still marked "unpaid" but the client has
  // enough prepaid balance (or an existing allocation) to cover it, display it
  // as "Paid in advance" so the badge matches the prepayment banner shown
  // right below (avoids the "Unpaid + Prepayment balance covers 1 session"
  // contradiction on the sheet).
  const displayPaymentStatus =
    isActive && (apt.payment_status === "unpaid" || apt.payment_status === "waiting_for_payment") && fullyCoveredByPrepayment
      ? "paid_in_advance"
      : apt.payment_status;
  const payInfo = PAYMENT_STATUS_STYLES[displayPaymentStatus] || PAYMENT_STATUS_STYLES.unpaid;

  const CONFIRMATION_STYLES: Record<string, { label: string; color: string }> = {
    pending: { label: t("confirmation.pending"), color: "text-warning" },
    confirmed: { label: t("confirmation.confirmed"), color: "text-success" },
    not_required: { label: t("confirmation.notRequired"), color: "text-muted-foreground" },
  };
  const confirmInfo = CONFIRMATION_STYLES[apt.confirmation_status] || CONFIRMATION_STYLES.not_required;

  // Group session detection (isGroupSession already declared above early return)
  const groupName = (apt as any).group_sessions?.groups?.name;

  // Determine if client requires confirmation
  const client = clients.find(c => c.id === apt.client_id);
  const PP = prepaidCopy(lang);
  const prepaidMode = !!(client as any)?.prepaid_sessions_mode && !apt.group_session_id;
  const prepaidLeft = prepaidSummaries.get(apt.client_id ?? "")?.balance ?? 0;
  const completeFromPrepaidSessions = async () => {
    if (prepaidBusy) return;
    setPrepaidBusy(true);
    try {
      if (notesDirty) await updateAppointment.mutateAsync({ id: apt.id, notes } as any);
      const { data, error } = await (supabase as any).rpc("complete_with_prepaid_session", { p_appointment_id: apt.id });
      if (error) throw error;
      const left = Number(data ?? 0);
      const status = prepaidStatus(left, true);
      toast({
        title: PP.left.replace("{n}", String(left)),
        description: status === "low" ? PP.low : status === "empty" ? PP.empty : undefined,
        variant: status === "empty" ? "destructive" : undefined,
      });
      invalidatePrepaid(prepaidQc);
      onOpenChange(false);
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      toast({ title: msg.includes("no_prepaid_sessions") ? PP.noneLeft : describeError(e), variant: "destructive" });
      invalidatePrepaid(prepaidQc);
    } finally {
      setPrepaidBusy(false);
    }
  };
  const flexibleEnabled = !isGroupSession && !!(client as any)?.flexible_session_price;
  const flexApplied = !!(apt as any).flex_price_applied;
  const flexStandardPrice = Number((apt as any).standard_price ?? apt.price ?? 0);
  const clientRequiresConfirmation = !isGroupSession && client?.confirmation_required === true;
  const clientWantsEmail = !isGroupSession && ["email_only", "email_and_telegram"].includes(client?.notification_preference || "");
  const showConfirmationState = !isGroupSession && (clientRequiresConfirmation || (apt.confirmation_status && apt.confirmation_status !== "not_required"));
  const canSendReminder = !isGroupSession && isActive && clientWantsEmail && (
    clientRequiresConfirmation ? apt.confirmation_status !== "confirmed" : true
  );

  const handleSendReminder = async () => {
    if (!client?.email) {
      toast({ title: t("confirmation.noEmail"), variant: "destructive" });
      return;
    }
    setSendingReminder(true);
    try {
      const scheduledDate = new Date(apt.scheduled_at);
      const specialistName = (profile as any)?.full_name || (profile as any)?.business_name || "your specialist";

      // Generate confirmation URL if needed
      let confirmationUrl: string | undefined;
      let askedToConfirm = false;
      if (clientRequiresConfirmation && apt.confirmation_status !== "confirmed") {
        const { data: confirmation, error: confError } = await supabase
          .from("session_confirmations")
          .insert({ appointment_id: apt.id })
          .select("token")
          .single();
        if (!confError && confirmation) {
          // Always use the published app URL for confirmation links so emails
          // sent from the preview environment still resolve to a public,
          // unauthenticated page that the client can open.
          const origin = window.location.origin;
          const isPreview = /lovable(project)?\.app|lovableproject\.com|localhost/i.test(origin);
          const appUrl = isPreview ? "https://solo-bizz-app.lovable.app" : origin;
          confirmationUrl = `${appUrl}/confirm-session?token=${confirmation.token}`;
        }
        askedToConfirm = true;
      }

      // One key per click, so a repeated request cannot become a second message.
      const result = await requestEmail("send-session-reminder-email", {
        nonce: crypto.randomUUID(),
        appointmentId: apt.id,
        clientName: client.name,
        specialistName,
        sessionDate: scheduledDate.toLocaleDateString(emailLocale, {
          weekday: "long", year: "numeric", month: "long", day: "numeric",
        }),
        sessionTime: scheduledDate.toLocaleTimeString(emailLocale, {
          hour: "2-digit", minute: "2-digit",
        }),
        confirmationUrl,
        language: lang,
      });
      const patch = reminderSavePatch(result.ok, askedToConfirm);
      if (result.ok === false || !patch) {
        // Nothing is marked as sent or awaiting confirmation when the email did not go out.
        toast({ title: t("confirmation.reminderFailed"), description: result.ok === false ? emailFailureMessage(lang, result.code, "retry") : undefined, variant: "destructive" });
        return;
      }
      toast({ title: t("confirmation.reminderSent") });
      try {
        await updateAppointment.mutateAsync({ id: apt.id, ...patch } as any);
      } catch (e: any) {
        // The reminder went out; only the meeting status could not be saved.
        toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: t("confirmation.reminderFailed"), description: describeError(e.message), variant: "destructive" });
    } finally {
      setSendingReminder(false);
    }
  };

  const handleSaveNotes = async () => {
    try {
      await updateAppointment.mutateAsync({ id: apt.id, notes });
      setNotesDirty(false);
      toast({ title: t("session.notesSaved") });
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const openEdit = async (focus?: "client" | "service") => {
    setEditFocus(focus === "client" || focus === "service" ? focus : null);
    setPriceKept(false);
    const d = new Date(apt.scheduled_at);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const hh = String(d.getUTCHours()).padStart(2, "0");
    const min = String(d.getUTCMinutes()).padStart(2, "0");
    let days_of_week = [1];
    let interval_weeks = 1;
    if (apt.recurring_rule_id) {
      const { data: rule } = await supabase.from("recurring_rules").select("days_of_week, interval_weeks").eq("id", apt.recurring_rule_id).single();
      if (rule) {
        days_of_week = rule.days_of_week || [1];
        interval_weeks = rule.interval_weeks || 1;
      }
    }
    setEditForm({
      client_id: apt.client_id, service_id: apt.service_id,
      date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}`,
      duration_minutes: String(apt.duration_minutes),
      notes: apt.notes || "", price: Number(apt.price),
      days_of_week, interval_weeks,
      price_override_reason: (apt as any).price_override_reason || "",
    });
    // Same defaults as Create: off, weekly, the meeting's own weekday, no end date.
    setEditPart(participantsOf(apt));
    setRepeatOn(false); setRepeatInterval(1); setRepeatEnd("");
    setRepeatDays([repeatDayOf(`${yyyy}-${mm}-${dd}`)]);
    setMode("edit");
  };

  const handleSaveEdit = async () => {
    if (parseMeetingDuration(editForm.duration_minutes) === null) {
      toast({ title: t("common.error"), description: t("errors.validation.required"), variant: "destructive" });
      return;
    }
    if (clientChanged) {
      // Money, notes and participants never follow a meeting to another client.
      const block = clientLock ?? (await linkedRecordsBlock());
      if (block) {
        toast({ title: t("common.error"), description: clientChangeBlockText(block, ME), variant: "destructive" });
        return;
      }
    }
    if (apt.recurring_rule_id) {
      setRecurEditScopeOpen(true);
      return;
    }
    const canRepeat = !apt.group_session_id && (apt.status === "scheduled" || apt.status === "confirmed" || apt.status === "reminder_sent");
    if (repeatOn && canRepeat) {
      if (editSaveLock.current) return;
      editSaveLock.current = true;
      try {
        // Other edits are saved the usual way first; an untouched form writes nothing to the meeting.
        const untouched = editForm.client_id === apt.client_id && editForm.service_id === apt.service_id
          && new Date(`${editForm.date}T${editForm.time}:00Z`).getTime() === new Date(apt.scheduled_at).getTime()
          && Number(editForm.duration_minutes) === Number(apt.duration_minutes)
          && editForm.price === Number(apt.price) && (editForm.notes || "") === (apt.notes || "")
          && !participantsChanged();
        if (!untouched) await saveSingleEdit();
        const result = await convertToSeries.mutateAsync({
          appointmentId: apt.id,
          rule: {
            client_id: editForm.client_id, service_id: editForm.service_id,
            time: editForm.time, duration_minutes: Number(editForm.duration_minutes),
            price: editForm.price,
            ...participantFields(editPart),
            recurrence_type: "weekly", interval_weeks: repeatInterval,
            days_of_week: repeatDays.length > 0 ? repeatDays : [repeatDayOf(editForm.date)],
            start_date: editForm.date, end_date: repeatEnd || undefined,
          },
        });
        setRepeatOn(false);
        setMode("view");
        if (result.alreadySeries) toast({ title: t("toast.appointmentUpdated") });
        else toast({ title: t("recurring.seriesCreated"), description: t("recurring.seriesCreatedDesc", { count: result.count }) });
      } catch (e: any) {
        toast({ title: t("common.error"), description: familyError(e), variant: "destructive" });
      } finally {
        editSaveLock.current = false;
      }
      return;
    }
    try {
      await saveSingleEdit();
      setMode("view");
      toast({ title: t("toast.appointmentUpdated") });
    } catch (e: any) {
      toast({ title: t("common.error"), description: familyError(e), variant: "destructive" });
    }
  };

  /** Fresh check at save time for records tied to this meeting that the card has not loaded. */
  const linkedRecordsBlock = async (): Promise<ClientChangeBlock | null> => {
    const count = async (table: string) => {
      const { count: n, error } = await (supabase as any).from(table).select("id", { count: "exact", head: true }).eq("appointment_id", apt.id);
      if (error) throw error;
      return Number(n || 0);
    };
    try {
      const [income, alloc, invoices, ledger, notes, clientNotes] = await Promise.all(
        ["income", "income_session_allocations", "invoices", "session_prepayment_ledger", "session_notes", "client_notes"].map(count));
      if (income + alloc + invoices + ledger > 0) return "payment";
      if (notes + clientNotes > 0) return "notes";
      return null;
    } catch {
      return "payment"; // could not verify: refuse rather than risk moving money
    }
  };

  /** True when the owner changed the people, or moved the meeting to another client. */
  const participantsChanged = () => editForm.client_id !== apt.client_id || !sameParticipants(editPart, participantsOf(apt));
  const changedParticipantFields = () => (participantsChanged() ? participantFields(editPart, true) : {});

  /** The ordinary edit of one meeting (unchanged): fields, then the price-change record. */
  const saveSingleEdit = async () => {
    {
      const service = services.find(s => s.id === editForm.service_id);
      const priceChanged = editForm.price !== Number(apt.price);
      const overrideReason = priceChanged ? editForm.price_override_reason : (apt as any).price_override_reason;

      await updateAppointment.mutateAsync({
        id: apt.id, client_id: editForm.client_id, service_id: editForm.service_id,
        scheduled_at: `${editForm.date}T${editForm.time}:00Z`,
        duration_minutes: Number(editForm.duration_minutes),
        price: editForm.price, notes: editForm.notes || undefined,
        price_override_reason: overrideReason || undefined,
        ...changedParticipantFields(),
      });

      if (priceChanged) {
        await createPriceChange.mutateAsync({
          client_id: editForm.client_id || apt.client_id,
          appointment_id: apt.id,
          old_price: Number(apt.price),
          new_price: editForm.price,
          reason: editForm.price_override_reason || undefined,
          change_type: "session_override",
        });
      }
    }
  };

  const handleRecurringEdit = async (scope: "this" | "following" | "all") => {
    if (!recurringScopeAllowed(scope, clientChanged)) return;
    try {
      const service = services.find(s => s.id === editForm.service_id);
      const newScheduled = new Date(`${editForm.date}T${editForm.time}:00Z`);
      const oldScheduled = new Date(apt.scheduled_at);
      const deltaMs = newScheduled.getTime() - oldScheduled.getTime();

      if (scope === "this") {
        await updateAppointment.mutateAsync({
          id: apt.id, client_id: editForm.client_id, service_id: editForm.service_id,
          scheduled_at: newScheduled.toISOString(),
          duration_minutes: Number(editForm.duration_minutes),
          price: editForm.price, notes: editForm.notes || undefined,
          ...changedParticipantFields(),
        });
      } else {
        await editRecurring.mutateAsync({
          ruleId: apt.recurring_rule_id, scope, appointmentId: apt.id,
          updates: {
            client_id: editForm.client_id, service_id: editForm.service_id,
            ...(Number(editForm.duration_minutes) !== Number(apt.duration_minutes) ? { duration_minutes: Number(editForm.duration_minutes) } : {}),
            price: editForm.price, notes: editForm.notes || undefined,
            ...changedParticipantFields(),
          },
          deltaMs: deltaMs !== 0 ? deltaMs : undefined,
          recurrenceUpdates: {
            days_of_week: editForm.days_of_week,
            interval_weeks: editForm.interval_weeks,
          },
        });
      }
      setRecurEditScopeOpen(false);
      setMode("view");
      toast({ title: t("toast.appointmentUpdated") });
    } catch (e: any) {
      toast({ title: t("common.error"), description: familyError(e), variant: "destructive" });
    }
  };

  const openComplete = () => {
    setGroupPaymentState("paid_now");
    setGroupPaymentMethod(defaultMethodCode);
    setMode("complete");
  };

  /** Detailed group completion (participant billing): the existing paid / awaiting choice for the whole group. */
  const handleComplete = async () => {
    if (!isGroupSession || !groupSessionId || !groupId) return;
    try {
      if (notesDirty) await updateAppointment.mutateAsync({ id: apt.id, notes });
      await completeGroupSession.mutateAsync({
        appointmentId: apt.id,
        groupId,
        groupSessionId,
        participants: groupBillingData.map(p => ({
          clientId: p.clientId,
          attendanceStatus: p.attendanceStatus,
          billable: p.billable,
          amount: p.amount,
        })),
        paymentState: groupPaymentState,
        paymentMethod: groupPaymentMethod,
      });
      qc.invalidateQueries({ queryKey: ["group-session-payments", groupSessionId] });
      toast({ title: t("groups.sessionCompleted") });
      setMode("view");
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  /**
   * One-click completion for GROUP sessions — mirrors the single-session
   * action bar: same labels, same immediate save, same toast.
   */
  const handleGroupQuickComplete = async (state: string) => {
    if (completeGroupSession.isPending) return;
    if (!isActive || !groupSessionId || !groupId) return;
    if (groupAttendanceLoading || groupDataLoading || groupBillingData.length === 0) {
      toast({
        title: t("common.error"),
        description: t("groups.participantsNotLoaded"),
        variant: "destructive",
      });
      return;
    }
    try {
      await completeGroupSession.mutateAsync({
        appointmentId: apt.id,
        groupId,
        groupSessionId,
        participants: groupBillingData.map(p => ({
          clientId: p.clientId,
          attendanceStatus: p.attendanceStatus,
          billable: p.billable,
          amount: p.amount,
        })),
        paymentState: state,
        paymentMethod: groupPaymentMethod,
      });
      qc.invalidateQueries({ queryKey: ["group-session-payments", groupSessionId] });
      // The card closes after a successful completion, so the outcome is said once, here.
      toast(state === "waiting_for_payment"
        ? { title: groupBillingSummary.expectedAmount > 0.001 ? MC.completedAwaiting.replace("{amount}", `${cs}${groupBillingSummary.expectedAmount.toFixed(2)}`) : MC.completedCovered }
        : { title: MC.completedTitle, description: t("toast.sessionCompletedIncome", { symbol: cs, amount: groupBillingSummary.expectedAmount.toFixed(2) }) });
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  /**
   * Close the meeting. Never records a new payment: `choice` is the outcome of
   * completionRoute, so money already received is applied by the existing
   * rules and anything else stays outstanding for a separate payment action.
   */
  const handleQuickComplete = async (choice: "already_paid" | "paid_from_prepayment" | "waiting_for_payment") => {
    if (completeAppointment.isPending || completeFromPrepayment.isPending || completeFlexible.isPending) return;
    // Flexible price: the therapist confirms the amount taken from the prepaid balance.
    if (flexibleEnabled && choice === "paid_from_prepayment") {
      setFlexDialogOpen(true);
      return;
    }
    try {
      if (notesDirty) await updateAppointment.mutateAsync({ id: apt.id, notes });
      if (choice === "paid_from_prepayment") {
        await completeFromPrepayment.mutateAsync({
          appointmentId: apt.id, clientId: apt.client_id, price: sessionPrice,
        });
      } else {
        await completeAppointment.mutateAsync({
          appointmentId: apt.id, clientId: apt.client_id,
          price: sessionPrice, paymentMethod, paymentStatus: choice,
        });
      }
      // The card closes after a successful completion, so the outcome is said once, here.
      // Any available prepayment is deducted by the existing completion rule; only the rest is expected.
      const expected = Math.max(sessionPrice - Math.min(Math.max(Number(clientCredit), alreadyAllocated, 0), sessionPrice), 0);
      toast(choice === "waiting_for_payment"
        ? { title: expected > 0.001 ? MC.completedAwaiting.replace("{amount}", `${cs}${expected.toFixed(2)}`) : MC.completedCovered }
        : { title: MC.completedTitle, description: choice === "paid_from_prepayment"
            ? t("toast.sessionCompletedFromPrepayment", { symbol: cs, amount: sessionPrice.toFixed(2) })
            : t("toast.sessionAlreadyPaid", { symbol: cs, amount: alreadyAllocated.toFixed(2) }) });
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleFlexibleConfirm = async ({ actualAmount, paymentDate: payDate, source }: {
    actualAmount: number; paymentDate: string; source: "new_payment" | "prepaid_balance";
  }) => {
    try {
      if (notesDirty) await updateAppointment.mutateAsync({ id: apt.id, notes });
      await completeFlexible.mutateAsync({
        appointmentId: apt.id,
        clientId: apt.client_id,
        standardPrice: sessionPrice,
        actualAmount,
        paymentDate: payDate,
        source,
      });
      setFlexDialogOpen(false);
      onOpenChange(false);
      toast({
        title: t("toast.appointmentCompleted"),
        description: `${t("flexPrice.actualReceived")}: ${cs}${actualAmount.toFixed(2)}`,
      });
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleStatusChange = async (status: "confirmed" | "cancelled" | "no-show", waiveFee = false, reason?: string) => {
    try {
      if (notesDirty) await updateAppointment.mutateAsync({ id: apt.id, notes });
      if (status === "cancelled" || status === "no-show") {
        await cancelAppointment.mutateAsync({
          id: apt.id, status,
          clientId: apt.client_id,
          price: Number(apt.price),
          chargeFee: !waiveFee,
          cancellationReason: reason,
        });
      } else {
        await updateAppointment.mutateAsync({ id: apt.id, status });
      }
      toast({ title: t("toast.statusUpdated", { status: STATUSES[status]?.label || status }) });
      setCancelOpen(false);
      setCancelKind(null);
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };


  const handleDelete = async () => {
    try {
      await deleteAppointment.mutateAsync(apt.id);
      toast({ title: t("toast.appointmentDeleted") });
      setDeleteOpen(false);
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleRecurringDelete = async (scope: "this" | "following" | "all") => {
    try {
      if (!apt.recurring_rule_id) {
        toast({ title: t("common.error"), description: t("recurring.err.missingRule"), variant: "destructive" });
        return;
      }
      const result = await deleteRecurring.mutateAsync({ ruleId: apt.recurring_rule_id, scope, appointmentId: apt.id });
      if (result.protected > 0 && scope === "following") {
        toast({
          title: t("recurring.partialDeleted.title"),
          description: describeError(t("recurring.partialDeleted.desc", { deleted: String(result.deleted), protected: String(result.protected) })),
        });
      } else {
        toast({ title: t("toast.appointmentDeleted") });
      }
      setRecurDeleteOpen(false);
      onOpenChange(false);
    } catch (e: any) {
      const code = e?.code as string | undefined;
      let description = e?.message || String(e);
      if (code === "appointment_protected") description = t("recurring.err.appointmentProtected");
      else if (code === "series_has_protected") description = t("recurring.err.seriesProtected");
      else if (code === "all_following_protected") description = t("recurring.err.allFollowingProtected");
      else if (code === "no_appointments") description = t("recurring.err.noAppointments");
      else if (code === "missing_rule_id") description = t("recurring.err.missingRule");
      toast({ title: t("common.error"), description, variant: "destructive" });
    }
  };


  const route = completionRoute({
    isGroup: isGroupSession,
    prepaidSessionsMode: prepaidMode,
    prepaidSessionsLeft: prepaidLeft,
    price: sessionPrice,
    alreadyAllocated,
    creditBalance: Number(clientCredit),
  });
  const pay = meetingPaymentSummary({
    status: apt.status, paymentStatus: apt.payment_status, price: sessionPrice, allocated: alreadyAllocated,
  });
  const ME = meetingEditCopy(lang);
  const hasLinkedPayment = pay.paid > 0 || (existingAllocations ?? []).some((r: any) => Number(r.allocated_amount || 0) > 0);
  const clientLock = clientChangeBlock({ isGroup: isGroupSession, status: apt.status, hasPayment: hasLinkedPayment, hasNotes: !!currentNotes });
  const clientChanged = mode === "edit" && editForm.client_id !== apt.client_id;
  const view = sessionPaymentView({
    status: apt.status, paymentStatus: apt.payment_status, price: sessionPrice, allocated: alreadyAllocated,
    creditBalance: Number(clientCredit), route,
  });
  const money = (n: number) => `${cs}${Number(n || 0).toFixed(2)}`;
  const cancelledLike = apt.status === "cancelled" || apt.status === "no-show";
  // The amount is confirmed in its own step for flexible prices, so no exact deduction is promised here.
  const flexCredit = flexibleEnabled && (view.kind === "scheduled_credit_full" || view.kind === "scheduled_credit_partial");
  const lead: { label: string; amount?: number; tone?: string; sub?: string; subBox?: boolean } = (() => {
    switch (view.kind) {
      case "no_charge": return { label: cancelledLike ? MC.noChargeCancelled : MC.noCharge };
      case "scheduled_price": return { label: MC.priceThis, amount: view.price, sub: MC.notDueYet };
      case "scheduled_allocated": return { label: t("payment.paidAdvance"), amount: view.price, tone: "text-success", sub: MC.noSecondDebit };
      case "scheduled_credit_full": return { label: MC.priceThis, amount: view.price, subBox: true,
        sub: flexCredit ? `${MC.creditAvailable}: ${money(Number(clientCredit))}`
          : MC.creditWillCover.replace("{amount}", money(view.fromCredit)).replace("{left}", money(view.creditAfter)) };
      case "scheduled_credit_partial": return { label: MC.priceThis, amount: view.price, subBox: true,
        sub: flexCredit ? `${MC.creditAvailable}: ${money(Number(clientCredit))}`
          : MC.creditPartial.replace("{amount}", money(view.fromCredit)).replace("{due}", money(view.due)) };
      case "scheduled_prepaid_session": return { label: MC.priceThis, amount: view.price, subBox: true, sub: PP.left.replace("{n}", String(prepaidLeft)) };
      case "partial": return { label: MC.dueThis, amount: view.due, tone: "text-destructive", sub: `${MC.paid} ${money(view.paid)}` };
      case "paid": return { label: MC.paid, amount: view.price, tone: "text-success" };
      case "paid_prepayment": return { label: MC.paidFromPrepayment, amount: view.price, tone: "text-success", sub: MC.noSecondDebit };
      case "cancel_fee_due": return { label: MC.cancelFee, amount: view.due, tone: "text-destructive" };
      case "cancel_fee_partial": return { label: MC.cancelFee, amount: view.due, tone: "text-destructive", sub: `${MC.paid} ${money(view.paid)}` };
      case "cancel_fee_paid": return { label: MC.cancelFee, amount: view.price, tone: "text-success", sub: `${MC.paid} ${money(view.paid)}` };
      default: return { label: MC.dueThis, amount: view.due, tone: "text-destructive" };
    }
  })();
  const headerPay = isActive && (isGroupSession || view.kind === "scheduled_price" || view.kind === "scheduled_credit_partial" || view.kind === "scheduled_prepaid_session")
    ? { label: MC.badgeNotPaidYet, color: "text-muted-foreground" }
    : isGroupSession ? payInfo
    : view.kind === "scheduled_credit_full" ? { label: MC.badgeCreditCovers, color: "text-primary" }
    : view.kind === "scheduled_allocated" ? { label: t("payment.paidAdvance"), color: "text-success" }
    : view.kind === "cancel_fee_paid" ? { label: `${MC.cancelFee} · ${MC.paid}`, color: "text-success" }
    : view.kind === "cancel_fee_due" || view.kind === "cancel_fee_partial" ? { label: MC.cancelFee, color: "text-warning" }
    : payInfo;
  // Whether the client's total debt already contains this meeting: read from the debt rows themselves.
  const debtForThis = ((clientDebtData?.items ?? []) as any[])
    .filter((r) => r.appointment_id === apt.id).reduce((sum, r) => sum + Number(r.amount || 0), 0);
  // Group money in one line: saved participant charges once closed, otherwise the preview from attendance.
  const savedBillable = (existingPayments as any[]).filter((ep) => ep.billing_rule_applied);
  const groupLine = apt.status === "completed" && existingPayments.length > 0
    ? { n: savedBillable.length, total: existingPayments.length,
        amount: savedBillable.reduce((sum, ep) => sum + Number(ep.amount || 0), 0),
        awaiting: savedBillable.filter((ep) => ep.payment_state === "waiting_for_payment").reduce((sum, ep) => sum + Number(ep.amount || 0), 0) }
    : { n: groupBillingSummary.billableCount, total: groupBillingSummary.total, amount: groupBillingSummary.expectedAmount, awaiting: groupBillingSummary.expectedAmount };
  // Money can be registered for a completed meeting that still owes something,
  // or ahead of time for a scheduled one that no prepayment already covers.
  const canRegisterPayment = !isGroupSession && !!apt.client_id && pay.outstanding > 0.001 &&
    (apt.status === "completed" || (isActive && route === "waiting_for_payment"));
  // A cancellation fee nobody has paid yet is recorded through the existing payment correction flow;
  // "Edit payment" is offered only once a real payment exists.
  const showRecordFee = !isGroupSession && !!apt.client_id && view.kind === "cancel_fee_due";
  // Group money is per participant, so the single-payment correction is not offered for group meetings.
  const showEditPayment = !isActive && !isGroupSession && pay.paid > 0.001;
  const RT = sessionReceiptText(lang);
  const showReceipts = isActive && !isGroupSession && sessionReceipts.length > 0;
  const completing = completeAppointment.isPending || completeFromPrepayment.isPending ||
    completeFlexible.isPending || completeGroupSession.isPending || prepaidBusy;
  const completeMeeting = async () => {
    if (isGroupSession && !isActive) return openComplete();
    if (completeLock.current) return;
    completeLock.current = true;
    try {
      if (isGroupSession) await handleGroupQuickComplete("waiting_for_payment");
      else if (route === "prepaid_session") await completeFromPrepaidSessions();
      else await handleQuickComplete(route);
    } finally {
      completeLock.current = false;
    }
  };
  // The button says what closing the meeting will do to money; it never records a new receipt.
  const completeLabel = isGroupSession ? MC.completeAwaiting
    : flexCredit ? MC.completeMeeting
    : view.kind === "scheduled_prepaid_session" ? MC.completePrepaidSession
    : view.kind === "scheduled_allocated" ? MC.completePaid
    : view.kind === "scheduled_credit_full" || view.kind === "scheduled_credit_partial" ? MC.completeDeduct.replace("{amount}", money(view.fromCredit))
    : view.kind === "scheduled_price" ? MC.completeAwaiting
    : MC.completeMeeting;

  const sourceLabel = isGroupSession ? MC.sourceGroup : apt.recurring_rule_id ? MC.sourceRecurring : fromBooking ? MC.sourceBooking : MC.sourceManual;
  const recurrenceLabel = recurringRule
    ? [
        Number(recurringRule.interval_weeks || 1) === 1 ? t("recurring.weekly")
          : Number(recurringRule.interval_weeks) === 2 ? t("recurring.biweekly")
          : t("recurring.custom", { n: String(recurringRule.interval_weeks) }),
        ((recurringRule.days_of_week ?? []) as number[]).map((d) => t(DAY_KEYS[d - 1] as any)).filter(Boolean).join(", "),
      ].filter(Boolean).join(" · ")
    : "";
  // Methods of the payments already linked to this meeting (nothing to choose when closing a meeting).
  const usedMethods = Array.from(new Set((existingAllocations ?? [])
    .filter((r: any) => Number(r.allocated_amount || 0) > 0 && r.income?.payment_method)
    .map((r: any) => storedMethodLabel(r.income, t as any)))) as string[];
  // Meeting value → practice setting → 24 h; neither is stored yet, so this is 24 h today.
  const noticeHours = effectiveNoticeHours((apt as any).cancellation_notice_hours, (profile as any)?.cancellation_notice_hours);
  const isSupervisionGroup = (groupData as any)?.group_type === "supervision";
  const gx = groupsText(lang);
  const cancelRule = cancelKind
    ? cancellationRule({ kind: cancelKind, startMs: Date.parse(apt.scheduled_at), noticeHours, nowMs: practiceClock((profile as any)?.timezone).wallClockMs })
    : null;
  const markAllPresent = async () => {
    try {
      for (const att of groupAttendance as any[]) {
        if (att.status !== "attended") await updateAttendance.mutateAsync({ id: att.id, status: "attended", groupSessionId: groupSessionId! });
      }
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader className="pb-3 space-y-2 text-left">
            <SheetTitle className="flex items-center gap-2 pr-6 text-xl font-bold leading-tight">
              {isGroupSession && <Users className="h-5 w-5 shrink-0" />}
              <span className="min-w-0 break-words">
                {isGroupSession ? (groupName || t("groups.groupSession")) : (apt.clients?.name || t("session.title"))}
                {!isGroupSession && (() => {
                  const label = participantLabel(participantsOf(apt), guardianLinksById, (l) => relationText(CT, l), CT);
                  return label ? <span className="font-medium text-muted-foreground"> · {label}</span> : null;
                })()}
              </span>
            </SheetTitle>
            <p data-testid="meeting-header-summary" className="text-sm text-muted-foreground">
              {format(new Date(apt.scheduled_at), "EEE, MMM d, yyyy", { locale: dateLocale })} · {fmtTime(apt.scheduled_at)} · {apt.duration_minutes} {t("common.min")}
              {apt.services?.name ? ` · ${apt.services.name}` : ""}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span data-testid="meeting-status" className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", statusInfo.color)}>
                {statusInfo.label}
              </span>
              <span data-testid="payment-status" className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", headerPay.color,
                headerPay.color.includes("destructive") ? "bg-destructive/10" : headerPay.color.includes("success") ? "bg-success/10" : headerPay.color.includes("warning") ? "bg-warning/10" : headerPay.color.includes("primary") ? "bg-primary/10" : "bg-muted")}>
                {headerPay.label}
              </span>
              {isGroupSession && (
                <Badge variant="outline" className="gap-1 rounded-full bg-card px-2.5 py-0.5 text-xs font-medium"><Users className="h-3 w-3" />{t("groups.groupSession")}</Badge>
              )}
              {apt.recurring_rule_id && (
                <Badge variant="outline" className="gap-1 rounded-full bg-card px-2.5 py-0.5 text-xs font-medium"><Repeat className="h-3 w-3" />{t("recurring.badge")}</Badge>
              )}
            </div>
          </SheetHeader>

          {mode === "view" && (
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className={cn("grid h-auto w-full", isGroupSession ? "grid-cols-3" : "grid-cols-2")}>
                <TabsTrigger value="session" data-testid="tab-session" className="whitespace-normal leading-tight">{MC.tabSession}</TabsTrigger>
                <TabsTrigger value="appointment" data-testid="tab-appointment" className="whitespace-normal leading-tight">{MC.tabAppointment}</TabsTrigger>
                {isGroupSession && (
                  <TabsTrigger value="attendance" data-testid="tab-attendance" className="whitespace-normal leading-tight">{MC.tabAttendance}</TabsTrigger>
                )}
              </TabsList>

              <TabsContent value="session" className="mt-4 space-y-4">
              {/* Payment: money for this meeting, kept apart from closing the meeting */}
              <section aria-label={MC.payment} data-testid="payment-section" className="rounded-xl border border-border bg-card p-4 shadow-card">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Coins className="h-4 w-4" />{MC.payment}
                </h3>

                {!isGroupSession && (
                  <div data-testid="payment-lead" data-kind={view.kind}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span data-testid="payment-lead-label" className="text-sm font-medium text-foreground">{lead.label}</span>
                      {lead.amount != null && (
                        <span data-testid="payment-lead-amount" className={cn("text-xl font-bold tabular-nums", lead.tone ?? "text-foreground")}>{money(lead.amount)}</span>
                      )}
                    </div>
                    {lead.sub && (
                      <p data-testid="payment-lead-sub" className={cn("mt-1.5 text-sm",
                        lead.subBox ? "rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-foreground" : "text-muted-foreground")}>
                        {lead.sub}
                      </p>
                    )}
                    {isActive && prepaidMode && prepaidLeft <= 0 && (
                      <p className="mt-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">{PP.noneLeft}</p>
                    )}
                  </div>
                )}

                {isGroupSession && apt.status !== "cancelled" && (
                  <div data-testid="group-expected" className="space-y-1">
                    <p className="text-sm font-medium text-foreground">
                      {MC.groupExpected.replace("{n}", String(groupLine.n)).replace("{total}", String(groupLine.total)).replace("{amount}", money(groupLine.amount))}
                    </p>
                    <Button variant="link" size="sm" data-testid="review-attendance" className="h-auto p-0" onClick={() => setTab("attendance")}>
                      {MC.reviewAttendance} <ChevronRight className="ml-0.5 h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}

                {!isGroupSession && view.kind !== "no_charge" && (clientDebt > 0.001 || hasPrepayment || (prepaidMode && prepaidLeft > 0) || usedMethods.length > 0 || flexApplied || (apt as any).price_override_reason) && (
                  <Collapsible open={detailsOpen} onOpenChange={setDetailsOpen} className="mt-3 border-t border-border pt-2">
                    <CollapsibleTrigger asChild>
                      <button type="button" data-testid="payment-details-toggle"
                        className="flex w-full items-center justify-between rounded-md py-1 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {MC.details}
                        <ChevronDown className={cn("h-4 w-4 transition-transform", detailsOpen && "rotate-180")} />
                      </button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="space-y-2 pt-2 text-sm">
                      {clientDebt > 0.001 && (
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">{MC.clientDebt}</span>
                            <span data-testid="client-debt" className="font-semibold tabular-nums text-foreground">{money(clientDebt)}</span>
                          </div>
                          <p data-testid="client-debt-scope" className="text-xs text-muted-foreground">
                            {debtForThis > 0.001 ? MC.debtIncludes.replace("{amount}", money(debtForThis)) : MC.debtExcludes}
                          </p>
                        </div>
                      )}
                      {hasPrepayment && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">{MC.creditAvailable}</span>
                          <span data-testid="credit-available" className="font-medium tabular-nums text-foreground">
                            {money(Number(clientCredit))}
                            {sessionPrice > 0
                              ? ` · ${t("prepayment.sessionsShort").replace(/\{\s*count\s*\}/g, String(Math.floor(Number(clientCredit) / sessionPrice)))}`
                              : ""}
                          </span>
                        </div>
                      )}
                      {prepaidMode && prepaidLeft > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">{t("prepayment.balance")}</span>
                          <span data-testid="prepaid-meetings-left" className="font-medium">{PP.left.replace("{n}", String(prepaidLeft))}</span>
                        </div>
                      )}
                      {usedMethods.length > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">{MC.methodUsed}</span>
                          <span data-testid="payment-method-used" className="font-medium text-right">{usedMethods.join(", ")}</span>
                        </div>
                      )}
                      {flexApplied && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">{MC.standardPrice}</span>
                          <span className="flex items-center gap-2">
                            <span className="font-medium tabular-nums">{money(flexStandardPrice)}</span>
                            {showsFlexibleLabel(flexStandardPrice, Number(apt.price)) && (
                              <Badge variant="outline" className="text-[10px]">{t("flexPrice.applied")}</Badge>
                            )}
                          </span>
                        </div>
                      )}
                      {(apt as any).price_override_reason && (
                        <div className="flex items-start gap-2 rounded-md bg-muted/50 p-2">
                          <Badge variant="outline" className="shrink-0 text-[10px]">{t("pricing.overridden")}</Badge>
                          <p className="text-xs italic text-muted-foreground">{(apt as any).price_override_reason}</p>
                        </div>
                      )}
                    </CollapsibleContent>
                  </Collapsible>
                )}

                {showReceipts && (
                  <div data-testid="session-receipts" className="mt-3 space-y-2 border-t border-border pt-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{RT.listTitle}</p>
                    {sessionReceipts.map((r) => {
                      const label = r.kind === "detach" ? RT.detach : RT.remove;
                      return (
                        <div key={r.incomeId} data-testid="session-receipt" className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium text-foreground">
                              <span className="tabular-nums">{money(Number(r.income.amount))}</span>
                              <span className="font-normal text-muted-foreground"> · {format(new Date(`${r.income.date}T00:00:00`), "PP", { locale: dateLocale })} · {storedMethodLabel(r.income, t as any)}</span>
                            </p>
                            {(r.kind === "detach" || r.invoiceNumber) && (
                              <p className="text-xs text-muted-foreground">
                                {[r.kind === "detach" ? RT.allocatedHere.replace("{amount}", money(r.allocated)) : null,
                                  r.invoiceNumber ? RT.invoice.replace("{n}", r.invoiceNumber) : null].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </div>
                          <Button size="icon" variant="ghost" data-testid="remove-receipt" aria-label={label} title={label}
                            className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive" onClick={() => setReceiptToRemove(r)}>
                            {r.kind === "detach" ? <MinusCircle className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {(canRegisterPayment || showRecordFee || showEditPayment || (isActive && isGroupSession)) && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                    {canRegisterPayment && (
                      <Button size="sm" variant={isActive ? "outline" : "default"} data-testid="register-payment" onClick={() => setRegisterOpen(true)}>
                        <CreditCard className="h-3.5 w-3.5 mr-1.5" /> {MC.registerPayment}
                      </Button>
                    )}
                    {showRecordFee && (
                      <Button size="sm" data-testid="record-cancel-fee" onClick={() => { setFeeRecord(true); setPaymentEditOpen(true); }}>
                        <CreditCard className="h-3.5 w-3.5 mr-1.5" /> {MC.registerPayment}
                      </Button>
                    )}
                    {isActive && isGroupSession && (
                      <Button size="sm" variant="outline" onClick={openComplete}>
                        <Users className="h-3.5 w-3.5 mr-1.5" /> {t("groups.participantBilling")}
                      </Button>
                    )}
                    {showEditPayment && (
                      <Button size="sm" variant="ghost" data-testid="edit-payment" onClick={() => { setFeeRecord(false); setPaymentEditOpen(true); }}>
                        <Pencil className="h-3.5 w-3.5 mr-1.5" /> {MC.editPayment}
                      </Button>
                    )}
                  </div>
                )}
              </section>

              {/* Previous session notes */}
              {previousNotes && (previousNotes.session_summary || previousNotes.homework_text || previousNotes.transference || previousNotes.has_homework) && (
                <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
                  <Label className="flex items-center gap-1.5 text-primary">
                    <FileText className="h-3.5 w-3.5" /> {t("sessionNotes.previousTitle")}
                  </Label>
                  <div className="space-y-2 text-sm">
                    {previousNotes.session_summary && (
                      <div>
                        <div className="text-xs text-muted-foreground">{t("sessionNotes.summaryLabel")}</div>
                        <div className="whitespace-pre-wrap">{previousNotes.session_summary}</div>
                      </div>
                    )}
                    <div>
                      <div className="text-xs text-muted-foreground">{t("sessionNotes.homeworkLabel")}</div>
                      <div className="whitespace-pre-wrap">
                        {previousNotes.has_homework
                          ? (previousNotes.homework_text || t("sessionNotes.homeworkYes"))
                          : t("sessionNotes.homeworkNo")}
                      </div>
                    </div>
                    {previousNotes.transference && (
                      <div>
                        <div className="text-xs text-muted-foreground">{t("sessionNotes.transferenceLabel")}</div>
                        <div className="whitespace-pre-wrap">{previousNotes.transference}</div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Saved session notes (post-completion) — psychologist only via RLS */}
              {currentNotes && (currentNotes.session_summary || currentNotes.homework_text || currentNotes.transference || currentNotes.has_homework) && (
                <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5" /> {t("sessionNotes.title")}
                    </Label>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setDraftSummary(currentNotes.session_summary ?? "");
                        setDraftHasHomework(!!currentNotes.has_homework);
                        setDraftHomework(currentNotes.homework_text ?? "");
                        setDraftTransference(currentNotes.transference ?? "");
                        setEditingNotes(true);
                      }}
                      disabled={editingNotes}
                    >
                      <Pencil className="h-3.5 w-3.5 mr-1" /> {t("common.edit")}
                    </Button>
                  </div>
                  {editingNotes ? (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">{t("sessionNotes.summaryLabel")}</Label>
                        <Textarea
                          value={draftSummary}
                          onChange={(e) => setDraftSummary(e.target.value)}
                          placeholder={t("sessionNotes.summaryPlaceholder")}
                          className="min-h-[100px]"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id="inline-has-homework"
                            checked={draftHasHomework}
                            onCheckedChange={(v) => setDraftHasHomework(!!v)}
                          />
                          <Label htmlFor="inline-has-homework" className="cursor-pointer font-normal">
                            {t("sessionNotes.hasHomework")}
                          </Label>
                        </div>
                        {draftHasHomework && (
                          <Textarea
                            value={draftHomework}
                            onChange={(e) => setDraftHomework(e.target.value)}
                            placeholder={t("sessionNotes.homeworkPlaceholder")}
                            className="min-h-[80px]"
                          />
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">{t("sessionNotes.transferenceLabel")}</Label>
                        <Textarea
                          value={draftTransference}
                          onChange={(e) => setDraftTransference(e.target.value)}
                          placeholder={t("sessionNotes.transferencePlaceholder")}
                          className="min-h-[80px]"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => setEditingNotes(false)} disabled={savingNotes}>
                          {t("common.cancel")}
                        </Button>
                        <Button
                          size="sm"
                          onClick={async () => {
                            if (!apt?.id || !apt?.client_id) return;
                            setSavingNotes(true);
                            try {
                              const { data: auth } = await supabase.auth.getUser();
                              const uid = auth.user?.id;
                              if (!uid) throw new Error("Not authenticated");
                              const { error } = await supabase.from("session_notes").upsert(
                                {
                                  user_id: uid,
                                  appointment_id: apt.id,
                                  client_id: apt.client_id,
                                  session_summary: draftSummary.trim() || null,
                                  has_homework: draftHasHomework,
                                  homework_text: draftHasHomework ? (draftHomework.trim() || null) : null,
                                  transference: draftTransference.trim() || null,
                                },
                                { onConflict: "appointment_id" }
                              );
                              if (error) throw error;
                              await qc.invalidateQueries({ queryKey: ["session_notes"] });
                              toast({ title: t("sessionNotes.saved") });
                              setEditingNotes(false);
                            } catch (e: any) {
                              toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
                            } finally {
                              setSavingNotes(false);
                            }
                          }}
                          disabled={savingNotes}
                        >
                          {savingNotes ? t("common.saving") : t("common.save")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 text-sm">
                      {currentNotes.session_summary && (
                        <div>
                          <div className="text-xs text-muted-foreground">{t("sessionNotes.summaryLabel")}</div>
                          <div className="whitespace-pre-wrap">{currentNotes.session_summary}</div>
                        </div>
                      )}
                      <div>
                        <div className="text-xs text-muted-foreground">{t("sessionNotes.homeworkLabel")}</div>
                        <div className="whitespace-pre-wrap">
                          {currentNotes.has_homework
                            ? (currentNotes.homework_text || t("sessionNotes.homeworkYes"))
                            : t("sessionNotes.homeworkNo")}
                        </div>
                      </div>
                      {currentNotes.transference && (
                        <div>
                          <div className="text-xs text-muted-foreground">{t("sessionNotes.transferenceLabel")}</div>
                          <div className="whitespace-pre-wrap">{currentNotes.transference}</div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Notes */}
              {!isGroupSession && !notes && !notesOpen && (
                <Button variant="outline" size="sm" data-testid="add-note" className="w-full justify-start rounded-xl" onClick={() => setNotesOpen(true)}>
                  <FileText className="h-3.5 w-3.5 mr-1.5" /> {MC.addNote}
                </Button>
              )}
              {!isGroupSession && (!!notes || notesOpen) && (
                <section data-testid="notes-section" className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <FileText className="h-4 w-4 text-foreground" /> {t("session.notes")}
                      </h3>
                      <p className="text-xs text-muted-foreground">{MC.privateNotes}</p>
                    </div>
                    {apt.client_id && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotesDialogAppointmentId(apt.id);
                          setNotesDialogMode("edit");
                          setNotesDialogOpen(true);
                        }}
                        className="rounded-sm text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {t("sd.addNotes")}
                      </button>
                    )}
                  </div>
                  <Textarea
                    value={notes}
                    onChange={(e) => { setNotes(e.target.value); setNotesDirty(true); }}
                    placeholder={t("session.notesPlaceholder")}
                    autoFocus={notesOpen && !apt.notes}
                    aria-label={MC.privateNotes}
                    className="min-h-[72px] rounded-xl bg-card"
                  />
                  {/* Outside the completion flow, notes need their own save action. */}
                  {!isActive && notesDirty && (
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => { setNotes(apt.notes || ""); setNotesDirty(false); }}>
                        {t("common.cancel")}
                      </Button>
                      <Button size="sm" disabled={updateAppointment.isPending}
                        onClick={async () => {
                          try {
                            await updateAppointment.mutateAsync({ id: apt.id, notes });
                            setNotesDirty(false);
                            toast({ title: t("common.saved") });
                          } catch (e: any) {
                            toast({ title: t("common.error"), description: e?.message, variant: "destructive" });
                          }
                        }}>
                        {t("common.save")}
                      </Button>
                    </div>
                  )}
                </section>
              )}

              {/* One primary action: close the meeting. Payment is never recorded here. */}
              {isActive && (
                <div className="sticky bottom-0 -mx-4 border-t border-border bg-background px-4 pb-2 pt-3 sm:-mx-6 sm:px-6">
                  <Button data-testid="complete-meeting" data-kind={view.kind} className="h-12 w-full whitespace-normal rounded-xl text-sm font-semibold shadow-glow"
                    disabled={completing || (isGroupSession && (groupAttendanceLoading || groupDataLoading || groupBillingData.length === 0))}
                    onClick={completeMeeting}>
                    <Check className="h-4 w-4 mr-2 shrink-0" />
                    {completing ? t("calendar.saving") : completeLabel}
                  </Button>
                </div>
              )}
              </TabsContent>

              <TabsContent value="appointment" className="mt-4 space-y-4">
              {/* Meeting: who, what and when, with the actions that change the meeting itself */}
              <section aria-label={MC.meeting} data-testid="meeting-section" className="rounded-xl border border-border bg-card p-4 shadow-card">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                  <CalendarIcon className="h-4 w-4" />{MC.meeting}
                </h3>
                <div className="space-y-3 text-sm [&>div]:items-center [&>div]:gap-3">
                {isGroupSession ? (
                  <div className="flex justify-between">
                    <span className="flex items-center gap-2.5 text-muted-foreground"><Users className="h-4 w-4" />{t("groups.group")}</span>
                    {groupId ? (
                      <button
                        type="button"
                        onClick={() => goTo(`/groups/${groupId}`)}
                        className="font-medium text-primary hover:underline text-right"
                      >
                        {groupName || "—"}
                      </button>
                    ) : (
                      <span className="font-medium text-foreground">{groupName || "—"}</span>
                    )}
                  </div>
                ) : (
                  <div className="flex justify-between">
                    <span className="flex items-center gap-2.5 text-muted-foreground"><User className="h-4 w-4" />{t("calendar.client")}</span>
                    <span className="flex min-w-0 items-center justify-end gap-1">
                    {apt.client_id ? (
                      <button
                        type="button"
                        title={ME.openClient}
                        onClick={() => goTo(`/clients/${apt.client_id}`)}
                        className="min-w-0 break-words font-medium text-primary hover:underline text-right"
                      >
                        {apt.clients?.name}
                      </button>
                    ) : (
                      <span className="font-medium text-foreground">{apt.clients?.name || "—"}</span>
                    )}
                      <Button type="button" variant="ghost" size="icon" data-testid="edit-client" className="h-8 w-8 shrink-0 text-muted-foreground"
                        aria-label={ME.changeClient} title={ME.changeClient} onClick={() => openEdit("client")}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </span>
                  </div>
                )}
                {!isGroupSession && participantsOf(apt).guardian_link_ids.length > 0 && (
                  <div className="flex justify-between gap-4" data-testid="meeting-participants">
                    <span className="flex items-center gap-2.5 text-muted-foreground"><Users className="h-4 w-4" />{CT.participantsTitle}</span>
                    <span className="text-right font-medium text-foreground">
                      {participantNames(participantsOf(apt), apt.clients?.name ?? "", guardianLinksById, (l) => relationText(CT, l), CT).join(", ")}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="flex items-center gap-2.5 text-muted-foreground"><Tag className="h-4 w-4" />{t("calendar.service")}</span>
                  <span className="flex min-w-0 items-center justify-end gap-1">
                  {apt.services?.name ? (
                    <button
                      type="button"
                      title={ME.openServices}
                      onClick={() => goTo(`/services`)}
                      className="min-w-0 break-words font-medium text-foreground hover:underline text-right"
                    >
                      {apt.services.name}
                    </button>
                  ) : (
                    <span className="font-medium text-foreground">—</span>
                  )}
                    <Button type="button" variant="ghost" size="icon" data-testid="edit-service" className="h-8 w-8 shrink-0 text-muted-foreground"
                      aria-label={ME.changeService} title={ME.changeService} onClick={() => openEdit("service")}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                </div>

                <div className="flex justify-between">
                  <span className="flex items-center gap-2.5 text-muted-foreground"><CalendarIcon className="h-4 w-4" />{t("calendar.dateTime")}</span>
                  <span className="font-medium text-foreground">
                    {format(new Date(apt.scheduled_at), "MMM d, yyyy", { locale: dateLocale })} · {fmtTime(apt.scheduled_at)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="flex items-center gap-2.5 text-muted-foreground"><Clock className="h-4 w-4" />{t("calendar.duration")}</span>
                  <span className="font-medium text-foreground">{apt.duration_minutes} {t("common.min")}</span>
                </div>
                {showConfirmationState && (
                  <div className="flex justify-between items-center">
                    <span className="flex items-center gap-2.5 text-muted-foreground"><FileText className="h-4 w-4" />{t("confirmation.status")}</span>
                    <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-xs font-medium",
                      apt.confirmation_status === "confirmed" ? "text-success bg-success/10" :
                      apt.confirmation_status === "pending" ? "text-warning bg-warning/10" :
                      "text-muted-foreground bg-muted"
                    )}>
                      {apt.confirmation_status === "confirmed" && <CheckCircle className="h-3 w-3 mr-1" />}
                      {apt.confirmation_status === "pending" && <Clock className="h-3 w-3 mr-1" />}
                      {confirmInfo.label}
                    </span>
                  </div>
                )}
                {apt.confirmation_timestamp && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("confirmation.timestamp")}</span>
                    <span className="font-medium text-foreground">{format(new Date(apt.confirmation_timestamp), "MMM d", { locale: dateLocale })} · {fmtTime(apt.confirmation_timestamp)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="flex items-center gap-2.5 text-muted-foreground"><Tag className="h-4 w-4" />{MC.source}</span>
                  <span data-testid="meeting-source" className="font-medium text-foreground text-right">{sourceLabel}</span>
                </div>
                {recurrenceLabel && (
                  <div className="flex justify-between">
                    <span className="flex items-center gap-2.5 text-muted-foreground"><Repeat className="h-4 w-4" />{MC.recurrence}</span>
                    <span data-testid="meeting-recurrence" className="font-medium text-foreground text-right">{recurrenceLabel}</span>
                  </div>
                )}
                {!isGroupSession && (
                  <div className="flex justify-between">
                    <span className="flex items-center gap-2.5 text-muted-foreground"><Send className="h-4 w-4" />{MC.clientEmail}</span>
                    <span data-testid="meeting-client-email" className="min-w-0 break-all font-medium text-foreground text-right">{client?.email || MC.noEmail}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="flex items-center gap-2.5 text-muted-foreground"><Ban className="h-4 w-4" />{MC.cancelPolicy}</span>
                  <span data-testid="meeting-cancel-policy" className="font-medium text-foreground text-right">{MC.cancelPolicyValue.replace("{hours}", String(noticeHours))}</span>
                </div>
                {apt.cancellation_reason && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("calendar.cancel")}</span>
                    <span data-testid="meeting-cancel-reason" className="font-medium text-destructive text-xs text-right max-w-[60%]">{cancelReasonLabel(apt.cancellation_reason, MC)}</span>
                  </div>
                )}
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
                  <Button variant="outline" size="sm" onClick={() => openEdit()}>
                    <Pencil className="h-3.5 w-3.5 mr-1.5" /> {MC.editReschedule}
                  </Button>
                  {isActive && canSendReminder && clientRequiresConfirmation && (
                    <Button variant="outline" size="sm" onClick={handleSendReminder} disabled={sendingReminder}>
                      <Bell className="h-3.5 w-3.5 mr-1.5" />
                      {apt.confirmation_status === "pending" ? t("confirmation.pending") : t("confirmation.requestConfirmation")}
                    </Button>
                  )}
                  {isActive && canSendReminder && (
                    <Button variant="outline" size="sm" onClick={handleSendReminder} disabled={sendingReminder}>
                      <Send className="h-3.5 w-3.5 mr-1.5" />
                      {sendingReminder ? "..." : t("confirmation.sendReminder")}
                    </Button>
                  )}
                  {!isActive && (
                    <Button variant="outline" size="sm" onClick={() => setReopenOpen(true)} disabled={reopenAppointment.isPending}>
                      <Clock className="h-3.5 w-3.5 mr-1.5" /> {MC.reopen}
                    </Button>
                  )}
                  {!isActive && apt.status !== "completed" && (
                    <Button variant="outline" size="sm" onClick={completeMeeting} disabled={completing}>
                      <CheckCircle className="h-3.5 w-3.5 mr-1.5" /> {t("calendar.complete")}
                    </Button>
                  )}
                  {apt.status !== "cancelled" && (
                    <Button variant="ghost" size="sm" data-testid="cancel-meeting" onClick={() => { setCancelKind(null); setCancelOpen(true); }}
                      className="text-destructive hover:bg-destructive/5 hover:text-destructive">
                      <XCircle className="h-3.5 w-3.5 mr-1.5" /> {t("cancelSession.title")}
                    </Button>
                  )}
                </div>
              </section>

              <div className="flex justify-end">
                <Button variant="ghost" size="sm" className="text-muted-foreground hover:bg-destructive/5 hover:text-destructive"
                  onClick={() => apt.recurring_rule_id ? setRecurDeleteOpen(true) : setDeleteOpen(true)}>
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" /> {MC.remove}
                </Button>
              </div>
              </TabsContent>

              {isGroupSession && (
                <TabsContent value="attendance" className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-primary" />
                      <Label className="text-sm font-semibold">{t("groups.attendance")} ({groupAttendance.length})</Label>
                    </div>
                    <Button size="sm" variant="outline" data-testid="mark-all-present"
                      disabled={apt.status === "cancelled" || updateAttendance.isPending || groupAttendance.every((a: any) => a.status === "attended")}
                      onClick={markAllPresent}>
                      <Check className="h-3.5 w-3.5 mr-1.5" /> {MC.markAllPresent}
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {groupAttendance.map((att: any) => {
                      const attStatusColor: Record<string, string> = {
                        attended: "bg-success/10 border-success/30 text-success",
                        absent: "bg-destructive/10 border-destructive/30 text-destructive",
                        skipped: "bg-warning/10 border-warning/30 text-warning",
                        n_a: "bg-muted border-border text-muted-foreground",
                      };
                      const isCancelled = apt.status === "cancelled";
                      const displayStatus = isCancelled ? "n_a" : att.status;
                      const saved = existingPayments.find((ep: any) => ep.client_id === att.client_id);
                      const preview = groupBillingData.find((p) => p.clientId === att.client_id);
                      const finance = isCancelled ? null : saved
                        ? {
                            label: !saved.billing_rule_applied ? t("groups.notBillable")
                              : (PAYMENT_STATUS_STYLES[saved.payment_state]?.label ?? "—"),
                            tone: !saved.billing_rule_applied ? "text-muted-foreground"
                              : (PAYMENT_STATUS_STYLES[saved.payment_state]?.color ?? "text-muted-foreground"),
                            amount: Number(saved.amount || 0), billable: !!saved.billing_rule_applied,
                          }
                        : preview
                          ? { label: preview.billable ? t("groups.billable") : t("groups.notBillable"), tone: "text-muted-foreground", amount: preview.amount, billable: preview.billable }
                          : null;
                      return (
                        <div key={att.id} data-testid="attendance-row" className="flex items-center justify-between gap-2 rounded-lg bg-muted/30 p-2.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="h-6 w-6 shrink-0 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-semibold">
                              {att.clients?.name?.[0]?.toUpperCase() || "?"}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{att.clients?.name}</p>
                              {finance && (
                                <p data-testid="attendance-finance" className={cn("text-xs", finance.tone)}>
                                  {finance.label} · <span className={cn("tabular-nums", !finance.billable && "line-through")}>{cs}{finance.amount.toFixed(2)}</span>
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          {isSupervisionGroup && (
                            <Select value={att.supervision_participation ?? "not_applicable"} disabled={isCancelled}
                              onValueChange={async (v) => {
                                try { await updateSupervision.mutateAsync({ id: att.id, value: v }); }
                                catch (e: any) { toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" }); }
                              }}>
                              <SelectTrigger data-testid="supervision-participation" aria-label={gx.supervision} className="w-32 h-7 text-xs"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="active_work">{gx.supActive}</SelectItem>
                                <SelectItem value="observer">{gx.supObserver}</SelectItem>
                                <SelectItem value="not_applicable">{gx.supNA}</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                          <Select
                            value={displayStatus}
                            disabled={isCancelled}
                            onValueChange={async (v) => {
                              try {
                                await updateAttendance.mutateAsync({ id: att.id, status: v, groupSessionId: groupSessionId! });
                              } catch (e: any) {
                                toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
                              }
                            }}
                          >
                            <SelectTrigger className={cn("w-28 h-7 shrink-0 text-xs border", attStatusColor[displayStatus] || "")}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="attended">{t("groups.attended")}</SelectItem>
                              <SelectItem value="absent">{t("groups.absent")}</SelectItem>
                              <SelectItem value="skipped">{t("groups.skipped")}</SelectItem>
                              {isCancelled && <SelectItem value="n_a">{t("groups.n_a")}</SelectItem>}
                            </SelectContent>
                          </Select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </TabsContent>
              )}
            </Tabs>
          )}

          {mode === "edit" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>{t("calendar.client")} *</Label>
                {clientLock ? (
                  <div id="edit-meeting-client" data-testid="client-locked" className="space-y-1">
                    <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm font-medium text-foreground">
                      {isGroupSession ? (groupName || "—") : (apt.clients?.name || "—")}
                    </p>
                    <p className="text-xs text-muted-foreground">{clientChangeBlockText(clientLock, ME)}</p>
                  </div>
                ) : (
                  <div id="edit-meeting-client">
                    <ClientPicker
                      clients={(clients as any[]).filter((c: any) => c.status !== "archived" || c.id === editForm.client_id)}
                      value={editForm.client_id}
                      onChange={v => setEditForm(f => ({ ...f, client_id: v }))}
                      guardianLinks={isGroupSession ? undefined : guardianLinks}
                      participants={editPart}
                      onPickParticipants={isGroupSession ? undefined : (_id, p) => setEditPart(p)}
                    />
                  </div>
                )}
              </div>
                {!isGroupSession && (
                  <FamilyParticipantsField
                    client={(clients as any[]).find((c: any) => c.id === editForm.client_id)}
                    links={guardianLinks}
                    value={editPart}
                    onChange={setEditPart}
                  />
                )}
              <div className="space-y-2">
                <Label>{t("calendar.service")} *</Label>
                <Select value={editForm.service_id} onValueChange={v => {
                  const svc = services.find(s => s.id === v);
                  const next = priceAfterServiceChange({ currentPrice: editForm.price, servicePrice: svc?.price,
                    hasOverride: !!(apt as any).price_override_reason, hasPayment: hasLinkedPayment });
                  setPriceKept(next.kept);
                  setEditForm(f => ({ ...f, service_id: v, duration_minutes: serviceMeetingDuration(svc), price: next.price }));
                }}>
                  <SelectTrigger id="edit-meeting-service"><SelectValue /></SelectTrigger>
                  <SelectContent>{services.map(s => <SelectItem key={s.id} value={s.id}>{s.name} — {cs}{Number(s.price).toFixed(0)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <DateTimePicker
                date={editForm.date}
                time={editForm.time}
                onDateChange={v => setEditForm(f => ({ ...f, date: v }))}
                onTimeChange={v => setEditForm(f => ({ ...f, time: v }))}
                use12h={use12h}
                dateLabel={t("common.date")}
                timeLabel={t("common.time")}
              />
              <MeetingDurationInput id="edit-meeting-duration" value={editForm.duration_minutes}
                onChange={value => setEditForm(f => ({ ...f, duration_minutes: value }))} />
              <div className="space-y-2">
                <Label htmlFor="edit-meeting-end">{({ uk: "Завершення", en: "End", ru: "Окончание", pl: "Koniec", fr: "Fin" }[lang] ?? "End")}</Label>
                <Input id="edit-meeting-end" type="time" value={meetingEndTime(editForm.time, Number(editForm.duration_minutes))}
                  onChange={event => setEditForm(f => ({ ...f, duration_minutes: String(durationFromEnd(f.time, event.target.value) ?? "") }))} />
              </div>
              <div className="space-y-2">
                <Label>{t("calendar.price")} ({cs})</Label>
                <Input type="number" step="0.01" value={editForm.price} onChange={e => setEditForm(f => ({ ...f, price: parseFloat(e.target.value) || 0 }))} />
              </div>
              {priceKept && editForm.price === Number(apt.price) && (
                <p data-testid="price-kept" className="text-xs text-muted-foreground">{ME.priceKept.replace("{amount}", `${cs}${Number(editForm.price).toFixed(2)}`)}</p>
              )}
              {editForm.price !== Number(apt.price) && (
                <div className="space-y-2">
                  <Label>{t("pricing.overrideReason")}</Label>
                  <Input placeholder={t("pricing.overrideReason")} value={editForm.price_override_reason} onChange={e => setEditForm(f => ({ ...f, price_override_reason: e.target.value }))} />
                </div>
              )}
              <div className="space-y-2">
                <Label>{t("session.notes")}</Label>
                <Textarea value={editForm.notes} onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))} className="min-h-[100px]" />
              </div>
              {apt.recurring_rule_id && (
                <>
                  <Separator />
                  <div className="space-y-3">
                    <Label className="flex items-center gap-1.5"><Repeat className="h-3.5 w-3.5" /> {t("recurring.title")}</Label>
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">{t("recurring.daysOfWeek")}</Label>
                      <div className="flex gap-1.5 flex-wrap">
                        {DAY_KEYS.map((dk, i) => {
                          const dayNum = i + 1;
                          const isSelected = editForm.days_of_week.includes(dayNum);
                          return (
                            <button key={dk} type="button"
                              className={cn("h-9 w-9 rounded-full text-xs font-medium border transition-colors",
                                isSelected ? "bg-primary text-primary-foreground border-primary" : "bg-card border-border text-muted-foreground hover:bg-muted"
                              )}
                              onClick={() => {
                                setEditForm(f => {
                                  const next = isSelected ? f.days_of_week.filter(d => d !== dayNum) : [...f.days_of_week, dayNum].sort();
                                  return { ...f, days_of_week: next.length > 0 ? next : f.days_of_week };
                                });
                              }}>
                              {t(dk as any)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">{t("recurring.intervalWeeks")}</Label>
                      <Select value={String(editForm.interval_weeks)} onValueChange={v => setEditForm(f => ({ ...f, interval_weeks: Number(v) }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">{t("recurring.weekly")}</SelectItem>
                          <SelectItem value="2">{t("recurring.biweekly")}</SelectItem>
                          <SelectItem value="3">{t("recurring.custom", { n: "3" })}</SelectItem>
                          <SelectItem value="4">{t("recurring.custom", { n: "4" })}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </>
              )}
              {!apt.recurring_rule_id && !isGroupSession && isActive && (
                <div data-testid="edit-repeat">
                  <RepeatControl
                    on={repeatOn} onToggle={() => setRepeatOn(v => !v)}
                    interval={repeatInterval} onInterval={setRepeatInterval}
                    days={repeatDays}
                    onToggleDay={d => setRepeatDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d].sort())}
                    endDate={repeatEnd} onEndDate={setRepeatEnd}
                  />
                </div>
              )}
              <div className="flex gap-2">
                <Button onClick={handleSaveEdit} className="flex-1" disabled={updateAppointment.isPending || convertToSeries.isPending}>
                  {(updateAppointment.isPending || convertToSeries.isPending) ? t("calendar.saving") : t("calendar.saveChanges")}
                </Button>
                <Button variant="outline" onClick={() => setMode("view")}><X className="h-4 w-4" /></Button>
              </div>
            </div>
          )}


          {/* GROUP SESSION COMPLETE MODE */}
          {mode === "complete" && isGroupSession && (
            <div className="space-y-5">
              <p className="text-sm text-muted-foreground">{t("groups.completeGroupSession")}</p>

              {/* Notes */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> {t("session.notes")}</Label>
                <Textarea placeholder={t("session.notesPlaceholder")} value={notes}
                  onChange={(e) => { setNotes(e.target.value); setNotesDirty(true); }}
                  className="min-h-[60px] text-sm" />
              </div>

              {/* Participant billing table */}
              <div className="space-y-3">
                <Label className="flex items-center gap-2">
                  <Users className="h-4 w-4" /> {t("groups.participantBilling")}
                </Label>
                <div className="space-y-2">
                  {groupBillingData.map((p) => (
                    <div key={p.clientId} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{p.clientName}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <Badge variant="outline" className={cn("text-[10px]",
                            p.attendanceStatus === "attended" ? "border-success/30 text-success" :
                            p.attendanceStatus === "absent" ? "border-destructive/30 text-destructive" :
                            "border-warning/30 text-warning"
                          )}>
                            {t(`groups.${p.attendanceStatus}` as any)}
                          </Badge>
                          <Badge variant={p.billable ? "default" : "secondary"} className="text-[10px]">
                            {p.billable ? t("groups.billable") : t("groups.notBillable")}
                          </Badge>
                        </div>
                      </div>
                      <span className={cn("text-sm font-semibold", p.billable ? "text-foreground" : "text-muted-foreground line-through")}>
                        {cs}{p.amount.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Session summary */}
              <div className="rounded-lg border border-border p-4 space-y-2">
                <Label className="text-sm font-semibold">{t("groups.sessionSummary")}</Label>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span className="text-muted-foreground">{t("groups.totalParticipants")}</span>
                  <span className="text-right font-medium">{groupBillingSummary.total}</span>
                  <span className="text-muted-foreground">{t("groups.billableParticipants")}</span>
                  <span className="text-right font-medium">{groupBillingSummary.billableCount}</span>
                  <span className="text-muted-foreground">{t("groups.expectedAmount")}</span>
                  <span className="text-right font-semibold text-foreground">{cs}{groupBillingSummary.expectedAmount.toFixed(2)}</span>
                </div>
              </div>

              {/* Payment state */}
              <div className="space-y-2">
                <Label>{t("calendar.paymentStatus")}</Label>
                <div className="space-y-2">
                  {PAYMENT_STATUSES.map(ps => (
                    <button key={ps.value} onClick={() => setGroupPaymentState(ps.value)}
                      className={cn("w-full text-left p-3 rounded-lg border transition-colors",
                        groupPaymentState === ps.value ? "bg-primary/10 border-primary" : "bg-card border-border hover:bg-muted"
                      )}>
                      <p className="text-sm font-medium text-foreground">{ps.label}</p>
                      <p className="text-xs text-muted-foreground">{ps.description}</p>
                    </button>
                  ))}
                </div>
              </div>


              <div className={cn("rounded-lg p-4 flex items-center gap-3 border",
                groupPaymentState === "waiting_for_payment" ? "bg-warning/10 border-warning/20" : "bg-success/10 border-success/20"
              )}>
                <DollarSign className={cn("h-5 w-5", groupPaymentState === "waiting_for_payment" ? "text-warning" : "text-success")} />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {groupPaymentState === "waiting_for_payment"
                      ? t("calendar.willBeExpected", { symbol: cs, amount: groupBillingSummary.expectedAmount.toFixed(2) })
                      : t("calendar.willBeIncome", { symbol: cs, amount: groupBillingSummary.expectedAmount.toFixed(2) })}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {groupBillingSummary.billableCount} / {groupBillingSummary.total} {t("groups.billableParticipants").toLowerCase()}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                <Button onClick={handleComplete} className="flex-1" disabled={completeGroupSession.isPending}>
                  {completeGroupSession.isPending ? t("calendar.saving") : t("calendar.confirmComplete")}
                </Button>
                <Button variant="outline" onClick={() => setMode("view")}><X className="h-4 w-4" /></Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Delete confirmation */}
      <ConfirmDeleteDialog open={deleteOpen} onOpenChange={setDeleteOpen} onConfirm={handleDelete}
        title={t("calendar.deleteAppointment")} description={t("confirmDelete.cannotUndo")}
        loading={deleteAppointment.isPending} />

      {/* Recurring delete scope */}
      <Dialog open={recurDeleteOpen} onOpenChange={setRecurDeleteOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{t("recurring.deleteScope")}</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <Button variant="outline" className="w-full justify-start" onClick={() => handleRecurringDelete("this")}>{t("recurring.thisOnly")}</Button>
            <Button variant="outline" className="w-full justify-start" onClick={() => handleRecurringDelete("following")}>{t("recurring.thisAndFollowing")}</Button>
            <Button variant="outline" className="w-full justify-start text-destructive hover:text-destructive" onClick={() => handleRecurringDelete("all")}>{t("recurring.allInSeries")}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Recurring edit scope */}
      <Dialog open={recurEditScopeOpen} onOpenChange={setRecurEditScopeOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{t("recurring.editScope")}</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <Button variant="outline" className="w-full justify-start" onClick={() => handleRecurringEdit("this")}>{t("recurring.thisOnly")}</Button>
            <Button variant="outline" className="w-full justify-start" disabled={clientChanged} onClick={() => handleRecurringEdit("following")}>{t("recurring.thisAndFollowing")}</Button>
            <Button variant="outline" className="w-full justify-start" disabled={clientChanged} onClick={() => handleRecurringEdit("all")}>{t("recurring.allInSeries")}</Button>
            {clientChanged && <p className="text-xs text-muted-foreground">{ME.seriesClientOnly}</p>}
          </div>
        </DialogContent>
      </Dialog>

      {/* Reopen confirmation: reopening removes the payments recorded for this meeting */}
      <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-xl">
          <DialogHeader><DialogTitle>{MC.reopenTitle}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">{MC.reopenDesc}</p>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setReopenOpen(false)} disabled={reopenAppointment.isPending}>{t("common.cancel")}</Button>
            <Button
              data-testid="confirm-reopen"
              disabled={reopenAppointment.isPending}
              onClick={async () => {
                try {
                  await reopenAppointment.mutateAsync({ id: apt.id });
                  toast({ title: MC.reopened });
                  setReopenOpen(false);
                } catch (e: any) {
                  toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
                }
              }}
            >
              {MC.reopen}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Register payment: the standard Add payment window from Payments, fixed to this client and meeting */}
      {apt.client_id && !isGroupSession && (
        <AddPaymentDialog
          open={registerOpen}
          onOpenChange={setRegisterOpen}
          session={{
            appointmentId: apt.id, clientId: apt.client_id, clientName: apt.clients?.name, outstanding: pay.outstanding,
            label: `${format(new Date(apt.scheduled_at), "EEE, MMM d, yyyy", { locale: dateLocale })} · ${fmtTime(apt.scheduled_at)}${apt.services?.name ? ` · ${apt.services.name}` : ""}`,
          }}
          onSaved={() => { toast({ title: t("incomeConfirm.saved") }); onOpenChange(false); }}
        />
      )}

      {/* Payment correction modal */}
      <FlexiblePriceCompleteDialog
        open={flexDialogOpen}
        onOpenChange={setFlexDialogOpen}
        standardPrice={sessionPrice}
        prepaidBalance={Number(clientCredit) || 0}
        pending={completeFlexible.isPending}
        onConfirm={handleFlexibleConfirm}
      />

      <PaymentEditDialog
        open={paymentEditOpen}
        onOpenChange={setPaymentEditOpen}
        appointment={apt}
        use12h={use12h}
        intent={feeRecord ? "record" : "edit"}
        onSaved={() => { if (feeRecord) onOpenChange(false); }}
        title={feeRecord ? `${MC.registerPayment} · ${MC.cancelFee}` : undefined}
      />

      {/* Remove a wrongly recorded payment (or detach a shared one); the correct one is then added with "Add payment". */}
      <ConfirmDeleteDialog
        open={!!receiptToRemove}
        onOpenChange={(o) => { if (!o && !removeReceipt.isPending) setReceiptToRemove(null); }}
        loading={removeReceipt.isPending}
        title={receiptToRemove?.kind === "detach" ? RT.detach : RT.remove}
        description={receiptToRemove ? [
          (receiptToRemove.kind === "detach" ? RT.detachConfirm : RT.removeConfirm)
            .replace("{amount}", money(receiptToRemove.kind === "detach" ? receiptToRemove.allocated : Number(receiptToRemove.income.amount)))
            .replace("{total}", money(Number(receiptToRemove.income.amount)))
            .replace("{date}", format(new Date(`${receiptToRemove.income.date}T00:00:00`), "PP", { locale: dateLocale })),
          receiptToRemove.invoiceNumber ? RT.invoiceStays.replace("{n}", receiptToRemove.invoiceNumber) : null,
        ].filter(Boolean).join(" ") : undefined}
        onConfirm={async () => {
          if (!receiptToRemove || removeLock.current) return;
          removeLock.current = true;
          const detach = receiptToRemove.kind === "detach";
          try {
            await removeReceipt.mutateAsync({ receipt: receiptToRemove, appointmentId: apt.id });
            toast({ title: detach ? RT.detached : RT.removed });
            setReceiptToRemove(null);
          } catch (e: any) {
            toast({ title: RT.failed, description: describeError(e?.message), variant: "destructive" });
          } finally {
            removeLock.current = false;
          }
        }}
      />

      <SessionNotesDialog
        open={notesDialogOpen}
        onOpenChange={(v) => {
          setNotesDialogOpen(v);
          if (!v) {
            setNotesDialogAppointmentId(null);
            if (notesDialogMode === "post-complete") onOpenChange(false);
          }
        }}
        appointmentId={notesDialogAppointmentId}
        clientId={apt?.client_id ?? null}
      />

      <Dialog open={cancelOpen} onOpenChange={(o) => { setCancelOpen(o); if (!o) setCancelKind(null); }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-xl">
          <DialogHeader><DialogTitle>{t("cancelSession.title")}</DialogTitle></DialogHeader>
          {!cancelRule ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{MC.cancelWho}</p>
            <button
              type="button"
              data-testid="cancel-kind-client"
              disabled={cancelAppointment.isPending}
              onClick={() => setCancelKind("client")}
              className="w-full flex items-start gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-muted-foreground/40" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{MC.cancelByClient}</span>
                
              </span>
            </button>
            <button
              type="button"
              data-testid="cancel-kind-therapist"
              disabled={cancelAppointment.isPending}
              onClick={() => setCancelKind("therapist")}
              className="w-full flex items-start gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-muted-foreground/40" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{MC.cancelByTherapist}</span>
                
              </span>
            </button>
              {!isGroupSession && (
            <button
              type="button"
              data-testid="cancel-kind-no-show"
              disabled={cancelAppointment.isPending}
              onClick={() => setCancelKind("no_show")}
              className="w-full flex items-start gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-muted-foreground/40" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{MC.cancelNoShow}</span>
                
              </span>
            </button>
              )}
              <p className="pt-1 text-xs text-muted-foreground">{MC.cancelPolicy}: {MC.cancelPolicyValue.replace("{hours}", String(noticeHours))}</p>
            </div>
          ) : cancelRule.charge === "never" ? (
            <div className="space-y-3">
              <p data-testid="cancel-rule-note" className="text-sm text-muted-foreground">
                {cancelKind === "therapist" ? MC.cancelTherapistNote : MC.cancelEarly.replace("{hours}", String(noticeHours))}
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={() => setCancelKind(null)} disabled={cancelAppointment.isPending}>{t("common.back")}</Button>
                <Button data-testid="cancel-confirm-no-charge" variant="destructive" disabled={cancelAppointment.isPending}
                  onClick={() => handleStatusChange(cancelRule.status, true, cancelRule.reason)}>
                  {MC.confirmCancel}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p data-testid="cancel-rule-note" className="text-sm text-muted-foreground">
                {cancelKind === "no_show" ? MC.noShowAsk : MC.cancelLate.replace("{hours}", String(noticeHours))}
              </p>
            <button
              type="button"
              data-testid="cancel-charge"
              disabled={cancelAppointment.isPending}
              onClick={() => handleStatusChange(cancelRule.status, false, cancelRule.reason)}
              className="w-full flex items-start gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-muted-foreground/40" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{t("cancelSession.charge")}</span>
                <span className="block text-xs text-muted-foreground">{t("cancelSession.chargeDesc", { amount: `${cs}${Number(apt.price).toFixed(2)}` })}</span>
              </span>
            </button>
            <button
              type="button"
              data-testid="cancel-no-charge"
              disabled={cancelAppointment.isPending}
              onClick={() => handleStatusChange(cancelRule.status, true, cancelRule.reason)}
              className="w-full flex items-start gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-muted-foreground/40" />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{t("cancelSession.noCharge")}</span>
                <span className="block text-xs text-muted-foreground">{t("cancelSession.noChargeDesc")}</span>
              </span>
            </button>
              <Button variant="ghost" size="sm" onClick={() => setCancelKind(null)} disabled={cancelAppointment.isPending}>{t("common.back")}</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>


    </>
  );
}
