import { useGoogleExternalBlocks } from "@/hooks/useGoogleCalendar";
import { busySegmentsByDate, segmentAnchorHour, overlapsAnyRange, MEETING_SHARE_BESIDE_BUSY, type MinuteRange } from "@/lib/googleCalendarBlocks";
import { ExternalBusyBlock } from "@/components/calendar/ExternalBusyBlock";
import { googleCalendarText } from "@/i18n/googleCalendarText";
import { bookingShareUrl } from "@/lib/therapistProfile";
import { MeetingDurationInput } from "@/components/MeetingDurationInput";
import { durationFromEnd, meetingEndTime, parseMeetingDuration, parseNonnegativePrice, serviceMeetingDuration, timeMinutes } from "@/lib/meetingDuration";
import { AppLayout } from "@/components/AppLayout";
import { blockedRangeAfterStartChange } from "@/lib/blockedTimeRange";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { SessionDetailSheet } from "@/components/SessionDetailSheet";
import { ClientPicker } from "@/components/ClientPicker";
import { DatePicker } from "@/components/ui/date-time-picker";
import { TimePicker } from "@/components/ui/time-picker";
import { ChevronLeft, ChevronRight, ChevronRight as ChevronRightIcon, Plus, Repeat, CalendarOff, BarChart3, GripVertical, Users, Settings as SettingsIcon, UserPlus, Briefcase, CheckCircle2, Circle, Flag, Search, X as XIcon, AlertTriangle, CalendarDays, SlidersHorizontal, MoreHorizontal, ChevronDown, ExternalLink, Copy, PanelRightOpen, Ban, Rows2, Rows3, Check, User as UserIcon, Tag as TagIcon, Clock as ClockIcon, Wallet } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { Switch } from "@/components/ui/switch";
import {
  useCalendarDisplay, initialFilters, isFiltersActive,
  type CalendarFilters, type CalendarView,
} from "@/hooks/useCalendarDisplay";
import { matchesCalendarState } from "@/lib/calendarStateFilters";

import {
  isUrgent, toggleUrgent, isNew, markNew, markSeen,
  isRescheduled, markRescheduled, getSessionKind,
  typeColorClasses, typeDotClasses, statusOverlayClasses,
  type SessionKind,
} from "@/lib/calendarVisuals";
import { practiceClock, calendarDate, monthHiddenCount } from "@/lib/calendarClock";
import { withCanonicalGroup } from "@/lib/groupSessionSync";
import { fetchAllPages } from "@/lib/fetchAllPages";
import { QueryFeedback } from "@/components/QueryFeedback";
import { dedupeAppointmentsById } from "@/lib/calendarDedupe";
import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { format, parseISO, addDays, startOfWeek, isSameDay, isBefore, startOfDay, addMonths, startOfMonth, endOfMonth, endOfWeek, endOfDay, eachDayOfInterval, isSameMonth } from "date-fns";
import { getDateLocale } from "@/lib/dateLocale";
import { formatTime, formatScheduledTime } from "@/lib/timeFormat";
import {
  useAppointments, useCreateAppointment, useUpdateAppointment,
  useClients, useServices, useProfile, useCreateRecurringRule,
  useWorkingSchedule, useDaysOff, useCreateDayOff, useDeleteDayOff,
  useBulkCancelForDayOff, useCreateClient, useCreateService,
} from "@/hooks/useData";
import { useGroups, useGroupMembers, useCreateGroupSession } from "@/hooks/useGroups";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useCalendarPrefs, countActiveQuickFilters } from "@/hooks/useCalendarPrefs";
import { useExpectedPayments } from "@/hooks/useData";
import { unpaidPaymentRows, splitUnpaidRows } from "@/lib/unpaidPaymentRows";
import { calToolbarCopy } from "@/lib/calendarToolbarCopy";
import { isPaid as isPaidApt, isAwaiting as isAwaitingApt } from "@/lib/paymentClassifiers";
import { CreditCard, Link2, UserRound } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CALENDAR_BLOCK_BASE, CALENDAR_BLOCK_REQUEST, CALENDAR_CHIP_BASE } from "@/lib/calendarBlockStyles";
import { CalendarEventCard } from "@/components/calendar/CalendarEventCard";
import { isSessionInProgress, nowBadgeLabel } from "@/lib/sessionNow";
import { saveCalendarReturn, takeCalendarReturn } from "@/lib/calendarReturn";
import { getSessionStateStyle, SESSION_STATE_STYLES, SESSION_STATE_ORDER } from "@/lib/sessionStatusColors";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/i18n/LanguageContext";
import { ToastAction } from "@/components/ui/toast";
import { UnavailableTimeBlock } from "@/components/calendar/UnavailableTimeBlock";
import { RecurringBlockScopeDialog } from "@/components/calendar/RecurringBlockScopeDialog";
import { isRecurringBlock, plannedSeriesChange, type SeriesBlock, type SeriesScope } from "@/lib/blockedTimeSeries";
import { useCurrency } from "@/hooks/useCurrency";
import { useIsMobile } from "@/hooks/use-mobile";
import { useBookingRequests, type BookingRequestRow } from "@/hooks/useBookingInbox";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Inbox } from "lucide-react";
import { BookingInboxPanel } from "@/components/BookingInboxPanel";
import { SidebarSection } from "@/components/calendar/SidebarSection";
import { useNeedsAttention } from "@/hooks/useNeedsAttention";
import { usePendingGroupApplications } from "@/hooks/useGroups";
import { groupApplicationsPath, pendingApplicationRows, pendingApplicationsPath } from "@/lib/groupApplications";
import { dashboardText } from "@/i18n/dashboardText";
import { describeError } from "@/lib/errorMessages";
import { isValidOptionalEmail } from "@/lib/validateEmail";

const DAY_KEYS = ["day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat", "day.sun"] as const;

type LangKey = "en" | "uk" | "ru" | "fr" | "pl" | "de";
type BookingAvailabilityRule = {
  weekday?: number | null;
  is_enabled?: boolean | null;
  start_time?: string | null;
  end_time?: string | null;
  session_duration_minutes?: number | null;
  buffer_minutes?: number | null;
};

type PublicAvailabilityWindow = { start: number; end: number };
type PublicAvailabilityGap = { topPct: number; heightPct: number };

const NEW_COPY: Record<LangKey, {
  noClientsYet: string; addNewClient: string; noServicesYet: string; addNewService: string;
  createFirstTitle: string; createFirstDesc: string;
  stepAddClient: string; stepAddService: string; stepDateTime: string; stepSave: string;
  disabledHint: string;
  qaClientTitle: string; qaServiceTitle: string;
  clientName: string; clientEmail: string; clientPhone: string;
  serviceName: string; serviceDuration: string; servicePrice: string;
  saveClient: string; saveService: string; cancel: string;
  durationMin: string;
  durationTitle: string; durationHint: string; endBeforeStart: string;
  modalSubtitle: string;
  sessionTypeLabel: string; individualSession: string; groupSession: string;
  blockedTime: string; blockedStart: string; blockedEnd: string;
  ctaBlocked: string; blockedHint: string; blockedSummary: string; blockedCreated: string;
  timeAvailableAgain: string; blockDeleted: string; undo: string;
  participants: string;
  notesPlaceholder: string; notesGroupPlaceholder: string;
  ctaIndividual: string; ctaGroup: string;
  summaryWillCreate: string; summaryWillCreateGroup: string;
  doesNotRepeat: string; repeatHint: string; repeatUntil: string; repeatLabel: string;
}> = {
en: {
    noClientsYet: "No clients yet. Add your first client to create a session.",
    addNewClient: "Add new client",
    noServicesYet: "No services yet. Add your first service to continue.",
    addNewService: "Add new service",
    createFirstTitle: "Create your first session",
    createFirstDesc: "Add a client, choose a service, set the date and time, then save.",
    stepAddClient: "Add client", stepAddService: "Add service",
    stepDateTime: "Choose date & time", stepSave: "Save session",
    disabledHint: "Fill required fields to create a session.",
    qaClientTitle: "Add new client", qaServiceTitle: "Add new service",
    clientName: "Name", clientEmail: "Email (optional)", clientPhone: "Phone (optional)",
    serviceName: "Name", serviceDuration: "Duration", servicePrice: "Price",
    saveClient: "Save client", saveService: "Save service", cancel: "Cancel",
    durationMin: "min",
    durationTitle: "Duration", durationHint: "End time updates automatically", endBeforeStart: "End time must be later than start time.",
    modalSubtitle: "Schedule an individual or group session",
    sessionTypeLabel: "Session type",
    individualSession: "Individual session", groupSession: "Group session",
    participants: "Participants",
    notesPlaceholder: "Add a short note for the session",
    notesGroupPlaceholder: "Add a note for the group session",
    ctaIndividual: "Create session", ctaGroup: "Create group session",
    summaryWillCreate: "Will create session:",
    summaryWillCreateGroup: "Will create group session:",
    blockedTime: "Blocked time", blockedStart: "Start time", blockedEnd: "End time",
    ctaBlocked: "Save blocked time", blockedHint: "Choose a date and a time range to block.",
    blockedSummary: "Will block:", blockedCreated: "Blocked time saved",
    timeAvailableAgain: "Time is available again", blockDeleted: "Blocked time deleted", undo: "Undo",
    doesNotRepeat: "Does not repeat", repeatHint: "Leave empty to repeat without an end date.", repeatUntil: "Repeat until", repeatLabel: "Repeat appointment",
  },
  uk: {
    noClientsYet: "Ще немає клієнтів. Додайте першого клієнта, щоб створити сесію.",
    addNewClient: "Додати клієнта",
    noServicesYet: "Ще немає послуг. Додайте першу послугу, щоб продовжити.",
    addNewService: "Додати послугу",
    createFirstTitle: "Створіть першу сесію",
    createFirstDesc: "Додайте клієнта, оберіть послугу, встановіть дату й час та збережіть.",
    stepAddClient: "Додати клієнта", stepAddService: "Додати послугу",
    stepDateTime: "Обрати дату й час", stepSave: "Зберегти сесію",
    disabledHint: "Заповніть обовʼязкові поля, щоб створити сесію.",
    qaClientTitle: "Новий клієнт", qaServiceTitle: "Нова послуга",
    clientName: "Ім'я", clientEmail: "Email (необов'язково)", clientPhone: "Телефон (необов'язково)",
    serviceName: "Назва", serviceDuration: "Тривалість", servicePrice: "Ціна",
    saveClient: "Зберегти клієнта", saveService: "Зберегти послугу", cancel: "Скасувати",
    durationMin: "хв",
    durationTitle: "Тривалість", durationHint: "Час завершення оновлюється автоматично", endBeforeStart: "Час завершення має бути пізніше часу початку.",
    modalSubtitle: "Заплануйте індивідуальну або групову сесію",
    sessionTypeLabel: "Тип сесії",
    individualSession: "Індивідуальна сесія", groupSession: "Групова сесія",
    participants: "Учасники",
    notesPlaceholder: "Додайте коротку нотатку до сесії",
    notesGroupPlaceholder: "Додайте нотатку для групової сесії",
    ctaIndividual: "Створити сесію", ctaGroup: "Створити групову сесію",
    summaryWillCreate: "Буде створено сесію:",
    summaryWillCreateGroup: "Буде створено групову сесію:",
    blockedTime: "Недоступний час", blockedStart: "Початок", blockedEnd: "Кінець",
    ctaBlocked: "Зберегти недоступний час", blockedHint: "Оберіть дату та проміжок часу для блокування.",
    blockedSummary: "Буде заблоковано:", blockedCreated: "Недоступний час збережено",
    timeAvailableAgain: "Час знову доступний", blockDeleted: "Блок видалено", undo: "Скасувати",
    doesNotRepeat: "Не повторюється", repeatHint: "Залиште порожнім, щоб повторювати без дати завершення.", repeatUntil: "Повторювати до", repeatLabel: "Повторювати сесію",
  },
  ru: {
    noClientsYet: "Пока нет клиентов. Добавьте первого клиента, чтобы создать сессию.",
    addNewClient: "Добавить клиента",
    noServicesYet: "Пока нет услуг. Добавьте первую услугу, чтобы продолжить.",
    addNewService: "Добавить услугу",
    createFirstTitle: "Создайте первую сессию",
    createFirstDesc: "Добавьте клиента, выберите услугу, укажите дату и время, затем сохраните.",
    stepAddClient: "Добавить клиента", stepAddService: "Добавить услугу",
    stepDateTime: "Выбрать дату и время", stepSave: "Сохранить сессию",
    disabledHint: "Заполните обязательные поля, чтобы создать сессию.",
    qaClientTitle: "Новый клиент", qaServiceTitle: "Новая услуга",
    clientName: "Имя", clientEmail: "Email (необязательно)", clientPhone: "Телефон (необязательно)",
    serviceName: "Название", serviceDuration: "Длительность", servicePrice: "Цена",
    saveClient: "Сохранить клиента", saveService: "Сохранить услугу", cancel: "Отмена",
    durationMin: "мин",
    durationTitle: "Длительность", durationHint: "Время окончания обновляется автоматически", endBeforeStart: "Время окончания должно быть позже времени начала.",
    modalSubtitle: "Запланируйте индивидуальную или групповую сессию",
    sessionTypeLabel: "Тип сессии",
    individualSession: "Индивидуальная сессия", groupSession: "Групповая сессия",
    participants: "Участники",
    notesPlaceholder: "Добавьте короткую заметку к сессии",
    notesGroupPlaceholder: "Добавьте заметку к групповой сессии",
    ctaIndividual: "Создать сессию", ctaGroup: "Создать групповую сессию",
    summaryWillCreate: "Будет создана сессия:",
    summaryWillCreateGroup: "Будет создана групповая сессия:",
    blockedTime: "Недоступное время", blockedStart: "Начало", blockedEnd: "Окончание",
    ctaBlocked: "Сохранить недоступное время", blockedHint: "Выберите дату и промежуток времени для блокировки.",
    blockedSummary: "Будет заблокировано:", blockedCreated: "Недоступное время сохранено",
    timeAvailableAgain: "Время снова доступно", blockDeleted: "Блок удалён", undo: "Отменить",
    doesNotRepeat: "Не повторяется", repeatHint: "Оставьте пустым, чтобы повторять без даты окончания.", repeatUntil: "Повторять до", repeatLabel: "Повторять сессию",
  },
  fr: {
    noClientsYet: "Aucun client. Ajoutez votre premier client pour créer une séance.",
    addNewClient: "Ajouter un client",
    noServicesYet: "Aucun service. Ajoutez votre premier service pour continuer.",
    addNewService: "Ajouter un service",
    createFirstTitle: "Créez votre première séance",
    createFirstDesc: "Ajoutez un client, choisissez un service, définissez la date et l'heure, puis enregistrez.",
    stepAddClient: "Ajouter un client", stepAddService: "Ajouter un service",
    stepDateTime: "Choisir date et heure", stepSave: "Enregistrer la séance",
    disabledHint: "Remplissez les champs requis pour créer une séance.",
    qaClientTitle: "Nouveau client", qaServiceTitle: "Nouveau service",
    clientName: "Nom", clientEmail: "Email (optionnel)", clientPhone: "Téléphone (optionnel)",
    serviceName: "Nom", serviceDuration: "Durée", servicePrice: "Prix",
    saveClient: "Enregistrer", saveService: "Enregistrer", cancel: "Annuler",
    durationMin: "min",
    durationTitle: "Durée", durationHint: "L'heure de fin est mise à jour automatiquement", endBeforeStart: "L'heure de fin doit être postérieure à l'heure de début.",
    modalSubtitle: "Planifiez une séance individuelle ou de groupe",
    sessionTypeLabel: "Type de séance",
    individualSession: "Séance individuelle", groupSession: "Séance de groupe",
    participants: "Participants",
    notesPlaceholder: "Ajoutez une courte note pour la séance",
    notesGroupPlaceholder: "Ajoutez une note pour la séance de groupe",
    ctaIndividual: "Créer la séance", ctaGroup: "Créer la séance de groupe",
    summaryWillCreate: "Séance à créer :",
    summaryWillCreateGroup: "Séance de groupe à créer :",
    blockedTime: "Période bloquée", blockedStart: "Heure de début", blockedEnd: "Heure de fin",
    ctaBlocked: "Enregistrer la période bloquée", blockedHint: "Choisissez une date et une plage horaire à bloquer.",
    blockedSummary: "Sera bloqué :", blockedCreated: "Période bloquée enregistrée",
    timeAvailableAgain: "La période est de nouveau disponible", blockDeleted: "Blocage supprimé", undo: "Annuler",
    doesNotRepeat: "Ne se répète pas", repeatHint: "Laissez vide pour répéter sans date de fin.", repeatUntil: "Répéter jusqu'au", repeatLabel: "Répéter le rendez-vous",
  },
  pl: {
    noClientsYet: "Brak klientów. Dodaj pierwszego klienta, aby utworzyć sesję.",
    addNewClient: "Dodaj klienta",
    noServicesYet: "Brak usług. Dodaj pierwszą usługę, aby kontynuować.",
    addNewService: "Dodaj usługę",
    createFirstTitle: "Utwórz pierwszą sesję",
    createFirstDesc: "Dodaj klienta, wybierz usługę, ustaw datę i godzinę, a następnie zapisz.",
    stepAddClient: "Dodaj klienta", stepAddService: "Dodaj usługę",
    stepDateTime: "Wybierz datę i godzinę", stepSave: "Zapisz sesję",
    disabledHint: "Wypełnij wymagane pola, aby utworzyć sesję.",
    qaClientTitle: "Nowy klient", qaServiceTitle: "Nowa usługa",
    clientName: "Imię", clientEmail: "Email (opcjonalnie)", clientPhone: "Telefon (opcjonalnie)",
    serviceName: "Nazwa", serviceDuration: "Czas trwania", servicePrice: "Cena",
    saveClient: "Zapisz klienta", saveService: "Zapisz usługę", cancel: "Anuluj",
    durationMin: "min",
    durationTitle: "Czas trwania", durationHint: "Godzina zakończenia aktualizuje się automatycznie", endBeforeStart: "Godzina zakończenia musi być późniejsza niż rozpoczęcia.",
    modalSubtitle: "Zaplanuj sesję indywidualną lub grupową",
    sessionTypeLabel: "Typ sesji",
    individualSession: "Sesja indywidualna", groupSession: "Sesja grupowa",
    participants: "Uczestnicy",
    notesPlaceholder: "Dodaj krótką notatkę do sesji",
    notesGroupPlaceholder: "Dodaj notatkę do sesji grupowej",
    ctaIndividual: "Utwórz sesję", ctaGroup: "Utwórz sesję grupową",
    summaryWillCreate: "Zostanie utworzona sesja:",
    summaryWillCreateGroup: "Zostanie utworzona sesja grupowa:",
    blockedTime: "Czas zablokowany", blockedStart: "Godzina rozpoczęcia", blockedEnd: "Godzina zakończenia",
    ctaBlocked: "Zapisz zablokowany czas", blockedHint: "Wybierz datę i zakres godzin do zablokowania.",
    blockedSummary: "Zostanie zablokowane:", blockedCreated: "Zablokowany czas zapisany",
    timeAvailableAgain: "Czas jest znów dostępny", blockDeleted: "Blokada usunięta", undo: "Cofnij",
    doesNotRepeat: "Nie powtarza się", repeatHint: "Pozostaw puste, aby powtarzać bez daty zakończenia.", repeatUntil: "Powtarzaj do", repeatLabel: "Powtarzaj wizytę",
  },
  de: {
    noClientsYet: "Noch keine Kunden. Fügen Sie Ihren ersten Kunden hinzu, um einen Termin zu erstellen.",
    addNewClient: "Neuen Kunden hinzufügen",
    noServicesYet: "Noch keine Dienstleistungen. Fügen Sie Ihre erste Dienstleistung hinzu, um fortzufahren.",
    addNewService: "Neue Dienstleistung hinzufügen",
    createFirstTitle: "Erstellen Sie Ihren ersten Termin",
    createFirstDesc: "Fügen Sie einen Kunden hinzu, wählen Sie eine Dienstleistung, legen Sie Datum und Uhrzeit fest und speichern Sie.",
    stepAddClient: "Kunden hinzufügen", stepAddService: "Dienstleistung hinzufügen",
    stepDateTime: "Datum & Uhrzeit wählen", stepSave: "Termin speichern",
    disabledHint: "Füllen Sie die Pflichtfelder aus, um einen Termin zu erstellen.",
    qaClientTitle: "Neuen Kunden hinzufügen", qaServiceTitle: "Neue Dienstleistung hinzufügen",
    clientName: "Name", clientEmail: "E-Mail (optional)", clientPhone: "Telefon (optional)",
    serviceName: "Name", serviceDuration: "Dauer", servicePrice: "Preis",
    saveClient: "Kunden speichern", saveService: "Dienstleistung speichern", cancel: "Abbrechen",
    durationMin: "Min.",
    durationTitle: "Dauer", durationHint: "Endzeit wird automatisch aktualisiert", endBeforeStart: "Endzeit muss nach der Startzeit liegen.",
    modalSubtitle: "Einen Einzel- oder Gruppentermin planen",
    sessionTypeLabel: "Termintyp",
    individualSession: "Einzeltermin", groupSession: "Gruppentermin",
    participants: "Teilnehmer",
    notesPlaceholder: "Kurze Notiz zum Termin hinzufügen",
    notesGroupPlaceholder: "Notiz zum Gruppentermin hinzufügen",
    ctaIndividual: "Termin erstellen", ctaGroup: "Gruppentermin erstellen",
    summaryWillCreate: "Wird Termin erstellen:",
    summaryWillCreateGroup: "Wird Gruppentermin erstellen:",
    blockedTime: "Blockierte Zeit", blockedStart: "Startzeit", blockedEnd: "Endzeit",
    ctaBlocked: "Blockierte Zeit speichern", blockedHint: "Wählen Sie ein Datum und einen Zeitraum zum Blockieren.",
    blockedSummary: "Wird blockiert:", blockedCreated: "Blockierte Zeit gespeichert",
    timeAvailableAgain: "Zeit ist wieder verfügbar", blockDeleted: "Blockierte Zeit gelöscht", undo: "Rückgängig",
    doesNotRepeat: "Wiederholt sich nicht", repeatHint: "Leer lassen, um ohne Enddatum zu wiederholen.", repeatUntil: "Wiederholen bis", repeatLabel: "Termin wiederholen",
  },
};



type Density = "compact" | "cozy" | "comfortable";
function useDensity(): Density {
  const [d, setD] = useState<Density>(() => {
    if (typeof window === "undefined") return "cozy";
    const h = window.innerHeight;
    return h < 760 ? "compact" : h < 1000 ? "cozy" : "comfortable";
  });
  useEffect(() => {
    const onResize = () => {
      const h = window.innerHeight;
      setD(h < 760 ? "compact" : h < 1000 ? "cozy" : "comfortable");
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return d;
}

export default function CalendarPage() {
  useEffect(() => { import("@/lib/analytics").then(({ track }) => track("calendar_opened")); }, []);
  const density = useDensity();
  const D = {
    pad: density === "compact" ? "px-4 pt-2 pb-3 sm:px-5" : density === "cozy" ? "px-4 pt-3 pb-4 sm:px-5" : "px-5 pt-4 pb-5 sm:px-6",
    gap: density === "compact" ? "space-y-2" : density === "cozy" ? "space-y-3" : "space-y-4",
    field: density === "compact" ? "h-10" : density === "cozy" ? "h-11" : "h-12",
    pill: density === "compact" ? "h-8" : density === "cozy" ? "h-9" : "h-10",
    cta: density === "compact" ? "h-11" : density === "cozy" ? "h-12" : "h-12",
    title: density === "compact" ? "text-base" : density === "cozy" ? "text-lg" : "text-xl",
    subtitle: density !== "compact",
    notes: density === "compact" ? "min-h-[44px]" : density === "cozy" ? "min-h-[56px]" : "min-h-[72px]",
    label: density === "compact" ? "space-y-1" : "space-y-1.5",
    headPad: density === "compact" ? "px-4 pt-2 pb-0 sm:px-5" : density === "cozy" ? "px-4 pt-3 pb-1 sm:px-5" : "px-5 pt-4 pb-1 sm:px-6",
    maxW: density === "comfortable" ? "sm:max-w-[640px]" : "sm:max-w-[600px]",
  };
  const [currentDate, setCurrentDate] = useState(new Date());

  const appointmentsRange = useMemo(() => {
    // Quantize to month so week-navigation reuses the cached window
    const anchor = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const from = format(addDays(anchor, -60), "yyyy-MM-dd") + "T00:00:00Z";
    const to = format(addDays(anchor, 240), "yyyy-MM-dd") + "T23:59:59.999Z";
    return { from, to };
  }, [currentDate.getFullYear(), currentDate.getMonth()]);
  // Same window as meetings, so every date the Calendar can show has its busy time loaded.
  const { data: externalBlocks = [] } = useGoogleExternalBlocks(appointmentsRange);
  const externalBusyByDate = useMemo(() => busySegmentsByDate(externalBlocks), [externalBlocks]);
  const { data: appointments = [], isPending: appointmentsPending, error: appointmentsError, refetch: retryAppointments } = useAppointments(appointmentsRange);
  const { data: bookingRequests = [] } = useBookingRequests();
  const navigate = useNavigate();

  // Calendar view + filters + inbox drawer
  const { view, setView } = useCalendarDisplay();
  const [filters, setFilters] = useState<CalendarFilters>(initialFilters);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [, setVisualsTick] = useState(0);
  useEffect(() => {
    const onChange = () => setVisualsTick(t => t + 1);
    window.addEventListener("calendar-visuals-changed", onChange);
    return () => window.removeEventListener("calendar-visuals-changed", onChange);
  }, []);
  const filtersActive = isFiltersActive(filters);
  const clearFilters = () => setFilters(initialFilters);
  const pendingRequests = useMemo(
    () => bookingRequests.filter(r => r.status === "pending" || r.status === "needs_linking"),
    [bookingRequests],
  );
  const { data: clients = [] } = useClients();
  const activeClients = useMemo(() => (clients as any[]).filter((c: any) => c.status !== "archived"), [clients]);
  const { data: services = [] } = useServices();
  const { data: profile } = useProfile();
  const { data: workingSchedule = [] } = useWorkingSchedule();
  const { data: daysOff = [] } = useDaysOff();
  const { user } = useAuth();
  const { prefs: calPrefs, update: updateCalPrefs, setFilters: setQuickFilters, resetFilters: resetQuickFilters } = useCalendarPrefs(user?.id);
  const quickFilterCount = countActiveQuickFilters(calPrefs.filters);
  const { data: expectedDebts = [], isPending: expectedDebtsPending, error: expectedDebtsError } = useExpectedPayments();
  // Same participant-level ledger as Payments → Unpaid, so counts always match.
  const unpaidMeetings = useMemo(() => unpaidPaymentRows(expectedDebts as any[]), [expectedDebts]);
  const [viewPanelOpen, setViewPanelOpen] = useState(false);
  const { data: bookingLinkRow } = useQuery({
    queryKey: ["booking-link-url", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data } = await supabase.from("booking_links").select("slug, token, is_active").eq("user_id", user!.id).maybeSingle();
      return data as { slug?: string | null; token?: string | null; is_active?: boolean } | null;
    },
  });
  const bookingHandle = bookingLinkRow?.slug || bookingLinkRow?.token || "";
  const { data: bookingAvailability = [] } = useQuery({
    queryKey: ["booking-availability-rules", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      if (!user?.id) return [];
      const { data } = await supabase
        .from("booking_availability")
        .select("weekday, is_enabled, start_time, end_time, session_duration_minutes, buffer_minutes")
        .eq("user_id", user.id)
        .order("weekday");
      return data || [];
    },
  });
  const firstBookingRule = (bookingAvailability as BookingAvailabilityRule[])[0];
  const bookingSessionDurationValue = Number(firstBookingRule?.session_duration_minutes) || 0;
  const bookingSessionDuration = bookingSessionDurationValue > 0 ? Math.max(15, bookingSessionDurationValue) : null;
  const bufferMinutes = Math.max(0, Number(firstBookingRule?.buffer_minutes) || 0);
  const createAppointment = useCreateAppointment();
  const updateAppointment = useUpdateAppointment();
  const createRecurringRule = useCreateRecurringRule();
  const createDayOff = useCreateDayOff();
  const deleteDayOff = useDeleteDayOff();
  const bulkCancel = useBulkCancelForDayOff();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { t, lang } = useLanguage();
  const googleText = googleCalendarText(lang as string);
  const bookingUrl = bookingHandle ? bookingShareUrl(bookingHandle, lang) : "";
  const dateLocale = getDateLocale(lang);
  const { symbol: cs } = useCurrency();
  const CT = calToolbarCopy(lang);

  // Drag-and-drop state
  const [dragAptId, setDragAptId] = useState<string | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);
  const [dragBlockId, setDragBlockId] = useState<string | null>(null);
  const [recurMoveOpen, setRecurMoveOpen] = useState(false);
  const pendingMove = useRef<{ aptId: string; newDate: string; newTime: string } | null>(null);
  const submittingRef = useRef(false);

  // Calendar settings from profile
  const startHour = parseInt((profile as any)?.work_hours_start || "09") || 9;
  const endHour = parseInt((profile as any)?.work_hours_end || "18") || 18;
  const use12h = (profile as any)?.time_format === "12h";
  // The internal calendar always covers the full day (00:00–24:00) so the
  // therapist can view/create events at any hour. The grid scrolls vertically
  // and starts near the working day (see initial-scroll effect below).
  const displayStart = 0;
  const displayEnd = 24;
  const hours = Array.from({ length: displayEnd - displayStart }, (_, i) => i + displayStart);

  // --- Responsive grid sizing -------------------------------------------------
  // The time grid stretches to the available height; hour rows are sized from
  // the measured viewport so a normal working day fits without inner scrolling.
  const gridDensity = calPrefs.density;
  const gridMode = calPrefs.gridMode;

  const MIN_ROW_H = gridDensity === "compact" ? 32 : 44;
  const MAX_ROW_H = gridDensity === "compact" ? 56 : 88;
  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const gridHeadRef = useRef<HTMLTableSectionElement | null>(null);
  const [rowHeight, setRowHeight] = useState(60);
  const [needsInnerScroll, setNeedsInnerScroll] = useState(false);

  useEffect(() => {
    const el = gridScrollRef.current;
    if (!el) return;
    const recalc = () => {
      const headH = gridHeadRef.current?.getBoundingClientRect().height ?? 56;
      const avail = el.clientHeight - headH;
      const rows = hours.length || 1;
      if (avail <= 0) return;
      if (gridMode === "scroll") {
        const fixed = gridDensity === "compact" ? 40 : 60;
        setRowHeight(prev => (prev !== fixed ? fixed : prev));
        setNeedsInnerScroll(fixed * rows > avail + 1);
        return;
      }
      const next = Math.min(MAX_ROW_H, Math.max(MIN_ROW_H, Math.floor(avail / rows)));
      setRowHeight(prev => (Math.abs(prev - next) >= 1 ? next : prev));
      setNeedsInnerScroll(next * rows > avail + 1);
    };
    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    window.addEventListener("resize", recalc);
    window.addEventListener("orientationchange", recalc);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", recalc);
      window.removeEventListener("orientationchange", recalc);
    };
  }, [hours.length, MIN_ROW_H, MAX_ROW_H, gridMode, gridDensity]);

  // Start the viewport at the working day (fallback 08:00) — the user can still
  // scroll up to 00:00 and down to 24:00.
  const didInitialScroll = useRef(false);
  const returnState = useRef(takeCalendarReturn());
  useEffect(() => {
    const r = returnState.current;
    if (!r) return;
    const d = new Date(r.date);
    if (!isNaN(d.getTime())) setCurrentDate(d);
    if (r.filters && typeof r.filters === "object") setFilters({ ...initialFilters, ...(r.filters as any) });
  }, []);
  useEffect(() => {
    const el = gridScrollRef.current;
    if (!el || didInitialScroll.current || rowHeight <= 0) return;
    const firstHour = Math.max(0, Math.min(startHour, 8));
    el.scrollTop = returnState.current ? returnState.current.scrollTop : firstHour * rowHeight;
    didInitialScroll.current = true;
  }, [rowHeight, startHour]);






  // Build schedule map: day_of_week -> { is_working, start_time, end_time }
  const scheduleMap = useMemo(() => {
    const map: Record<number, { is_working: boolean; start_time: string; end_time: string }> = {};
    if (workingSchedule.length > 0) {
      for (const ws of workingSchedule) {
        map[ws.day_of_week] = { is_working: ws.is_working, start_time: ws.start_time, end_time: ws.end_time };
      }
    }
    return map;
  }, [workingSchedule]);

  // Build days off set
  const daysOffSet = useMemo(() => {
    const set = new Set<string>();
    for (const d of daysOff as any[]) {
      if (d.is_non_working) set.add(d.date);
    }
    return set;
  }, [daysOff]);

  // Blocked time ranges (partial-day blocks) keyed by date string
  const blockedRanges = useMemo(() => {
    const map: Record<string, Array<{ start: string; end: string }>> = {};
    for (const d of daysOff as any[]) {
      if (d.type !== "blocked_time" || !d.custom_start_time || !d.custom_end_time) continue;
      (map[d.date] ||= []).push({
        start: String(d.custom_start_time).slice(0, 5),
        end: String(d.custom_end_time).slice(0, 5),
      });
    }
    return map;
  }, [daysOff]);

  // Blocked-time records (with ids) grouped by date for interactive blocks
  const blockedBlocksByDate = useMemo(() => {
    const map: Record<string, SeriesBlock[]> = {};
    for (const d of daysOff as any[]) {
      if (d.type !== "blocked_time" || !d.custom_start_time || !d.custom_end_time) continue;
      (map[d.date] ||= []).push({
        id: d.id,
        seriesId: d.series_id ?? null,
        date: d.date,
        start: String(d.custom_start_time).slice(0, 5),
        end: String(d.custom_end_time).slice(0, 5),
      });
    }
    return map;
  }, [daysOff]);

  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  const getDayOfWeek = (date: Date) => {
    const d = date.getDay();
    return d === 0 ? 7 : d; // 1=Mon, 7=Sun
  };

  const isDayOff = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return daysOffSet.has(dateStr);
  };

  const isDayWorking = (date: Date) => {
    if (isDayOff(date)) return false;
    const dow = getDayOfWeek(date);
    if (scheduleMap[dow] !== undefined) return scheduleMap[dow].is_working;
    return dow <= 5; // Default Mon-Fri
  };

  const publicAvailabilityWindows = useCallback((date: Date): PublicAvailabilityWindow[] => {
    if (isDayOff(date)) return [];

    const rules = bookingAvailability as BookingAvailabilityRule[];
    const hasRules = rules.some((rule) => rule.is_enabled === true);
    if (hasRules) {
      const weekday = date.getDay(); // booking_availability.weekday: 0=Sun..6=Sat
      return rules
        .filter((rule) => rule.is_enabled === true && rule.weekday === weekday)
        .map((rule) => ({
          start: toMin(String(rule.start_time || "09:00").slice(0, 5)),
          end: toMin(String(rule.end_time || "18:00").slice(0, 5)),
        }))
        .filter((window) => window.end > window.start);
    }

    const dow = getDayOfWeek(date);
    const sched = scheduleMap[dow];
    if (sched) {
      if (!sched.is_working) return [];
      return [{
        start: toMin(String(sched.start_time || "09:00").slice(0, 5)),
        end: toMin(String(sched.end_time || "18:00").slice(0, 5)),
      }].filter((window) => window.end > window.start);
    }

    if (dow > 5) return [];
    return [{ start: startHour * 60, end: endHour * 60 }].filter((window) => window.end > window.start);
  }, [bookingAvailability, daysOffSet, scheduleMap, startHour, endHour]);

  const isOutsidePublicBookingRange = useCallback((date: Date, start: string, durationMinutes: number) => {
    const startMinutes = toMin(start);
    const endMinutes = startMinutes + durationMinutes;
    if (!Number.isFinite(startMinutes) || !Number.isFinite(endMinutes) || endMinutes <= startMinutes) return false;
    const windows = publicAvailabilityWindows(date);
    return !windows.some((window) => startMinutes >= window.start && endMinutes <= window.end);
  }, [publicAvailabilityWindows]);

  const publicBookingGapsForRange = useCallback((date: Date, rangeStart: number, rangeEnd: number): PublicAvailabilityGap[] => {
    const windows = publicAvailabilityWindows(date)
      .map((window) => ({
        start: Math.max(window.start, rangeStart),
        end: Math.min(window.end, rangeEnd),
      }))
      .filter((window) => window.end > window.start)
      .sort((a, b) => a.start - b.start);

    const gaps: Array<{ start: number; end: number }> = [];
    let cursor = rangeStart;
    for (const window of windows) {
      if (window.start > cursor) gaps.push({ start: cursor, end: window.start });
      cursor = Math.max(cursor, window.end);
    }
    if (cursor < rangeEnd) gaps.push({ start: cursor, end: rangeEnd });
    const total = Math.max(1, rangeEnd - rangeStart);

    return gaps.map((gap) => ({
      topPct: ((gap.start - rangeStart) / total) * 100,
      heightPct: ((gap.end - gap.start) / total) * 100,
    }));
  }, [publicAvailabilityWindows]);

  const publicBookingGapsForHour = useCallback((date: Date, hour: number): PublicAvailabilityGap[] => {
    return publicBookingGapsForRange(date, hour * 60, hour * 60 + 60);
  }, [publicBookingGapsForRange]);

  const publicBookingGapsForDay = useCallback((date: Date): PublicAvailabilityGap[] => {
    return publicBookingGapsForRange(date, 0, 24 * 60);
  }, [publicBookingGapsForRange]);

  const hasUnavailableBlockConflict = (date: string, time: string, durationMinutes: number) => {
    const ranges = blockedRanges[date];
    if (!ranges || ranges.length === 0) return false;
    const start = toMin(time);
    const end = start + durationMinutes;
    return ranges.some((range) => toMin(range.start) < end && toMin(range.end) > start);
  };

  const hasConflict = (date: string, time: string, durationMinutes: number, excludeId?: string) => {
    const newStart = new Date(`${date}T${time}:00Z`).getTime();
    const dur = Number(durationMinutes);
    if (!Number.isFinite(newStart) || !Number.isFinite(dur) || dur <= 0) return false;
    const newEnd = newStart + dur * 60 * 1000;
    // Only actively-scheduled future-blocking sessions count as conflicts.
    // Completed / cancelled / no-show sessions are historical records and
    // must not block new slots, otherwise dense seeded data makes every
    // slot appear "occupied" even when the calendar cell is visually empty.
    const BLOCKING = new Set(["scheduled", "confirmed", "reminder_sent"]);
    // Dedupe by id to neutralize duplicate rows from realtime cache races.
    const seen = new Set<string>();
    return (appointments as any[]).some((apt: any) => {
      if (!apt?.id || !apt?.scheduled_at) return false;
      if (seen.has(apt.id)) return false;
      seen.add(apt.id);
      if (excludeId && apt.id === excludeId) return false;
      if (!BLOCKING.has(apt.status)) return false;
      const aptStart = new Date(apt.scheduled_at).getTime();
      const aptDur = Number(apt.duration_minutes);
      if (!Number.isFinite(aptStart) || !Number.isFinite(aptDur) || aptDur <= 0) return false;
      const aptEnd = aptStart + aptDur * 60 * 1000;
      return newStart < aptEnd && newEnd > aptStart;
    });
  };

  /**
   * Real overlap check for the create form. Returns a human-readable label of
   * the blocking entity, or null when the interval is free.
   * Overlap rule: newStart < existingEnd AND newEnd > existingStart
   * (adjacent intervals never conflict). Cancelled / completed / no-show
   * sessions and Public Booking Availability never block internal scheduling.
   */
  const findConflict = (
    date: string,
    time: string,
    durationMinutes: number,
    excludeId?: string,
  ): string | null => {
    const dur = Number(durationMinutes);
    if (!date || !time || !Number.isFinite(dur) || dur <= 0) return null;
    const newStart = toMin(time);
    const newEnd = newStart + dur;
    const fmt = (mins: number) =>
      formatTime(`${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`, use12h);

    const BLOCKING = new Set(["scheduled", "confirmed", "reminder_sent"]);
    const seen = new Set<string>();
    for (const apt of appointments as any[]) {
      if (!apt?.id || !apt?.scheduled_at) continue;
      if (seen.has(apt.id)) continue;
      seen.add(apt.id);
      if (excludeId && apt.id === excludeId) continue;
      if (!BLOCKING.has(apt.status)) continue;
      const d = new Date(apt.scheduled_at);
      if (toUTCDateStr(d) !== date) continue;
      const aptStart = d.getUTCHours() * 60 + d.getUTCMinutes();
      const aptDur = Number(apt.duration_minutes);
      if (!Number.isFinite(aptDur) || aptDur <= 0) continue;
      const aptEnd = aptStart + aptDur;
      if (newStart < aptEnd && newEnd > aptStart) {
        const who = apt.clients?.name || apt.group_sessions?.groups?.name || "";
        return `${t("calendar.doubleBooking")}: ${fmt(aptStart)}–${fmt(aptEnd)}${who ? ` · ${who}` : ""}`;
      }
    }

    for (const req of pendingRequests as any[]) {
      if (!req?.requested_slot_at) continue;
      if (!["pending", "needs_linking"].includes(req.status)) continue;
      const d = new Date(req.requested_slot_at);
      if (toUTCDateStr(d) !== date) continue;
      const rs = d.getUTCHours() * 60 + d.getUTCMinutes();
      const re = rs + (Number(req.duration_minutes) || 60);
      if (newStart < re && newEnd > rs) {
        return `${t("calendar.doubleBooking")}: ${fmt(rs)}–${fmt(re)} · ${(t as any)("booking.pendingRequest") || "Booking request"}`;
      }
    }

    for (const range of blockedRanges[date] || []) {
      const bs = toMin(range.start);
      const be = toMin(range.end);
      if (newStart < be && newEnd > bs) {
        return `${t("calendar.doubleBooking")}: ${fmt(bs)}–${fmt(be)} · ${(t as any)("calendar.blockedTime") || "Unavailable time"}`;
      }
    }
    return null;
  };




  const [createOpen, setCreateOpen] = useState(false);
  const [detailApt, setDetailApt] = useState<any>(null);
  const [sessionSheetOpen, setSessionSheetOpen] = useState(false);
  const [dayOffConfirm, setDayOffConfirm] = useState<{ date: Date; affectedApts: any[] } | null>(null);

  const [form, setForm] = useState({ client_id: "", service_id: "", date: "", time: "09:00", notes: "" });
  const [serviceError, setServiceError] = useState(false);

  // Blocked time state (no client / service / session is created)
  const [isBlockedTime, setIsBlockedTime] = useState(false);
  const [blockEnd, setBlockEnd] = useState("10:00");
  const [startTimeOpen, setStartTimeOpen] = useState(false);
  const [endTimeOpen, setEndTimeOpen] = useState(false);
  const [endOverride, setEndOverride] = useState<string | null>(null);
  const [durationDraft, setDurationDraft] = useState("60");
  useEffect(() => {
    if (!createOpen) {
      setDurationDraft("60");
      setEndOverride(null);
    }
  }, [createOpen]);
  const toMinutes = timeMinutes;
  const applyStartTime = (value: string) => {
    setForm(f => ({ ...f, time: value }));
    if (isBlockedTime) {
      // Keep the chosen end of an unavailable block; moving the start must not
      // push the end later (e.g. 11:00–13:00 silently becoming 11:00–15:00).
      const next = blockedRangeAfterStartChange(value, blockEnd);
      setBlockEnd(next.end);
      setEndOverride(next.end);
      if (next.duration !== null) setDurationDraft(String(next.duration));
      return;
    }
    const duration = parseMeetingDuration(durationDraft);
    const end = duration === null ? null : meetingEndTime(value, duration);
    if (end) setBlockEnd(end);
    setEndOverride(end);
  };
  const applyEndTime = (value: string) => {
    setBlockEnd(value);
    setEndOverride(value);
    setDurationDraft(String(durationFromEnd(form.time, value) ?? ""));
  };
  const applyDuration = (value: string) => {
    setDurationDraft(value);
    const duration = parseMeetingDuration(value);
    const end = duration === null ? null : meetingEndTime(form.time, duration);
    if (end) setBlockEnd(end);
    setEndOverride(end);
  };

  // Group session state
  const [isGroupSession, setIsGroupSession] = useState(false);
  const [groupId, setGroupId] = useState("");
  const { data: groups = [] } = useGroups();
  const activeGroups = useMemo(() => groups.filter((g: any) => g.status === "active"), [groups]);
  const { data: groupMembers = [] } = useGroupMembers(groupId || undefined);
  const createGroupSession = useCreateGroupSession();

  // Recurring form state
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurInterval, setRecurInterval] = useState(1);
  const [recurDays, setRecurDays] = useState<number[]>([1]);
  const [recurEndDate, setRecurEndDate] = useState("");

  // Localized copy for new empty-state / onboarding UI inside the create modal
  const L = NEW_COPY[(["en", "uk", "ru", "fr", "pl", "de"].includes(lang as any) ? lang : "en") as LangKey];

  // Quick-add nested dialogs (open from inside the create-session modal,
  // form state is preserved because it lives in the parent component).
  const createClient = useCreateClient();
  const createService = useCreateService();
  const [qaClientOpen, setQaClientOpen] = useState(false);
  const [qaServiceOpen, setQaServiceOpen] = useState(false);
  const [qaClient, setQaClient] = useState({ name: "", email: "", phone: "" });
  const [qaEmailError, setQaEmailError] = useState<string | null>(null);
  const [qaService, setQaService] = useState({ name: "", duration_minutes: "60", price: "0" });

  const handleQuickAddClient = async () => {
    const name = qaClient.name.trim();
    if (!name) return;
    if (!isValidOptionalEmail(qaClient.email)) {
      setQaEmailError(t("errors.validation.invalidEmail"));
      return;
    }
    try {
      const c: any = await createClient.mutateAsync({
        name,
        email: qaClient.email.trim() || undefined,
        phone: qaClient.phone.trim() || undefined,
      });
      // Push into the clients cache immediately so the Select can render
      // the new option on the same tick (invalidate refetch is async).
      qc.setQueriesData({ queryKey: ["clients"] }, (prev: any) =>
        prev ? [...prev, c] : [c],
      );
      setForm(f => ({ ...f, client_id: c.id }));
      setQaClient({ name: "", email: "", phone: "" });
      setQaEmailError(null);
      setQaClientOpen(false);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleQuickAddService = async () => {
    const name = qaService.name.trim();
    if (!name || parseMeetingDuration(qaService.duration_minutes) === null || parseNonnegativePrice(qaService.price) === null) return;
    try {
      const s: any = await createService.mutateAsync({
        name,
        duration_minutes: Number(qaService.duration_minutes),
        price: Number(qaService.price || 0),
      });
      qc.setQueriesData({ queryKey: ["services"] }, (prev: any) =>
        prev ? [...prev, s] : [s],
      );
      setForm(f => ({ ...f, service_id: s.id }));
      applyDuration(serviceMeetingDuration(s));
      setServiceError(false);
      setQaService({ name: "", duration_minutes: "60", price: "0" });
      setQaServiceOpen(false);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };


  const isMobile = useIsMobile();
  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const effectiveView: CalendarView = isMobile ? "day" : view;
  // Time-grid days (day or week view). Month view uses its own grid below.
  const days = effectiveView === "day" ? [currentDate] : weekDays;

  // Period selection (for analytics + month grid)
  const periodStart = useMemo(() => {
    if (effectiveView === "day") return startOfDay(currentDate);
    if (effectiveView === "month") return startOfMonth(currentDate);
    return weekStart;
  }, [effectiveView, currentDate, weekStart]);
  const periodEnd = useMemo(() => {
    if (effectiveView === "day") return endOfDay(currentDate);
    if (effectiveView === "month") return endOfMonth(currentDate);
    return endOfDay(addDays(weekStart, 6));
  }, [effectiveView, currentDate, weekStart]);
  const periodDays = useMemo(
    () => eachDayOfInterval({ start: periodStart, end: periodEnd }),
    [periodStart, periodEnd],
  );
  // Full month grid (Mon-Sun rows) for month view
  const monthGridDays = useMemo(() => {
    if (effectiveView !== "month") return [] as Date[];
    const gridStart = startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 });
    const gridEnd = endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 });
    return eachDayOfInterval({ start: gridStart, end: gridEnd });
  }, [effectiveView, currentDate]);

  const toggleRecurDay = (d: number) => {
    setRecurDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d].sort());
  };

  // Validation for create — uses the actual selected interval (explicit end
  // time, duration preset or service duration) and recalculates on any change.
  const createValidation = useMemo(() => {
    if (!form.date || !form.time) return null;
    const duration = isBlockedTime ? durationFromEnd(form.time, blockEnd) : parseMeetingDuration(durationDraft);
    if (duration === null) return null;
    return findConflict(form.date, form.time, duration);
  }, [form.date, form.time, durationDraft, isBlockedTime, blockEnd, appointments, pendingRequests, blockedRanges]);

  const createAvailabilityNotice = useMemo(() => {
    if (isBlockedTime || !form.date || !form.time) return null;
    const duration = parseMeetingDuration(durationDraft);
    if (duration === null) return null;
    return isOutsidePublicBookingRange(new Date(`${form.date}T00:00:00`), form.time, duration)
      ? ((t as any)("calendar.outsidePublicBookingInfo") || "This time is not shown as available in your public calendar.")
      : null;
  }, [isBlockedTime, form.date, form.time, durationDraft, isOutsidePublicBookingRange, t]);

  const handleCreateBlockedTime = async () => {
    if (!form.date || !form.time || !blockEnd) return;
    if (blockEnd <= form.time) {
      toast({ title: t("common.error"), description: L.blockedEnd, variant: "destructive" });
      return;
    }
    // Build the list of dates: base date + recurrence occurrences
    const dates = new Set<string>([form.date]);
    if (isRecurring && recurDays.length > 0) {
      const [by, bm, bd] = form.date.split("-").map(Number);
      const base = new Date(by, bm - 1, bd);
      const end = recurEndDate
        ? (() => { const [y, m, d] = recurEndDate.split("-").map(Number); return new Date(y, m - 1, d); })()
        : new Date(by, bm - 1 + 3, bd); // default horizon: 3 months
      const cursor = new Date(base);
      let weekIdx = 0;
      // start from the Monday of the base week
      const baseDow = base.getDay() === 0 ? 7 : base.getDay();
      cursor.setDate(base.getDate() - (baseDow - 1));
      while (cursor <= end && weekIdx < 104) {
        if (weekIdx % Math.max(recurInterval, 1) === 0) {
          for (const dow of recurDays) {
            const day = new Date(cursor);
            day.setDate(cursor.getDate() + (dow - 1));
            if (day >= base && day <= end) dates.add(format(day, "yyyy-MM-dd"));
          }
        }
        cursor.setDate(cursor.getDate() + 7);
        weekIdx++;
      }
    }
    try {
      // Every occurrence of one recurring block shares a series identifier.
      const seriesId = dates.size > 1 ? crypto.randomUUID() : null;
      const rows = Array.from(dates).map(date => ({
        user_id: user!.id,
        series_id: seriesId,
        date,
        type: "blocked_time",
        label: "Unavailable",
        custom_start_time: `${form.time}:00`,
        custom_end_time: `${blockEnd}:00`,
        is_non_working: false,
      }));
      // Several independent blocked ranges may coexist on the same date.
      const { error } = await supabase
        .from("days_off")
        .insert(rows as any);
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["days-off"] });
      setForm({ client_id: "", service_id: "", date: "", time: "09:00", notes: "" });
      setBlockEnd("10:00");
      setDurationDraft("60");
      setEndOverride(null);
      setIsBlockedTime(false);
      setIsRecurring(false);
      setRecurInterval(1); setRecurDays([1]); setRecurEndDate("");
      setCreateOpen(false);
      toast({ title: L.blockedCreated });
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e?.message), variant: "destructive" });
    }
  };

  // ---- Interactive unavailable-time blocks -----------------------------
  const blockOverlapsAppointment = (date: string, start: string, end: string) => {
    const s = new Date(`${date}T${start}:00Z`).getTime();
    const e = new Date(`${date}T${end}:00Z`).getTime();
    const BLOCKING = new Set(["scheduled", "confirmed", "reminder_sent"]);
    return (appointments as any[]).some((apt: any) => {
      if (!apt?.scheduled_at || !BLOCKING.has(apt.status)) return false;
      const as = new Date(apt.scheduled_at).getTime();
      const ae = as + (Number(apt.duration_minutes) || 60) * 60000;
      return as < e && ae > s;
    });
  };

  const allBlockedBlocks = useMemo(() => Object.values(blockedBlocksByDate).flat(), [blockedBlocksByDate]);
  const [blockScopeAsk, setBlockScopeAsk] = useState<null | {
    mode: "edit" | "delete"; block: SeriesBlock; withUndo?: boolean;
    next?: { date: string; start: string; end: string }; resolve?: (ok: boolean) => void;
  }>(null);
  const [blockScopeBusy, setBlockScopeBusy] = useState(false);

  const refreshDaysOff = async () => {
    await qc.invalidateQueries({ queryKey: ["days-off"] });
    await qc.refetchQueries({ queryKey: ["days-off"], type: "active" });
  };

  const executeBlockSave = async (
    block: SeriesBlock,
    next: { date: string; start: string; end: string },
    scope: SeriesScope,
  ): Promise<boolean> => {
    if (toMin(next.end) <= toMin(next.start)) {
      toast({ title: t("common.error"), description: L.endBeforeStart, variant: "destructive" });
      return false;
    }
    // Client meetings are never moved: any covered occurrence that would overlap one stops the change.
    const conflict = plannedSeriesChange(allBlockedBlocks, block, scope, next)
      .find(p => blockOverlapsAppointment(p.date, p.start, p.end));
    if (conflict) {
      const description = scope === "this"
        ? t("calendar.doubleBooking")
        : `${t("calendar.doubleBooking")} · ${format(parseISO(conflict.date), "d MMM yyyy", { locale: dateLocale })}`;
      toast({ title: t("calendar.moveBlocked"), description, variant: "destructive" });
      return false;
    }
    try {
      const { error } = await (supabase as any).rpc("update_blocked_time_series", {
        p_block_id: block.id, p_scope: scope, p_date: next.date,
        p_start: `${next.start}:00`, p_end: `${next.end}:00`,
      });
      if (error) throw error;
      await refreshDaysOff();
      return true;
    } catch (err: any) {
      toast({ title: t("common.error"), description: describeError(err?.message), variant: "destructive" });
      return false;
    }
  };

  const saveBlockedBlock = async (
    id: string,
    next: { date: string; start: string; end: string },
  ): Promise<boolean> => {
    const block = allBlockedBlocks.find(b => b.id === id);
    if (!block) return false;
    if (block.date === next.date && block.start === next.start && block.end === next.end) return true;
    if (toMin(next.end) <= toMin(next.start)) {
      toast({ title: t("common.error"), description: L.endBeforeStart, variant: "destructive" });
      return false;
    }
    if (isRecurringBlock(allBlockedBlocks, block)) {
      return new Promise<boolean>(resolve => setBlockScopeAsk({ mode: "edit", block, next, resolve }));
    }
    return executeBlockSave(block, next, "this");
  };

  const executeBlockDelete = async (block: SeriesBlock, scope: SeriesScope, withUndo: boolean) => {
    try {
      const { data, error } = await (supabase as any).rpc("delete_blocked_time_series", {
        p_block_id: block.id, p_scope: scope,
      });
      if (error) throw error;
      const removed = (data || []) as any[];
      await refreshDaysOff();
      toast({
        title: withUndo ? L.timeAvailableAgain : L.blockDeleted,
        action: (
          <ToastAction altText={L.undo} onClick={async () => {
            // Restore exactly what was removed, including its place in the series.
            if (removed.length) await supabase.from("days_off").insert(removed as any);
            await refreshDaysOff();
          }}>{L.undo}</ToastAction>
        ),
      });
      return true;
    } catch (err: any) {
      toast({ title: t("common.error"), description: describeError(err?.message), variant: "destructive" });
      return false;
    }
  };

  const removeBlockedBlock = async (
    block: { id: string; date: string; start: string; end: string },
    withUndo: boolean,
  ) => {
    const current = allBlockedBlocks.find(b => b.id === block.id) ?? block;
    if (isRecurringBlock(allBlockedBlocks, current)) {
      setBlockScopeAsk({ mode: "delete", block: current, withUndo });
      return;
    }
    await executeBlockDelete(current, "this", withUndo);
  };

  const confirmBlockScope = async (scope: SeriesScope) => {
    const ask = blockScopeAsk;
    if (!ask) return;
    setBlockScopeBusy(true);
    try {
      const ok = ask.mode === "edit"
        ? await executeBlockSave(ask.block, ask.next!, scope)
        : await executeBlockDelete(ask.block, scope, !!ask.withUndo);
      ask.resolve?.(ok);
      if (ok) setBlockScopeAsk(null);
    } finally {
      setBlockScopeBusy(false);
    }
  };

  const cancelBlockScope = () => {
    blockScopeAsk?.resolve?.(false);
    setBlockScopeAsk(null);
  };

  const handleCreate = async () => {
    if (isBlockedTime) {
      await handleCreateBlockedTime();
      return;
    }
    // Guard against rapid double-submits (Enter+click, double-click)
    // since `isPending` flips asynchronously and won't block a second call
    // fired in the same tick.
    if (createAppointment.isPending || createRecurringRule.isPending || createGroupSession.isPending || submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    try {
    const duration = parseMeetingDuration(durationDraft);
    if (duration === null || (endOverride !== null && endOverride !== meetingEndTime(form.time, duration))) {
      toast({ title: t("common.error"), description: t("errors.validation.required"), variant: "destructive" });
      return;
    }
    // Validate service selection
    if (!form.service_id) {
      setServiceError(true);
      return;
    }


    if (isGroupSession) {
      if (!groupId || !form.date) return;
      if (createValidation && !isRecurring) return;
      const service = services.find(s => s.id === form.service_id);
      const firstMember = groupMembers[0];
      if (!firstMember) {
        toast({ title: t("common.error"), description: t("groups.noMembers"), variant: "destructive" });
        return;
      }
      const groupName = activeGroups.find(g => g.id === groupId)?.name || "";
      const memberClientIds = groupMembers.map((m: any) => m.client_id);

      if (isRecurring) {
        try {
          // Create the first appointment immediately
          const firstApt = await createAppointment.mutateAsync({
            client_id: firstMember.client_id,
            service_id: form.service_id,
            scheduled_at: `${form.date}T${form.time}:00Z`,
            duration_minutes: duration,
            price: Number(service?.price ?? 0),
            notes: `[Group: ${groupName}] ${form.notes || ""}`.trim(),
          });
          markNew((firstApt as any).id);
          await createGroupSession.mutateAsync({
            groupId,
            appointmentId: (firstApt as any).id,
            notes: form.notes || "",
            memberClientIds,
          });

          // Close modal immediately
          const savedForm = { ...form };
          const savedRecurDays = [...recurDays];
          const savedRecurInterval = recurInterval;
          const savedRecurEndDate = recurEndDate;
          const savedNotes = form.notes;
          setForm({ client_id: "", service_id: "", date: "", time: "09:00", notes: "" });
          setIsGroupSession(false); setIsRecurring(false);
          setGroupId(""); setRecurInterval(1); setRecurDays([1]); setRecurEndDate("");
          setServiceError(false);
          setCreateOpen(false);
          toast({ title: t("groups.groupSessionCreated"), description: "Creating remaining sessions..." });

          // Background: create recurring rule and remaining group sessions
          (async () => {
            try {
              const result = await createRecurringRule.mutateAsync({
                client_id: firstMember.client_id,
                service_id: savedForm.service_id,
                time: savedForm.time,
                duration_minutes: duration,
                price: Number(service?.price ?? 0),
                notes: savedNotes || undefined,
                recurrence_type: "weekly",
                interval_weeks: savedRecurInterval,
                days_of_week: savedRecurDays.length > 0 ? savedRecurDays : [new Date(savedForm.date).getDay() || 7],
                start_date: savedForm.date,
                end_date: savedRecurEndDate || undefined,
                firstAppointmentId: (firstApt as any).id,
              });
              const ruleId = (result as any).rule?.id;
              if (ruleId) {
                const firstAptId = (firstApt as any).id;
                const ruleApts = await fetchAllPages<any>((from, to) => supabase.from("appointments")
                  .select("id").eq("recurring_rule_id", ruleId).neq("id", firstAptId).order("scheduled_at").order("id").range(from, to));
                if (ruleApts && ruleApts.length > 0) {
                  await supabase.from("appointments")
                    .update({ notes: `[Group: ${groupName}] ${savedNotes || ""}`.trim() } as any)
                    .eq("recurring_rule_id", ruleId)
                    .neq("id", firstAptId);
                  for (const apt of ruleApts) {
                    await createGroupSession.mutateAsync({
                      groupId,
                      appointmentId: apt.id,
                      notes: savedNotes || "",
                      memberClientIds,
                    });
                  }
                }
              }
              qc.invalidateQueries({ queryKey: ["appointments"] });
              toast({ title: t("recurring.seriesCreated"), description: t("recurring.seriesCreatedDesc", { count: (result as any).count }) });
            } catch (e: any) {
              toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
            }
          })();
        } catch (e: any) {
          toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
        }
      } else {
        // Single group session
        try {
          const apt = await createAppointment.mutateAsync({
            client_id: firstMember.client_id,
            service_id: form.service_id,
            scheduled_at: `${form.date}T${form.time}:00Z`,
            duration_minutes: duration,
            price: Number(service?.price ?? 0),
            notes: `[Group: ${groupName}] ${form.notes || ""}`.trim(),
          });
          markNew((apt as any).id);
          await createGroupSession.mutateAsync({
            groupId,
            appointmentId: (apt as any).id,
            notes: form.notes || "",
            memberClientIds,
          });
          setForm({ client_id: "", service_id: "", date: "", time: "09:00", notes: "" });
          setIsGroupSession(false);
          setGroupId("");
          setServiceError(false);
          setCreateOpen(false);
          toast({ title: t("groups.groupSessionCreated") });
        } catch (e: any) {
          toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
        }
      }
      return;
    }

    if (!form.client_id || !form.date) return;
    if (createValidation && !isRecurring) return;
    const service = services.find(s => s.id === form.service_id);

    if (isRecurring) {
      try {
        // Create the first appointment immediately
        const firstRecApt = await createAppointment.mutateAsync({
          client_id: form.client_id, service_id: form.service_id,
          scheduled_at: `${form.date}T${form.time}:00Z`,
          duration_minutes: duration,
          price: Number(service?.price ?? 0),
          notes: form.notes || undefined,
        });
        markNew((firstRecApt as any).id);

        // Close modal immediately
        const savedForm = { ...form };
        const savedRecurDays = [...recurDays];
        const savedRecurInterval = recurInterval;
        const savedRecurEndDate = recurEndDate;
        setForm({ client_id: "", service_id: "", date: "", time: "09:00", notes: "" });
        setIsRecurring(false); setRecurInterval(1); setRecurDays([1]); setRecurEndDate("");
        setServiceError(false);
        setCreateOpen(false);
        toast({ title: t("toast.appointmentCreated"), description: "Creating remaining sessions..." });

        // Background: create remaining recurring appointments
        (async () => {
          try {
            const result = await createRecurringRule.mutateAsync({
              client_id: savedForm.client_id, service_id: savedForm.service_id,
              time: savedForm.time, duration_minutes: duration,
              price: Number(service?.price ?? 0), notes: savedForm.notes || undefined,
              recurrence_type: "weekly", interval_weeks: savedRecurInterval,
              days_of_week: savedRecurDays.length > 0 ? savedRecurDays : [new Date(savedForm.date).getDay() || 7],
              start_date: savedForm.date, end_date: savedRecurEndDate || undefined,
              firstAppointmentId: (firstRecApt as any).id,
            });
            qc.invalidateQueries({ queryKey: ["appointments"] });
            toast({ title: t("recurring.seriesCreated"), description: t("recurring.seriesCreatedDesc", { count: (result as any).count }) });
          } catch (e: any) {
            toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
          }
        })();
      } catch (e: any) { toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" }); }
    } else {
      try {
        const newApt = await createAppointment.mutateAsync({
          client_id: form.client_id, service_id: form.service_id,
          scheduled_at: `${form.date}T${form.time}:00Z`,
          duration_minutes: duration,
          price: Number(service?.price ?? 0),
          notes: form.notes || undefined,
        });
        markNew((newApt as any).id);
        setForm({ client_id: "", service_id: "", date: "", time: "09:00", notes: "" });
        setServiceError(false);
        setCreateOpen(false);
        toast({ title: t("toast.appointmentCreated") });
      } catch (e: any) { toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" }); }
    }
    } finally {
      submittingRef.current = false;
    }
  };

  const openSessionSheet = (apt: any) => {
    setDetailApt(apt);
    setSessionSheetOpen(true);
    if (apt?.id) markSeen(apt.id);
  };

  // Deep-link: when navigating from Dashboard with ?appointmentId=..., jump the
  // calendar to that day and open the session sheet directly.
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkAppointmentId = searchParams.get("appointmentId");

  // Deep link ?new=1: open the new-session dialog with today's date pre-filled.
  useEffect(() => {
    if (searchParams.get("new") !== "1") return;
    setForm((f) => ({ ...f, date: f.date || practiceClock(profile?.timezone).dateKey, time: f.time || "09:00" }));
    const presetGroup = searchParams.get("groupId");
    if (presetGroup) { setIsGroupSession(true); setGroupId(presetGroup); }
    setCreateOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("new");
    next.delete("groupId");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  // Setup guide: jump to the day of a session the user should open themselves.
  // The guide never opens or changes the session for them.
  const focusAppointmentId = searchParams.get("focusAppointmentId");
  const linkedId = deepLinkAppointmentId || focusAppointmentId;
  const { data: linkedAppointment } = useQuery({
    queryKey: ["appointments", "linked", user?.id, linkedId],
    enabled: !!user && !!linkedId,
    queryFn: async () => {
      if (!linkedId) return null;
      const { data, error } = await supabase.from("appointments")
        .select("*, clients(name), services(name, price), group_sessions!appointments_group_session_id_fkey(id, group_id, groups(name)), canonical_group_sessions:group_sessions!group_sessions_appointment_id_fkey(id, group_id, groups(name))")
        .eq("id", linkedId).maybeSingle();
      if (error) throw error;
      return data ? withCanonicalGroup(data) : null;
    },
  });
  const handledFocusRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusAppointmentId) return;
    if (handledFocusRef.current === focusAppointmentId) return;
    const apt = (appointments as any[]).find((a) => a.id === focusAppointmentId) || linkedAppointment;
    if (!apt) return;
    handledFocusRef.current = focusAppointmentId;
    setCurrentDate(calendarDate(apt.scheduled_at));
    toast({ title: t("onbj.focusHint") });
    const next = new URLSearchParams(searchParams);
    next.delete("focusAppointmentId");
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusAppointmentId, appointments, linkedAppointment]);

  const handledDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    if (!deepLinkAppointmentId) return;
    if (handledDeepLinkRef.current === deepLinkAppointmentId) return;
    const apt = (appointments as any[]).find((a) => a.id === deepLinkAppointmentId) || linkedAppointment;
    if (!apt) return; // wait until the appointment window loads
    handledDeepLinkRef.current = deepLinkAppointmentId;
    setCurrentDate(calendarDate(apt.scheduled_at));
    openSessionSheet(apt);
    const next = new URLSearchParams(searchParams);
    next.delete("appointmentId");
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkAppointmentId, appointments, linkedAppointment]);


  const handleQuickDayOff = async (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    const existing = (daysOff as any[]).find((d: any) => d.date === dateStr);
    if (existing) {
      await deleteDayOff.mutateAsync(existing.id);
      toast({ title: t("toast.dayOffRemoved") });
    } else {
      // Check for affected sessions
      const affected = appointments.filter(apt => {
        if (apt.status === "cancelled" || apt.status === "completed") return false;
        return toUTCDateStr(new Date(apt.scheduled_at)) === format(date, "yyyy-MM-dd");
      });
      if (affected.length > 0) {
        setDayOffConfirm({ date, affectedApts: affected });
      } else {
        await createDayOff.mutateAsync({ date: dateStr, type: "day_off", is_non_working: true });
        toast({ title: t("toast.dayOffAdded") });
      }
    }
  };

  const handleConfirmDayOffCancel = async () => {
    if (!dayOffConfirm) return;
    const dateStr = format(dayOffConfirm.date, "yyyy-MM-dd");
    const reason = t("dayOff.cancelReason");
    try {
      await bulkCancel.mutateAsync({
        appointmentIds: dayOffConfirm.affectedApts.map((a: any) => a.id),
        reason,
      });
      await createDayOff.mutateAsync({ date: dateStr, type: "day_off", is_non_working: true });
      toast({ title: t("toast.sessionsCancelled", { count: dayOffConfirm.affectedApts.length.toString() }) });
      setDayOffConfirm(null);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  // Function declaration (hoisted): findConflict() above calls this during the
  // first render, before this point in the component body would be reached.
  function toUTCDateStr(d: Date) {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }

  // Apply user filters before the calendar reads events
  const visibleAppointments = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    // Dedupe by id first — guards against duplicate rows from realtime races,
    // overlapping cache updates after creation, or group-session join fan-out.
    const unique = dedupeAppointmentsById(appointments as any[]);
    const result: any[] = [];
    const activeStates = (Object.keys(filters.states) as (keyof typeof filters.states)[])
      .filter(k => filters.states[k]);
    for (const apt of unique) {
      if (activeStates.length && !activeStates.some(k => matchesCalendarState(apt, k))) continue;
      if (filters.status !== "all" && apt.status !== filters.status) continue;
      const qf = calPrefs.filters;
      if (qf.clientId !== "all" && apt.client_id !== qf.clientId) continue;
      if (qf.status !== "all" && apt.status !== qf.status) continue;
      if (qf.payment === "paid" && !isPaidApt(apt)) continue;
      if (qf.payment === "awaiting" && !isAwaitingApt(apt)) continue;
      if (qf.payment === "unpaid" && !matchesCalendarState(apt, "unpaid")) continue;
      if (filters.urgentOnly && !isUrgent(apt.id)) continue;
      if (filters.newOnly && !isNew(apt.id, apt.created_at)) continue;

      if (q) {
        const name = apt.clients?.name || apt.group_sessions?.groups?.name || "";
        const svc = apt.services?.name || "";
        if (!name.toLowerCase().includes(q) && !svc.toLowerCase().includes(q)) continue;
      }
      result.push(apt);
    }
    return result;
  }, [appointments, filters, calPrefs.filters]);

  // Slots already covered by a real appointment — used to hide pending
  // booking requests that have already been converted into a session.
  const appointmentSlotKeys = useMemo(() => {
    const set = new Set<string>();
    for (const apt of appointments as any[]) {
      if (!apt?.scheduled_at) continue;
      const ts = new Date(apt.scheduled_at).getTime();
      if (apt.client_id) set.add(`${apt.client_id}|${ts}`);
    }
    return set;
  }, [appointments]);

  const visiblePendingRequests = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    // Pending requests show only when status is "all" or "scheduled" (pending shows when no specific session-status filter)
    if (filters.status !== "all") return [];
    const notYetAppointment = (req: any) => {
      if (req.appointment_id) return false;
      const ts = new Date(req.requested_slot_at).getTime();
      if (req.client_id && appointmentSlotKeys.has(`${req.client_id}|${ts}`)) return false;
      return true;
    };
    const base = (pendingRequests as any[]).filter(notYetAppointment);
    if (filters.newOnly || filters.urgentOnly) return base; // still surface them
    return base.filter(req => {
      if (!q) return true;
      const name = `${req.first_name} ${req.last_name || ""} ${req.matched_client_name || ""}`.toLowerCase();
      return name.includes(q);
    });
  }, [pendingRequests, filters, appointmentSlotKeys]);

  // Minutes each shown meeting occupies per day, to place Google busy time beside it.
  const meetingRangesByDate = useMemo(() => {
    const map: Record<string, MinuteRange[]> = {};
    for (const apt of visibleAppointments as any[]) {
      const d = new Date(apt.scheduled_at);
      const startMin = d.getUTCHours() * 60 + d.getUTCMinutes();
      (map[toUTCDateStr(d)] ||= []).push({ startMin, endMin: startMin + (Number(apt.duration_minutes) || 60) });
    }
    return map;
  }, [visibleAppointments]);

  const getEventsForDayHour = (day: Date, hour: number) => {
    const dayStr = format(day, "yyyy-MM-dd"); // local calendar day string
    const seen = new Set<string>();
    return visibleAppointments.filter(apt => {
      const d = new Date(apt.scheduled_at);
      if (toUTCDateStr(d) !== dayStr || d.getUTCHours() !== hour) return false;
      if (seen.has(apt.id)) return false;
      seen.add(apt.id);
      return true;
    });
  };

  const getPendingRequestsForDayHour = (day: Date, hour: number): BookingRequestRow[] => {
    const dayStr = format(day, "yyyy-MM-dd");
    return visiblePendingRequests.filter(req => {
      const d = new Date(req.requested_slot_at);
      return toUTCDateStr(d) === dayStr && d.getUTCHours() === hour;
    });
  };

  const STATUS_MAP: Record<string, { label: string; color: string }> = {
    scheduled: { label: t("status.scheduled"), color: "bg-muted text-muted-foreground" },
    reminder_sent: { label: t("status.reminderSent"), color: "bg-accent text-accent-foreground" },
    confirmed: { label: t("status.confirmed"), color: "bg-primary/15 text-primary" },
    completed: { label: t("status.completed"), color: "bg-success/15 text-success" },
    cancelled: { label: t("status.cancelled"), color: "bg-destructive/15 text-destructive" },
    "no-show": { label: t("status.noShow"), color: "bg-warning/15 text-warning" },
  };
  const statusInfo = (status: string) => STATUS_MAP[status] || STATUS_MAP.scheduled;

  const fmtHour = (hour: number) => formatTime(`${hour.toString().padStart(2, "0")}:00`, use12h);
  const fmtTime = (dateStr: string) => formatScheduledTime(dateStr, use12h);

  // Period capacity (Day / Week / Month) — analytics recompute by selected view
  const periodCapacity = useMemo(() => {
    const sessionsPerDay = (profile as any)?.sessions_per_day ?? 6;
    let totalSlots = 0;
    let totalBooked = 0;
    let totalRevenue = 0;
    const dayStats = periodDays.map(day => {
      const working = isDayWorking(day);
      // Slot count = working hours per day (60-min slots), fallback to sessionsPerDay
      let slots = 0;
      if (working) {
        const dow = getDayOfWeek(day);
        const sched = scheduleMap[dow];
        const sh = sched ? (parseInt(sched.start_time) || startHour) : startHour;
        const eh = sched ? (parseInt(sched.end_time) || endHour) : endHour;
        slots = eh > sh ? (eh - sh) : sessionsPerDay;
      }
      totalSlots += slots;
      const dayStr = format(day, "yyyy-MM-dd");
      const dayApts = appointments.filter(
        apt => toUTCDateStr(new Date(apt.scheduled_at)) === dayStr,
      );
      const bookedRaw = dayApts.length;
      const booked = Math.min(bookedRaw, slots);
      totalBooked += booked;
      totalRevenue += dayApts.reduce((s, a: any) => s + Number(a.price ?? 0), 0);
      return { day, working, slots, booked, free: Math.max(slots - booked, 0) };
    });
    const pendingInPeriod = pendingRequests.filter(r => {
      const d = new Date(r.requested_slot_at);
      return d >= periodStart && d <= periodEnd;
    }).length;
    return {
      totalSlots,
      totalBooked,
      totalFree: Math.max(totalSlots - totalBooked, 0),
      totalRevenue,
      pendingInPeriod,
      dayStats,
    };
  }, [periodDays, periodStart, periodEnd, appointments, profile, scheduleMap, daysOffSet, pendingRequests, startHour, endHour]);

  // Fill-rate forecasts: this week, next week, next 30 days
  // Based on real working hours per day, default session duration, and unique
  // booked minutes (clipped to working window, overlaps merged).
  const fillRates = useMemo(() => {
    // Always use 60-minute slots for capacity counting (1 slot = 1 hour)
    const defaultDuration = 60;
    const today = startOfDay(new Date());

    // Current range follows the selected calendar view (day / week / month)
    let curStart: Date;
    let curEnd: Date;
    let nextStart: Date;
    let nextEnd: Date;
    if (effectiveView === "day") {
      curStart = startOfDay(currentDate);
      curEnd = endOfDay(currentDate);
      nextStart = startOfDay(addDays(currentDate, 1));
      nextEnd = endOfDay(addDays(currentDate, 1));
    } else if (effectiveView === "month") {
      curStart = startOfMonth(currentDate);
      curEnd = endOfMonth(currentDate);
      nextStart = startOfMonth(addMonths(currentDate, 1));
      nextEnd = endOfMonth(addMonths(currentDate, 1));
    } else {
      curStart = startOfWeek(currentDate, { weekStartsOn: 1 });
      curEnd = endOfDay(addDays(curStart, 6));
      nextStart = addDays(curStart, 7);
      nextEnd = endOfDay(addDays(nextStart, 6));
    }
    const next30Start = today;
    const next30End = endOfDay(addDays(today, 29));

    // Working window [startMin, endMin) in minutes-from-midnight for a given day
    const workingWindow = (date: Date): [number, number] | null => {
      if (!isDayWorking(date)) return null;
      const dow = getDayOfWeek(date);
      const sched = scheduleMap[dow];
      let sh = startHour;
      let eh = endHour;
      if (sched) {
        sh = parseInt(sched.start_time) || startHour;
        eh = parseInt(sched.end_time) || endHour;
      }
      if (eh <= sh) return null;
      return [sh * 60, eh * 60];
    };

    const slotUnit = defaultDuration;

    const computeRange = (rangeStart: Date, rangeEnd: Date) => {
      const days = eachDayOfInterval({ start: rangeStart, end: rangeEnd });
      let totalWorkingMinutes = 0;
      const rangeStartMs = startOfDay(rangeStart).getTime();
      const rangeEndMs = endOfDay(rangeEnd).getTime();

      for (const day of days) {
        const win = workingWindow(day);
        if (!win) continue;
        totalWorkingMinutes += win[1] - win[0];
      }

      let totalOccupiedMinutes = 0;
      for (const a of appointments) {
        if (a.status === "cancelled" || a.status === "deleted") continue;
        const t = new Date(a.scheduled_at).getTime();
        if (t < rangeStartMs || t > rangeEndMs) continue;
        const dur = Number((a as any).duration_minutes) || defaultDuration;
        totalOccupiedMinutes += dur;
      }
      for (const r of pendingRequests as any[]) {
        if (r.status && (r.status === "rejected" || r.status === "cancelled")) continue;
        const t = new Date(r.requested_slot_at).getTime();
        if (t < rangeStartMs || t > rangeEndMs) continue;
        const dur = Number(r.duration_minutes) || defaultDuration;
        totalOccupiedMinutes += dur;
      }

      const slots = slotUnit > 0 ? Math.floor(totalWorkingMinutes / slotUnit) : 0;
      const availableMinutes = slots * slotUnit;
      const occupied = slotUnit > 0
        ? Math.min(slots, Math.round(totalOccupiedMinutes / slotUnit))
        : 0;
      const occupiedMinutes = Math.min(totalOccupiedMinutes, availableMinutes);
      const pctRaw = slots > 0 ? (occupied / slots) * 100 : 0;
      const pct = Math.min(100, Math.round(pctRaw * 100) / 100);
      const occupiedHours = Math.round((occupiedMinutes / 60) * 10) / 10;
      const availableHours = Math.round((availableMinutes / 60) * 10) / 10;
      return { slots, occupied, pct, occupiedMinutes, availableMinutes, occupiedHours, availableHours };
    };

    return {
      thisWeek: computeRange(curStart, curEnd),
      nextWeek: computeRange(nextStart, nextEnd),
      next30: computeRange(next30Start, next30End),
    };
  }, [appointments, pendingRequests, scheduleMap, daysOffSet, startHour, endHour, effectiveView, currentDate]);
  // Back-compat alias used by the per-day bar (only relevant in Day/Week views)
  const weekCapacity = periodCapacity;

  // Drag-and-drop handlers
  const canDropOnSlot = useCallback((day: Date, hour: number, aptId: string) => {
    const slotTime = new Date(day);
    slotTime.setHours(hour, 0, 0, 0);
    if (isBefore(slotTime, new Date())) return false;
    const dateStr = format(day, "yyyy-MM-dd");
    const timeStr = `${hour.toString().padStart(2, "0")}:00`;
    const apt = appointments.find(a => a.id === aptId);
    if (apt && (hasConflict(dateStr, timeStr, apt.duration_minutes, aptId) || hasUnavailableBlockConflict(dateStr, timeStr, apt.duration_minutes))) return false;
    return true;
  }, [appointments, blockedRanges]);

  const handleDragStart = useCallback((e: React.DragEvent, aptId: string) => {
    e.dataTransfer.setData("text/plain", aptId);
    e.dataTransfer.effectAllowed = "move";
    setDragAptId(aptId);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, day: Date, hour: number) => {
    e.preventDefault();
    const slotKey = `${format(day, "yyyy-MM-dd")}-${hour}`;
    setDragOverSlot(slotKey);
    if (dragBlockId) {
      e.dataTransfer.dropEffect = "move";
      return;
    }
    if (dragAptId && canDropOnSlot(day, hour, dragAptId)) {
      e.dataTransfer.dropEffect = "move";
    } else {
      e.dataTransfer.dropEffect = "none";
    }
  }, [dragAptId, dragBlockId, canDropOnSlot]);

  const handleDragLeave = useCallback(() => {
    setDragOverSlot(null);
  }, []);

  const handleDragEnd = useCallback(() => {
    setDragAptId(null);
    setDragOverSlot(null);
  }, []);

  const executeMoveAppointment = async (aptId: string, newDate: string, newTime: string) => {
    try {
      await updateAppointment.mutateAsync({
        id: aptId,
        scheduled_at: `${newDate}T${newTime}:00Z`,
      });
      markRescheduled(aptId);
      toast({ title: t("calendar.sessionMoved") });
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleRecurringMoveScope = async (scope: "this" | "following" | "all") => {
    if (!pendingMove.current) return;
    const { aptId, newDate, newTime } = pendingMove.current;
    const apt = appointments.find(a => a.id === aptId);
    // Close dialog immediately for responsiveness
    setRecurMoveOpen(false);
    pendingMove.current = null;

    if (!apt) return;

    const oldScheduled = new Date(apt.scheduled_at);
    const newScheduled = new Date(`${newDate}T${newTime}:00Z`);
    const deltaMs = newScheduled.getTime() - oldScheduled.getTime();

    try {
      if (scope === "this") {
        await updateAppointment.mutateAsync({
          id: aptId,
          scheduled_at: newScheduled.toISOString(),
        });
      } else if (apt.recurring_rule_id) {
        // Fetch affected appointments
        let query = supabase.from("appointments").select("id, scheduled_at, status")
          .eq("recurring_rule_id", apt.recurring_rule_id);

        if (scope === "following") {
          query = query.gte("scheduled_at", apt.scheduled_at);
        }

        const { data: seriesApts, error: fetchErr } = await query;
        if (fetchErr) throw fetchErr;

        // Build batch updates - only move non-completed/non-cancelled appointments
        const updates = (seriesApts || [])
          .filter(a => a.status === "scheduled" || a.status === "confirmed" || a.status === "reminder_sent")
          .map(a => {
            const shifted = new Date(new Date(a.scheduled_at).getTime() + deltaMs);
            return supabase.from("appointments")
              .update({ scheduled_at: shifted.toISOString() })
              .eq("id", a.id);
          });

        const results = await Promise.all(updates);
        for (const key of ["appointments", "dashboard-stats", "client-appointments", "group-sessions"]) {
          await qc.invalidateQueries({ queryKey: [key] });
        }
        const failed = results.find(result => result.error);
        if (failed?.error) throw failed.error;
      }
      toast({ title: t("calendar.sessionMoved") });
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e.message), variant: "destructive" });
    }
  };

  const handleDrop = (e: React.DragEvent, day: Date, hour: number) => {
    e.preventDefault();
    setDragAptId(null);
    setDragOverSlot(null);
    const aptId = e.dataTransfer.getData("text/plain");
    if (!aptId) return;

    // Moving an unavailable-time block: keep its duration, snap to the hour slot
    if (aptId.startsWith("block:")) {
      const id = aptId.slice(6);
      const src = Object.values(blockedBlocksByDate).flat().find(b => b.id === id);
      setDragBlockId(null);
      if (!src) return;
      const duration = toMin(src.end) - toMin(src.start);
      const startMin = hour * 60;
      const pad = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
      void saveBlockedBlock(id, {
        date: format(day, "yyyy-MM-dd"),
        start: pad(startMin),
        end: pad(Math.min(startMin + duration, 24 * 60 - 1)),
      });
      return;
    }

    if (!canDropOnSlot(day, hour, aptId)) {
      const reason = (() => {
            const slotTime = new Date(day);
            slotTime.setHours(hour, 0, 0, 0);
            return isBefore(slotTime, new Date()) ? t("calendar.movePastBlocked") : t("calendar.doubleBooking");
          })();
      toast({ title: t("calendar.moveBlocked"), description: reason, variant: "destructive" });
      return;
    }

    const newDate = format(day, "yyyy-MM-dd");
    const newTime = `${hour.toString().padStart(2, "0")}:00`;
    const apt = appointments.find(a => a.id === aptId);

    if (apt?.recurring_rule_id) {
      pendingMove.current = { aptId, newDate, newTime };
      setRecurMoveOpen(true);
    } else {
      executeMoveAppointment(aptId, newDate, newTime);
    }
  };

  const [daysOffListOpen, setDaysOffListOpen] = useState(false);
  const [addDayOffOpen, setAddDayOffOpen] = useState(false);
  const [newDayOffDate, setNewDayOffDate] = useState("");
  const [agendaOpen, setAgendaOpen] = useState(false);
  // Compare stored wall clocks with the current practice-timezone wall clock.
  const nowLabel = nowBadgeLabel(lang);
  const paymentsLabel = t("nav.payments");
  const goFromCalendar = (path: string) => {
    saveCalendarReturn({
      date: currentDate.toISOString(),
      filters,
      scrollTop: gridScrollRef.current?.scrollTop ?? 0,
    });
    navigate(path, { state: { fromCalendar: true } });
  };
  const [liveNowMs, setLiveNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setLiveNowMs(Date.now()), 15_000);
    const onVis = () => { if (!document.hidden) setLiveNowMs(Date.now()); };
    document.addEventListener("visibilitychange", onVis);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  const [needsOpen, setNeedsOpen] = useState(false);

  // ---- Today schedule data (presentation only) ----
  const agendaDate = currentDate;
  const agendaSessions = (visibleAppointments as any[])
    .filter((a) => a.status !== "cancelled" && toUTCDateStr(new Date(a.scheduled_at)) === format(agendaDate, "yyyy-MM-dd"))
    .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
  const nowMs = practiceClock(profile?.timezone, liveNowMs).wallClockMs;
  // Same scope as Dashboard and Payments → Unpaid: meetings whose time has passed.
  const unpaidSplit = splitUnpaidRows(unpaidMeetings, nowMs);
  const nextIdx = agendaSessions.findIndex((a) => new Date(a.scheduled_at).getTime() >= nowMs);
  const agendaNext = nextIdx >= 0 ? agendaSessions[nextIdx] : null;

  // Same source of truth as the Dashboard "Needs attention" widget.
  const { items: needsAttentionItems } = useNeedsAttention();
  // Same query, filter and wording as the Dashboard "Group applications" row.
  const { data: pendingGroupRegs } = usePendingGroupApplications();
  const groupApps = useMemo(() => pendingApplicationRows((pendingGroupRegs ?? []) as any[]), [pendingGroupRegs]);
  const groupAppsText = dashboardText(lang);
  const attentionCount = needsAttentionItems.length;

  const todayStr = format(new Date(), "yyyy-MM-dd");
  const upcomingDaysOff = useMemo(
    () =>
      (daysOff as any[])
        .filter((d: any) => d.date >= todayStr)
        .sort((a: any, b: any) => String(a.date).localeCompare(String(b.date))),
    [daysOff, todayStr],
  );
  const dayOffTypeLabel = (type: string) =>
    ({
      day_off: t("settings.dayOff"),
      vacation: t("settings.vacation"),
      holiday: t("settings.holiday"),
      sick: t("settings.sickDay"),
    } as Record<string, string>)[type] || t("settings.dayOff");

  const agendaName = (a: any) =>
    a.group_session_id ? (a.group_sessions?.groups?.name || "") : a.clients?.name;

  const agendaContent = (
    <div className="bg-card rounded-xl border border-border animate-fade-in divide-y divide-border">
      {/* 1. Today schedule */}
      <SidebarSection
        id="today"
        title={(t as any)("calendar.agenda") || "Today schedule"}
        meta={`${agendaSessions.length} ${(t as any)("calendar.sessionsShort") || "sessions"}`}
      >
        {agendaSessions.length === 0 ? (
          <p className="text-sm text-muted-foreground rounded-lg border border-dashed border-border p-4 text-center">
            {(t as any)("calendar.noUpcoming") || "No upcoming sessions"}
          </p>
        ) : (
          <ol className="space-y-3">
            {agendaSessions.map((s: any) => {
              const ss = getSessionStateStyle(s);
              const isNext = agendaNext?.id === s.id;
              return (
                <li key={s.id} className="flex gap-3">
                  <span className="w-12 shrink-0 pt-1 text-xs font-semibold text-foreground tabular-nums">
                    {fmtTime(s.scheduled_at)}
                  </span>
                  <div className={cn("flex-1 min-w-0", isNext && "rounded-xl border border-primary/30 bg-primary/[0.06] p-3 -mt-1")}>
                    <p className="text-sm font-semibold text-foreground truncate">{agendaName(s)}</p>
                    <span className={cn("mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium", ss.badge)}>
                      <span className={cn("h-2 w-2 rounded-full", ss.dot)} />
                      {(t as any)(ss.labelKey) || ss.labelFallback}
                    </span>
                    {isNext && (
                      <Button className="w-full mt-2" onClick={() => openSessionSheet(s)}>
                        {(t as any)("calendar.openSession") || "Open Session"}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </SidebarSection>

      {/* 2. Needs attention */}
      <SidebarSection
        id="attention"
        title={(t as any)("calendar.needsAttention") || "Needs attention"}
        meta={attentionCount > 0 ? String(attentionCount) : undefined}
      >
        <div className="space-y-2">
          {needsAttentionItems.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => (a.key === "pending" ? setInboxOpen(true) : navigate(a.path))}
              className="w-full flex items-start gap-2 rounded-lg border border-border p-2 text-left text-sm hover:bg-accent/40"
            >
              <a.icon className="h-4 w-4 text-warning shrink-0 mt-0.5" />
              <span className="min-w-0">
                <span className="block truncate font-medium text-foreground">{a.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{a.sub}</span>
              </span>
            </button>
          ))}
          {attentionCount === 0 && (
            <p className="text-xs text-muted-foreground">{(t as any)("calendar.allClear") || "Nothing needs attention."}</p>
          )}
        </div>
      </SidebarSection>

      {/* 3. Booking link */}
      <SidebarSection id="booking" title={(t as any)("booking.link") || "Booking link"} defaultOpen={false}>
        {bookingUrl ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground break-all rounded-lg border border-border bg-muted/40 p-2">
              {bookingUrl}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline" size="sm" className="flex-1 min-w-[8rem] justify-center px-2"
                onClick={() => {
                  navigator.clipboard.writeText(bookingUrl);
                  window.__lovableEvents?.track?.("project.booking_link_copied", { source: "calendar" });
                  toast({ title: (t as any)("common.copied") || "Copied" });
                }}
              >
                <Copy className="h-4 w-4 mr-1 shrink-0" />
                <span className="truncate">{(t as any)("common.copyLink") || "Copy link"}</span>
              </Button>
              <Button
                variant="outline" size="sm" className="flex-1 min-w-[8rem] justify-center px-2"
                onClick={() => window.open(bookingUrl, "_blank", "noopener")}
              >
                <ExternalLink className="h-4 w-4 mr-1 shrink-0" />
                <span className="truncate">{(t as any)("booking.openLink") || "Open link"}</span>
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{(t as any)("booking.noLink") || "No booking link yet."}</p>
        )}
      </SidebarSection>

      {/* 4. Days off */}
      <SidebarSection
        id="daysoff"
        title={t("settings.daysOff") || "Days off"}
        meta={upcomingDaysOff.length > 0 ? `${upcomingDaysOff.length} ${(t as any)("calendar.upcoming") || "upcoming"}` : undefined}
        defaultOpen={false}
      >
        <div className="space-y-2">
          {upcomingDaysOff.length === 0 ? (
            <p className="text-xs text-muted-foreground">{(t as any)("calendar.noDaysOff") || "No upcoming days off."}</p>
          ) : (
            upcomingDaysOff.slice(0, 3).map((d: any) => (
              <div key={d.id} className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm">
                <span className="font-medium text-foreground tabular-nums">
                  {format(new Date(`${d.date}T00:00:00`), "MMM d", { locale: dateLocale })}
                </span>
                <span className="truncate text-xs text-muted-foreground">{d.label || dayOffTypeLabel(d.type)}</span>
              </div>
            ))
          )}
          <div className="flex gap-2 pt-1">
            {upcomingDaysOff.length > 3 && (
              <Button variant="outline" size="sm" className="flex-1" onClick={() => setDaysOffListOpen(true)}>
                {(t as any)("common.viewAll") || "View all"}
              </Button>
            )}
            <Button variant="outline" size="sm" className="flex-1" onClick={() => setAddDayOffOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> {t("settings.addDayOff") || "Add day off"}
            </Button>
          </div>
        </div>
      </SidebarSection>
    </div>
  );

  return (

    <AppLayout fluid>
      <div className="flex flex-col gap-4 h-full min-h-0">
        <section className="flex flex-col gap-4 flex-1 min-w-0 min-h-0" aria-label="Calendar">


        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-auto text-2xl font-bold tracking-tight text-foreground">{CT.title}</h1>
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <Button variant="ghost" className="h-10 rounded-xl px-3 whitespace-nowrap" onClick={() => goFromCalendar("/payments?filter=unpaid")}>
              <CreditCard className="h-4 w-4" />
              <span data-testid="calendar-unpaid" title={expectedDebtsError ? CT.unpaidLoadError : unpaidSplit.early.length > 0 ? `${CT.earlySection}: ${unpaidSplit.early.length}` : undefined}>
                {CT.unpaid} · <span className="tabular-nums">{expectedDebtsError ? "!" : expectedDebtsPending ? "…" : unpaidSplit.due.length}</span>
              </span>
            </Button>
            <span className="hidden sm:block h-5 w-px bg-border" aria-hidden="true" />
            <Button variant="ghost" className="h-10 rounded-xl px-3 whitespace-nowrap" onClick={() => setInboxOpen(true)}>
              <UserRound className="h-4 w-4" />
              <span>{CT.requests} · <span className="tabular-nums">{pendingRequests.length}</span></span>
            </Button>
            {groupApps.length > 0 && (
              <>
                <span className="hidden sm:block h-5 w-px bg-border" aria-hidden="true" />
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" className="h-10 rounded-xl px-3 whitespace-nowrap" data-testid="calendar-group-applications">
                      <Users className="h-4 w-4" />
                      <span>{groupAppsText.groupApps} · <span className="tabular-nums">{groupApps.length}</span></span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" collisionPadding={12} className="w-72 max-w-[calc(100vw-1.5rem)] p-0" data-testid="calendar-group-applications-list">
                    <p className="px-3 pt-3 pb-2 text-xs text-muted-foreground">{groupAppsText.groupAppsSub}</p>
                    <ul className="max-h-64 overflow-y-auto border-y border-border">
                      {groupApps.map((r) => (
                        <li key={r.id}>
                          <button type="button" onClick={() => goFromCalendar(groupApplicationsPath(r.groupId))} className="w-full px-3 py-2 text-left text-sm hover:bg-accent/40">
                            <span className="block truncate font-medium text-foreground">{r.person}</span>
                            <span className="block truncate text-xs text-muted-foreground">{r.groupName}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <button type="button" onClick={() => goFromCalendar(pendingApplicationsPath(groupApps))} className="w-full px-3 py-2 text-left text-sm font-medium text-primary hover:bg-accent/40 rounded-b-md">
                      {groupAppsText.viewAll}
                    </button>
                  </PopoverContent>
                </Popover>
              </>
            )}
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button data-testid="new-appointment" className="h-10 rounded-xl px-4 text-[15px] font-semibold shadow-sm"><Plus className="h-[18px] w-[18px] mr-1" strokeWidth={2.75} /> {CT.newRecord}</Button>
              </DialogTrigger>
              <DialogContent className={cn("flex max-h-[92vh] flex-col overflow-hidden max-w-[calc(100vw-1rem)] rounded-2xl p-0 mx-2 sm:mx-0", D.maxW)}>
                <DialogHeader className={cn(D.headPad, "shrink-0 space-y-0 text-left")}>
                  <DialogTitle id="new-appointment-title" className={cn(D.title, "font-bold tracking-tight leading-tight")}>{t("calendar.newAppointment")}</DialogTitle>
                </DialogHeader>

                <form
                  className={cn(D.pad, "min-h-0 flex-1 overflow-y-auto space-y-3.5")}
                  onSubmit={(e) => { e.preventDefault(); handleCreate(); }}
                  aria-labelledby="new-appointment-title"
                >
                  {/* Session type — segmented control */}
                  <div
                    role="radiogroup"
                    aria-label={L.sessionTypeLabel}
                    className="flex w-full items-stretch rounded-xl border border-border bg-background p-0 overflow-hidden"
                    onKeyDown={(e) => {
                      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                        e.preventDefault();
                        if (activeGroups.length > 0) { setIsGroupSession(true); setForm(f => ({ ...f, client_id: "" })); }
                      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                        e.preventDefault();
                        setIsGroupSession(false); setGroupId("");
                      }
                    }}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={!isGroupSession && !isBlockedTime}
                      tabIndex={!isGroupSession && !isBlockedTime ? 0 : -1}
                      onClick={() => { setIsGroupSession(false); setGroupId(""); setIsBlockedTime(false); }}
                      className={cn(
                        "relative flex h-12 flex-1 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 px-2 text-sm font-medium leading-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                        !isGroupSession && !isBlockedTime
                          ? "border-foreground bg-background text-foreground font-semibold z-10"
                          : "border-transparent bg-muted/50 text-foreground/80 hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <UserPlus className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                      <span className="truncate">{L.individualSession}</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isGroupSession && !isBlockedTime}
                      tabIndex={isGroupSession && !isBlockedTime ? 0 : -1}
                      onClick={() => { setIsGroupSession(true); setIsBlockedTime(false); setForm(f => ({ ...f, client_id: "" })); }}
                      disabled={activeGroups.length === 0}
                      className={cn(
                        "relative flex h-12 flex-1 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 px-2 text-sm font-medium leading-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                        isGroupSession && !isBlockedTime
                          ? "border-foreground bg-background text-foreground font-semibold z-10"
                          : "border-transparent bg-muted/50 text-foreground/80 hover:bg-muted hover:text-foreground",
                        activeGroups.length === 0 && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      <Users className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                      <span className="truncate">{L.groupSession}</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isBlockedTime}
                      tabIndex={isBlockedTime ? 0 : -1}
                      onClick={() => { setIsBlockedTime(true); setIsGroupSession(false); setGroupId(""); setServiceError(false); }}
                      className={cn(
                        "relative flex h-12 flex-1 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 px-2 text-sm font-medium leading-none outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                        isBlockedTime
                          ? "border-foreground bg-background text-foreground font-semibold z-10"
                          : "border-transparent bg-muted/50 text-foreground/80 hover:bg-muted hover:text-foreground"
                      )}
                    >
                      <Ban className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                      <span className="truncate">{L.blockedTime}</span>
                    </button>
                  </div>

                  {/* Client / Group */}
                  {isBlockedTime ? null : isGroupSession ? (

                    <div className="space-y-1">
                      <Label className="text-sm font-semibold text-foreground">
                        {t("groups.selectGroup")} <span className="text-primary">*</span>
                      </Label>
                      <div className="flex gap-2">
                        <Select value={groupId} onValueChange={setGroupId}>
                          <SelectTrigger className={cn("flex-1 rounded-xl", D.field)}><SelectValue placeholder={t("groups.selectGroup")} /></SelectTrigger>
                          <SelectContent>{activeGroups.map((g: any) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      {groupId && groupMembers.length > 0 && (
                        <div className="pt-0.5 space-y-1">
                          <p className="text-xs text-muted-foreground">{L.participants} · {groupMembers.length}</p>
                          <div className="flex flex-wrap gap-1">
                            {groupMembers.map((m: any) => (
                              <span key={m.client_id} className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-muted text-foreground border border-border">
                                {m.clients?.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {groupId && groupMembers.length === 0 && (
                        <p className="text-xs text-warning">{t("groups.noMembers")}</p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Label className="text-sm font-semibold text-foreground">
                        {t("calendar.client")} <span className="text-primary">*</span>
                      </Label>
                      {activeClients.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border p-3 space-y-1 bg-muted/20 text-center">
                          <p className="text-sm text-muted-foreground">{L.noClientsYet}</p>
                          <Button type="button" variant="outline" size="sm" className="gap-1 h-9 sm:h-8" onClick={() => setQaClientOpen(true)}>
                            <UserPlus className="h-3.5 w-3.5" /> {L.addNewClient}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-row gap-2">
                          <ClientPicker
                            clients={activeClients}
                            value={form.client_id}
                            onChange={v => setForm(f => ({ ...f, client_id: v }))}
                            placeholder={t("calendar.selectClient")}
                            triggerClassName={cn("flex-1 rounded-xl", D.field)}
                            onAddNew={() => setQaClientOpen(true)}
                            addNewLabel={L.addNewClient}
                            leadingIcon={<UserIcon className="h-4 w-4" aria-hidden="true" />}
                          />
                          <Button type="button" variant="outline" size="icon" aria-label={L.addNewClient} title={L.addNewClient} className={cn("shrink-0 w-12 rounded-xl text-foreground", D.field)} onClick={() => setQaClientOpen(true)}>
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Service */}
                  {!isBlockedTime && (
                  <div className="space-y-1">
                    <Label htmlFor="appt-service" className="text-sm font-semibold text-foreground">
                      {t("calendar.service")} <span className="text-primary" aria-hidden="true">*</span>
                    </Label>
                    {services.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border p-3 space-y-1 bg-muted/20 text-center">
                        <p className="text-sm text-muted-foreground">{L.noServicesYet}</p>
                        <Button type="button" variant="outline" size="sm" className="gap-1 h-9 sm:h-8" onClick={() => setQaServiceOpen(true)}>
                          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" /> {L.addNewService}
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-row gap-2">
                          <Select value={form.service_id} onValueChange={v => { setForm(f => ({ ...f, service_id: v })); setServiceError(false); applyDuration(serviceMeetingDuration(services.find(s => s.id === v))); }}>
                            <SelectTrigger
                              id="appt-service"
                              aria-required="true"
                              aria-invalid={serviceError}
                              aria-describedby={serviceError ? "appt-service-error" : undefined}
                              className={cn("flex-1 rounded-xl", D.field, serviceError && "border-destructive")}
                            >
                              <TagIcon className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <SelectValue placeholder={t("calendar.selectService")} />
                            </SelectTrigger>
                            <SelectContent>{services.map(s => <SelectItem key={s.id} value={s.id}>{s.name} — {cs}{Number(s.price).toFixed(0)}</SelectItem>)}</SelectContent>
                          </Select>
                          <Button type="button" variant="outline" size="icon" aria-label={L.addNewService} title={L.addNewService} className={cn("shrink-0 w-12 rounded-xl text-foreground", D.field)} onClick={() => setQaServiceOpen(true)}>
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </div>
                        {serviceError && (
                          <p id="appt-service-error" role="alert" className="text-sm text-destructive">⚠️ {t("calendar.service")} is required</p>
                        )}
                      </>
                    )}
                  </div>
                  )}

                  {/* Date / Start time / End time + Duration */}
                  {(() => {
                    const duration = parseMeetingDuration(durationDraft);
                    const computedEnd = duration === null ? "" : meetingEndTime(form.time, duration);
                    const endValue = isBlockedTime ? blockEnd : (endOverride ?? computedEnd);
                    const invalidRange = isBlockedTime
                      ? !!form.time && !!endValue && toMinutes(endValue) <= toMinutes(form.time)
                      : duration === null;
                    return (
                      <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            {t("common.date")} <span className="text-primary">*</span>
                          </Label>
                          <DatePicker date={form.date} onDateChange={v => setForm(f => ({ ...f, date: v }))} className="space-y-0" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            {L.blockedStart} <span className="text-primary">*</span>
                          </Label>
                          <Popover open={startTimeOpen} onOpenChange={setStartTimeOpen}>
                            <PopoverTrigger asChild>
                              <Button type="button" variant="outline" className={cn("w-full justify-start font-normal rounded-xl px-3 text-sm", D.field)}>
                                <ClockIcon className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
                                {form.time ? formatTime(form.time, use12h) : "--:--"}
                                <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[180px] p-0 z-[60]" align="start" collisionPadding={12}>
                              <TimePicker
                                value={form.time}
                                onChange={(v) => { applyStartTime(v); setStartTimeOpen(false); }}
                                onClose={() => setStartTimeOpen(false)}
                                use12h={use12h}
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-sm font-semibold text-foreground">
                            {L.blockedEnd} <span className="text-primary">*</span>
                          </Label>
                          <Popover open={endTimeOpen} onOpenChange={setEndTimeOpen}>
                            <PopoverTrigger asChild>
                              <Button type="button" variant="outline" className={cn("w-full justify-start font-normal rounded-xl px-3 text-sm", D.field, invalidRange && "border-destructive")}>
                                <ClockIcon className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
                                {endValue ? formatTime(endValue, use12h) : "--:--"}
                                <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[180px] p-0 z-[60]" align="start" collisionPadding={12}>
                              <TimePicker
                                value={endValue || "10:00"}
                                minTime={form.time || undefined}
                                onChange={(v) => { applyEndTime(v); setEndTimeOpen(false); }}
                                onClose={() => setEndTimeOpen(false)}
                                use12h={use12h}
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>

                      <div className="space-y-2 border-t border-border pt-3">
                        <MeetingDurationInput id="meeting-duration" value={durationDraft} onChange={applyDuration} />
                        {invalidRange && isBlockedTime && (
                          <p role="alert" className="text-xs text-destructive">{L.endBeforeStart}</p>
                        )}
                      </div>
                      </>
                    );
                  })()}

                  {!isBlockedTime && createValidation && !isRecurring && (
                    <div role="alert" className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                      ⚠️ {createValidation}
                    </div>
                  )}

                  {!isBlockedTime && !createValidation && createAvailabilityNotice && !isRecurring && (
                    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                      {createAvailabilityNotice}
                    </div>
                  )}


                  {/* Repeat — compact single row */}
                  <div className="border-t border-border pt-2 space-y-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isRecurring}
                      aria-label={L.repeatLabel}
                      onClick={() => setIsRecurring(v => !v)}
                      className="w-full flex items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
                    >
                      <span className="font-semibold text-sm text-foreground">{L.repeatLabel}</span>
                      <span className="ml-auto text-xs text-muted-foreground truncate">
                        {isRecurring ? (() => {
                          const freqLabel = recurInterval === 1 ? t("recurring.weekly")
                            : recurInterval === 2 ? t("recurring.biweekly")
                            : t("recurring.custom", { n: String(recurInterval) });
                          const dayLabels = recurDays.map(d => t(DAY_KEYS[d - 1] as any)).join(", ");
                          return `${freqLabel}${dayLabels ? ` · ${dayLabels}` : ""}`;
                        })() : L.doesNotRepeat}
                      </span>
                      <span aria-hidden="true" className={cn(
                        "relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors",
                        isRecurring ? "bg-primary" : "bg-muted-foreground/30"
                      )}>
                        <span className={cn(
                          "inline-block h-4 w-4 rounded-full bg-background shadow transition-transform mt-0.5",
                          isRecurring ? "translate-x-[18px]" : "translate-x-0.5"
                        )} />
                      </span>
                    </button>
                    {isRecurring && (
                      <div className="rounded-xl bg-muted/40 border border-border p-3 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1 min-w-0">
                            <Label className="block text-xs font-medium text-muted-foreground truncate">{t("recurring.intervalWeeks")}</Label>
                            <Select value={recurInterval.toString()} onValueChange={v => setRecurInterval(parseInt(v))}>
                              <SelectTrigger className="rounded-xl bg-background h-10 w-full min-w-0"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="1">{t("recurring.weekly")}</SelectItem>
                                <SelectItem value="2">{t("recurring.biweekly")}</SelectItem>
                                <SelectItem value="3">{t("recurring.custom", { n: "3" })}</SelectItem>
                                <SelectItem value="4">{t("recurring.custom", { n: "4" })}</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1 min-w-0">
                            <Label className="block text-xs font-medium text-muted-foreground truncate">{L.repeatUntil}</Label>
                            <DatePicker date={recurEndDate} onDateChange={setRecurEndDate} placeholder={t("recurring.ongoing")} className="space-y-0" />
                          </div>
                        </div>
                        <div className="space-y-1.5 min-w-0">
                          <Label id="recur-days-label" className="block text-xs font-medium text-muted-foreground truncate">{t("recurring.daysOfWeek")}</Label>
                          <div role="group" aria-labelledby="recur-days-label" className="flex flex-wrap gap-1.5">
                            {DAY_KEYS.map((key, i) => {
                              const active = recurDays.includes(i + 1);
                              const dayName = t(key as any);
                              return (
                                <button key={i} type="button" onClick={() => toggleRecurDay(i + 1)}
                                  aria-pressed={active}
                                  aria-label={dayName}
                                  className={cn("h-9 min-w-[42px] px-2 rounded-lg text-xs font-medium leading-none transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                    active ? "bg-primary-soft text-primary border-primary-border" : "bg-background border-border text-foreground hover:border-muted-foreground/60"
                                  )}>
                                  {dayName.slice(0, 3)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug">{L.repeatHint}</p>
                      </div>
                    )}
                  </div>


                  {(() => {
                    const missingRequired = isBlockedTime
                      ? (!form.date || !form.time || !blockEnd || blockEnd <= form.time)
                      : isGroupSession
                      ? (!groupId || groupMembers.length === 0 || !form.service_id || !form.date || !form.time)
                      : (!form.client_id || !form.service_id || !form.date || !form.time);
                    const disabled = createAppointment.isPending || createRecurringRule.isPending || createGroupSession.isPending
                      || createDayOff.isPending
                      || missingRequired
                      || (!isBlockedTime && !isRecurring && !!createValidation)
                      || (!isBlockedTime && !!endOverride && endOverride <= form.time);

                    const selectedService = services.find(s => s.id === form.service_id);
                    const selectedClient = clients.find(c => c.id === form.client_id);
                    const selectedGroup = activeGroups.find((g: any) => g.id === groupId);
                    let summaryDate = "";
                    if (form.date) {
                      try {
                        const [y, m, d] = form.date.split("-").map(Number);
                        summaryDate = format(new Date(y, m - 1, d), "d MMMM", { locale: dateLocale });
                      } catch { summaryDate = form.date; }
                    }
                    const recurSummary = isRecurring
                      ? `${(recurInterval === 1 ? t("recurring.weekly") : recurInterval === 2 ? t("recurring.biweekly") : t("recurring.custom", { n: String(recurInterval) })).toLowerCase()} ${recurDays.map(d => t(DAY_KEYS[d - 1] as any)).join(",")}`
                      : "";
                    const summaryParts = isBlockedTime ? [
                      L.blockedTime,
                      summaryDate,
                      form.time ? `${formatTime(form.time, use12h)} – ${formatTime(blockEnd, use12h)}` : "",
                      recurSummary,
                    ].filter(Boolean) : [
                      isGroupSession ? selectedGroup?.name : selectedClient?.name,
                      summaryDate,
                      form.time ? formatTime(form.time, use12h) : "",
                      selectedService ? `${cs}${Number(selectedService.price).toFixed(0)}` : "",
                      recurSummary,
                    ].filter(Boolean);

                    const ctaLabel = (createAppointment.isPending || createRecurringRule.isPending || createGroupSession.isPending)
                      ? t("calendar.creating")
                      : isBlockedTime ? L.ctaBlocked
                      : (isGroupSession ? L.ctaGroup : L.ctaIndividual);

                    return (
                      <div className="pt-1 grid grid-cols-1 sm:grid-cols-[1fr_1.4fr] gap-3">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setCreateOpen(false)}
                          className={cn("w-full text-base font-semibold rounded-xl", D.cta)}
                        >
                          {L.cancel}
                        </Button>
                        <Button
                          type="submit"
                          className={cn("w-full text-base font-semibold rounded-xl disabled:opacity-60", D.cta)}
                          disabled={disabled}
                          aria-disabled={disabled}
                        >
                          {ctaLabel}
                        </Button>
                      </div>
                    );

                  })()}
                </form>

                {/* Nested quick-add: client */}
                <Dialog open={qaClientOpen} onOpenChange={(o) => { setQaClientOpen(o); if (!o) setQaEmailError(null); }}>
                  <DialogContent>
                    <DialogHeader><DialogTitle>{L.qaClientTitle}</DialogTitle></DialogHeader>
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label>{L.clientName} *</Label>
                        <Input value={qaClient.name} onChange={e => setQaClient(s => ({ ...s, name: e.target.value }))} autoFocus />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{L.clientEmail}</Label>
                        <Input
                          type="email"
                          value={qaClient.email}
                          aria-invalid={!!qaEmailError}
                          onChange={e => { setQaClient(s => ({ ...s, email: e.target.value })); if (qaEmailError) setQaEmailError(null); }}
                          onBlur={e => setQaEmailError(isValidOptionalEmail(e.target.value) ? null : t("errors.validation.invalidEmail"))}
                        />
                        {qaEmailError && <p className="text-xs text-destructive">{qaEmailError}</p>}
                      </div>
                      <div className="space-y-1.5">
                        <Label>{L.clientPhone}</Label>
                        <Input value={qaClient.phone} onChange={e => setQaClient(s => ({ ...s, phone: e.target.value }))} />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setQaClientOpen(false)}>{L.cancel}</Button>
                      <Button onClick={handleQuickAddClient} disabled={!qaClient.name.trim() || createClient.isPending}>
                        {createClient.isPending ? t("calendar.creating") : L.saveClient}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                {/* Nested quick-add: service */}
                <Dialog open={qaServiceOpen} onOpenChange={setQaServiceOpen}>
                  <DialogContent>
                    <DialogHeader><DialogTitle>{L.qaServiceTitle}</DialogTitle></DialogHeader>
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label>{L.serviceName} *</Label>
                        <Input value={qaService.name} onChange={e => setQaService(s => ({ ...s, name: e.target.value }))} autoFocus />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label>{L.serviceDuration} ({L.durationMin}) *</Label>
                          <Input type="number" inputMode="numeric" min={1} step={1} value={qaService.duration_minutes}
                            onFocus={e => e.currentTarget.select()}
                            onChange={e => setQaService(s => ({ ...s, duration_minutes: e.target.value }))} />
                        </div>
                        <div className="space-y-1.5">
                          <Label>{L.servicePrice} ({cs})</Label>
                          <Input type="number" min={0} step="0.01" value={qaService.price}
                            onFocus={e => e.currentTarget.select()}
                            onChange={e => setQaService(s => ({ ...s, price: e.target.value }))} />
                        </div>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => setQaServiceOpen(false)}>{L.cancel}</Button>
                      <Button onClick={handleQuickAddService} disabled={!qaService.name.trim() || parseMeetingDuration(qaService.duration_minutes) === null || parseNonnegativePrice(qaService.price) === null || createService.isPending}>
                        {createService.isPending ? t("calendar.creating") : L.saveService}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <QueryFeedback pending={appointmentsPending} error={appointmentsError} retry={retryAppointments} />
        {/* Client booking link */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-muted/40 px-4 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{CT.linkTitle}</p>
            <p className="text-xs text-muted-foreground">{CT.linkHint}</p>
          </div>
          {bookingUrl ? (
            <>
              <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded-xl border border-border bg-card sm:max-w-md">
                <Link2 className="ml-3 h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate px-2 text-sm text-foreground">{bookingUrl.replace(/^https?:\/\//, "")}</span>
                <Button
                  type="button" variant="ghost" className="h-9 shrink-0 rounded-none border-l border-border"
                  onClick={async () => {
                    try { await navigator.clipboard.writeText(bookingUrl); window.__lovableEvents?.track?.("project.booking_link_copied", { source: "calendar_preview" }); toast({ title: CT.copied }); }
                    catch { toast({ title: CT.copied }); }
                  }}
                >
                  <Copy className="h-4 w-4" /> {CT.copy}
                </Button>
              </div>
              <a href={bookingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
                {CT.view} <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </>
          ) : (
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <span>{CT.linkMissing}</span>
              <Button variant="outline" size="sm" onClick={() => navigate("/calendar/settings")}>{CT.linkSetup}</Button>
            </div>
          )}
        </div>

        {/* Navigation + View & filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Period navigation */}
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
            <Button
              variant="ghost" size="icon" className="h-10 w-10 rounded-lg"
              aria-label={t("calendar.prev") || "Previous"}
              onClick={() => setCurrentDate(d => effectiveView === "month" ? addMonths(d, -1) : addDays(d, effectiveView === "day" ? -1 : -7))}
            ><ChevronLeft className="h-4 w-4" /></Button>
            <span className="px-2 text-sm font-semibold text-foreground whitespace-nowrap" aria-live="polite">
              {effectiveView === "day"
                ? format(currentDate, "EEE, MMM d, yyyy", { locale: dateLocale })
                : effectiveView === "month"
                  ? format(currentDate, "MMMM yyyy", { locale: dateLocale })
                  : `${format(weekStart, "EEE, MMM d", { locale: dateLocale })} – ${format(addDays(weekStart, 6), "EEE, MMM d, yyyy", { locale: dateLocale })}`}
            </span>
            <Button
              variant="ghost" size="icon" className="h-10 w-10 rounded-lg"
              aria-label={t("calendar.next") || "Next"}
              onClick={() => setCurrentDate(d => effectiveView === "month" ? addMonths(d, 1) : addDays(d, effectiveView === "day" ? 1 : 7))}
            ><ChevronRight className="h-4 w-4" /></Button>
          </div>

          <Button variant="outline" className="h-10 rounded-xl" onClick={() => setCurrentDate(new Date())}>
            {t("calendar.today") || "Today"}
          </Button>
          {!isMobile && (
            <div role="tablist" aria-label="Calendar view" className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
              {(["day", "week", "month"] as CalendarView[]).map(v => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={cn(
                    "h-8 px-4 text-xs rounded-lg transition-colors capitalize",
                    view === v ? "bg-muted text-foreground font-bold" : "text-muted-foreground font-medium hover:text-foreground"
                  )}
                >
                  {t(`calendar.view.${v}` as any) || v}
                </button>
              ))}
            </div>
          )}

          <Popover open={viewPanelOpen} onOpenChange={setViewPanelOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" className="ml-auto h-10 rounded-xl relative">
                <SlidersHorizontal className="h-4 w-4" /> {CT.viewFilters}
                {quickFilterCount > 0 && (
                  <span className="ml-1 min-w-[20px] h-5 px-1.5 rounded-full bg-muted text-foreground text-xs font-bold inline-flex items-center justify-center">{quickFilterCount}</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" collisionPadding={12} className="w-[min(360px,calc(100vw-24px))] p-0">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                <p className="text-sm font-semibold">{CT.viewFilters}</p>
                <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={CT.close} onClick={() => setViewPanelOpen(false)}><XIcon className="h-4 w-4" /></Button>
              </div>
              <div className="space-y-3 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{CT.viewGroup}</p>
                {([
                  { label: CT.density, value: calPrefs.density, opts: [["comfortable", CT.densityNormal], ["compact", CT.densityCompact]], set: (v: string) => updateCalPrefs({ density: v as any }) },
                  { label: CT.grid, value: calPrefs.gridMode, opts: [["fit", CT.gridFit], ["scroll", CT.gridScroll]], set: (v: string) => updateCalPrefs({ gridMode: v as any }) },
                ] as const).map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-3">
                    <span className="text-sm">{row.label}</span>
                    <div className="flex rounded-lg border border-border p-0.5">
                      {row.opts.map(([v, l]) => (
                        <button key={v} type="button" aria-pressed={row.value === v} onClick={() => row.set(v)}
                          className={cn("h-7 rounded-md px-2.5 text-xs whitespace-nowrap", row.value === v ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")}>
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm">{CT.highlight}</p>
                    <p className="text-xs text-muted-foreground">{CT.highlightHint}</p>
                  </div>
                  <Switch checked={calPrefs.highlightOutsideBooking} onCheckedChange={(v) => updateCalPrefs({ highlightOutsideBooking: v })} aria-label={CT.highlight} />
                </div>
              </div>
              <div className="space-y-2.5 border-t border-border px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{CT.filtersGroup}</p>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">{CT.client}</Label>
                  <Select value={calPrefs.filters.clientId} onValueChange={(v) => setQuickFilters({ clientId: v })}>
                    <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{CT.allClients}</SelectItem>
                      {activeClients.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">{CT.status}</Label>
                    <Select value={calPrefs.filters.status} onValueChange={(v) => setQuickFilters({ status: v as any })}>
                      <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{CT.allStatuses}</SelectItem>
                        <SelectItem value="scheduled">{CT.stScheduled}</SelectItem>
                        <SelectItem value="confirmed">{CT.stConfirmed}</SelectItem>
                        <SelectItem value="completed">{CT.stCompleted}</SelectItem>
                        <SelectItem value="cancelled">{CT.stCancelled}</SelectItem>
                        <SelectItem value="no-show">{CT.stNoShow}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">{CT.payment}</Label>
                    <Select value={calPrefs.filters.payment} onValueChange={(v) => setQuickFilters({ payment: v as any })}>
                      <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{CT.allPayments}</SelectItem>
                        <SelectItem value="paid">{CT.payPaid}</SelectItem>
                        <SelectItem value="awaiting">{CT.payAwaiting}</SelectItem>
                        <SelectItem value="unpaid">{CT.payUnpaid}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button variant="ghost" size="sm" className="w-full" disabled={quickFilterCount === 0} onClick={resetQuickFilters}>{CT.reset}</Button>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
                <span>{CT.autosave}</span>
                <button type="button" className="font-medium text-primary hover:underline" onClick={() => navigate("/calendar/settings")}>{CT.settings}</button>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {quickFilterCount > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground -mt-2">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{CT.activeFilters(quickFilterCount)}</span>
            <button type="button" className="font-medium text-primary hover:underline" onClick={resetQuickFilters}>{CT.reset}</button>
          </div>
        )}

        {effectiveView === "month" && (
          <div className="bg-card rounded-xl border border-border overflow-auto animate-fade-in flex-1 min-h-0">

            <div className="grid grid-cols-7 border-b border-border bg-muted/30">
              {DAY_KEYS.map((dk) => (
                <div key={dk} className="p-2 text-center text-xs font-medium text-muted-foreground">
                  {t(dk as any)}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {monthGridDays.map((day, i) => {
                const dayStr = format(day, "yyyy-MM-dd");
                const inMonth = isSameMonth(day, currentDate);
                const outsidePublicBookingGaps = publicBookingGapsForDay(day);
                const hasOutsidePublicBooking = outsidePublicBookingGaps.length > 0;
                const dayApts = visibleAppointments.filter(
                  (apt) => toUTCDateStr(new Date(apt.scheduled_at)) === dayStr,
                );
                const dayPending = visiblePendingRequests.filter(
                  (r) => toUTCDateStr(new Date(r.requested_slot_at)) === dayStr,
                );
                const isToday = isSameDay(day, new Date());
                const isMonthDayOff = isDayOff(day);
                return (
                  <div
                    key={i}
                    onClick={() => {
                      setForm((f) => ({ ...f, date: dayStr, time: f.time || "09:00" }));
                      setDurationDraft("60");
                      setBlockEnd(meetingEndTime(form.time || "09:00", 60));
                      setEndOverride(null);
                      const dow = day.getDay();
                      setRecurDays([dow === 0 ? 7 : dow]);
                      setServiceError(false);
                      setCreateOpen(true);
                    }}
                    className={cn(
                      "group/month-slot min-h-[110px] border-l border-b border-border p-1.5 cursor-pointer transition-colors relative overflow-hidden",
                      !inMonth && "bg-muted/20 text-muted-foreground",
                      "hover:bg-primary/5",
                      isToday && "bg-accent",
                      isMonthDayOff && "bg-destructive/[0.06]",
                    )}
                    title={hasOutsidePublicBooking ? ((t as any)("calendar.outsidePublicBookingTooltip") || "Clients do not see this time in the public calendar. You can add your own event.") : undefined}
                  >
                    {inMonth && calPrefs.highlightOutsideBooking && outsidePublicBookingGaps.map((gap, gapIdx) => (
                      <div
                        key={gapIdx}
                        className="pointer-events-none absolute inset-x-0 z-0 calendar-public-unavailable-band"
                        style={{ top: `${gap.topPct}%`, height: `${gap.heightPct}%` }}
                        aria-hidden="true"
                      />
                    ))}
                    <div className="relative z-10 flex items-center justify-between mb-1">
                      <span className={cn("text-xs font-semibold", isToday && "text-accent-foreground")}>
                        {format(day, "d")}
                      </span>
                      {isMonthDayOff ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[9px] font-medium text-destructive">
                          <CalendarOff className="h-2.5 w-2.5" />
                          {t("calendar.dayOffShort")}
                        </span>
                      ) : (
                        <Plus className="h-3.5 w-3.5 text-primary/40 opacity-0 group-hover/month-slot:opacity-100 transition-opacity" />
                      )}
                    </div>
                    <div className="relative z-10 space-y-0.5">
                      {(externalBusyByDate[dayStr]?.length ?? 0) > 0 && (
                        <div
                          data-testid="external-busy-month"
                          onClick={(e) => e.stopPropagation()}
                          title={googleText.busyTooltip}
                          className="truncate rounded border border-dashed border-muted-foreground/40 bg-muted px-1 py-0.5 text-[10px] leading-tight text-muted-foreground cursor-default"
                        >
                          {googleText.busy}{externalBusyByDate[dayStr].length > 1 ? ` · ${externalBusyByDate[dayStr].length}` : ""}
                        </div>
                      )}
                      {dayApts.slice(0, 3).map((apt: any) => {
                        const ss = getSessionStateStyle(apt);
                        const isGroupEvt = !!apt.group_session_id;
                        const groupName = apt.group_sessions?.groups?.name;
                        const displayName = isGroupEvt && groupName ? groupName : apt.clients?.name;
                        return (
                          <div
                            key={apt.id}
                            onClick={(e) => { e.stopPropagation(); openSessionSheet(apt); }}
                            className={cn(CALENDAR_CHIP_BASE, "hover:ring-1 hover:ring-ring/30", ss.card)}
                            title={`${fmtTime(apt.scheduled_at)} · ${displayName} · ${(t as any)(ss.labelKey) || ss.labelFallback}`}
                          >
                            <span className="font-medium">{fmtTime(apt.scheduled_at)}</span> {displayName}
                          </div>
                        );
                      })}
                      {dayPending.slice(0, 1).map((req) => (
                        <div
                          key={req.id}
                          onClick={(e) => { e.stopPropagation(); setInboxOpen(true); }}
                          className={cn(CALENDAR_CHIP_BASE, CALENDAR_BLOCK_REQUEST)}
                          title={t("booking.pendingRequest") || "Pending request"}
                        >
                          ⏳ {req.matched_client_name || req.first_name}
                        </div>
                      ))}
                      {monthHiddenCount(dayApts.length, dayPending.length) > 0 && (
                        <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[10px]" onClick={e => {
                          e.stopPropagation(); setCurrentDate(day); setView("day");
                        }}>
                          +{monthHiddenCount(dayApts.length, dayPending.length)} {t("calendar.more")}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {effectiveView !== "month" && (
        <div className="flex flex-col gap-4 flex-1 min-h-0 items-stretch">
        <div
          className="bg-card rounded-xl border border-border overflow-hidden animate-fade-in flex flex-col flex-1 min-w-0 min-h-0 w-full"
          style={{ touchAction: isMobile ? "pan-y" : undefined }}

          onTouchStart={isMobile ? (e) => {
            const t = e.touches[0];
            (e.currentTarget as any)._swipe = { x: t.clientX, y: t.clientY, cancelled: false };
          } : undefined}
          onTouchMove={isMobile ? (e) => {
            const s = (e.currentTarget as any)._swipe;
            if (!s || s.cancelled) return;
            const t = e.touches[0];
            const dx = t.clientX - s.x;
            const dy = t.clientY - s.y;
            // If vertical movement dominates, treat as scroll and cancel swipe
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
              s.cancelled = true;
            }
          } : undefined}
          onTouchEnd={isMobile ? (e) => {
            const s = (e.currentTarget as any)._swipe;
            (e.currentTarget as any)._swipe = null;
            if (!s || s.cancelled) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - s.x;
            const dy = t.clientY - s.y;
            if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) {
              setCurrentDate((d) => addDays(d, dx < 0 ? 1 : -1));
            }
          } : undefined}
        >
          <div ref={gridScrollRef} className="overflow-auto flex-1 min-h-0 min-w-0 w-full" style={{ scrollbarGutter: "stable", overscrollBehavior: "contain" }}>
            <table className="w-full border-collapse table-fixed min-w-[820px]">
              <colgroup>
                <col className={isMobile ? "w-[56px]" : "w-[72px]"} />
                {days.map((_, i) => <col key={i} />)}
              </colgroup>
              <thead ref={gridHeadRef} className="sticky top-0 z-20 bg-card">
                <tr className="border-b border-border">
                  <th className="p-3 sticky left-0 z-30 bg-card border-r border-border" />
                  {days.map((day, i) => {
                    const dayOffStatus = isDayOff(day);
                    const isTodayCol = isSameDay(day, new Date());
                    const ds = periodCapacity.dayStats[i];
                    return (
                      <th key={i} className={cn(
                        "px-2 py-2.5 text-center border-l calendar-day-head relative group font-normal",
                        isTodayCol ? "bg-primary/[0.06]" : "",
                        dayOffStatus && "bg-destructive/[0.06]",
                      )}>
                        <p className={cn(
                          "text-[11px] uppercase tracking-wide",
                          isTodayCol ? "text-primary font-semibold" : "text-muted-foreground",
                        )}>{format(day, "EEE", { locale: dateLocale })}</p>
                        <p className={cn(
                          "text-base font-semibold mt-0.5",
                          isTodayCol ? "text-primary" : "text-foreground",
                        )}>
                          {format(day, "MMM d", { locale: dateLocale })}
                        </p>
                        {dayOffStatus && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
                            <CalendarOff className="h-2.5 w-2.5" />
                            {t("calendar.dayOffShort")}
                          </span>
                        )}

                        <button
                          onClick={() => handleQuickDayOff(day)}
                          className="absolute bottom-0.5 right-0.5 opacity-0 group-hover:opacity-100 transition-opacity text-[9px] text-muted-foreground hover:text-foreground"
                          title={dayOffStatus ? t("calendar.removeDayOff") : t("calendar.addDayOff")}
                        >
                          {dayOffStatus ? "✓" : <CalendarOff className="h-3 w-3" />}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {hours.map((hour) => (
                  <tr key={hour}>
                    <td style={{ height: rowHeight }} className="sticky left-0 z-[5] bg-card text-right pr-3 border-b border-r calendar-hour-label align-middle">
                      <span className="text-xs text-foreground/80 font-semibold tabular-nums">{fmtHour(hour)}</span>
                    </td>
                    {days.map((day, dayIdx) => {
                      const isDayOffCol = isDayOff(day);
                      const events = getEventsForDayHour(day, hour);
                      const pendingReqs = getPendingRequestsForDayHour(day, hour);
                      const outsidePublicBookingGaps = publicBookingGapsForHour(day, hour);
                      const hasOutsidePublicBooking = outsidePublicBookingGaps.length > 0;
                      const hasAny = events.length > 0 || pendingReqs.length > 0;
                      return (
                        <td key={dayIdx}
                          onClick={() => {
                            if (hasAny) return;
                            const dateStr = format(day, "yyyy-MM-dd");
                            const timeStr = `${hour.toString().padStart(2, "0")}:00`;
                            setForm(f => ({ ...f, date: dateStr, time: timeStr }));
                            setDurationDraft("60");
                            setBlockEnd(meetingEndTime(timeStr, 60));
                            setEndOverride(null);
                            // Preselect the weekday for recurrence (1=Mon..7=Sun)
                            const dow = day.getDay();
                            setRecurDays([dow === 0 ? 7 : dow]);
                            setServiceError(false);
                            setCreateOpen(true);
                          }}
                          onDragOver={(e) => handleDragOver(e, day, hour)}
                          onDragLeave={handleDragLeave}
                          onDrop={(e) => handleDrop(e, day, hour)}
                          className={cn(
                            "relative border-l border-b calendar-grid-cell transition-colors",
                            isDayOffCol && "bg-destructive/[0.05]",
                            !hasAny && "hover:bg-primary/5 cursor-pointer group/slot",
                            dragOverSlot === `${format(day, "yyyy-MM-dd")}-${hour}` && dragAptId && canDropOnSlot(day, hour, dragAptId) && "bg-primary/15 ring-2 ring-primary/30 ring-inset",
                            dragOverSlot === `${format(day, "yyyy-MM-dd")}-${hour}` && dragAptId && !canDropOnSlot(day, hour, dragAptId) && "bg-destructive/10 ring-2 ring-destructive/30 ring-inset",
                          )}>
                          {calPrefs.highlightOutsideBooking && outsidePublicBookingGaps.map((gap, gapIdx) => (
                            <div
                              key={gapIdx}
                              className="pointer-events-none absolute inset-x-0 z-0 calendar-public-unavailable-band"
                              style={{ top: `${gap.topPct}%`, height: `${gap.heightPct}%` }}
                              aria-hidden="true"
                            />
                          ))}
                          {hasOutsidePublicBooking && !hasAny && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="absolute inset-0 z-[2]" aria-label={(t as any)("calendar.outsidePublicBookingLegend") || "Outside online booking hours"} />
                              </TooltipTrigger>
                              <TooltipContent className="max-w-64 text-xs">
                                {(t as any)("calendar.outsidePublicBookingTooltip") || "Clients do not see this time in the public calendar. You can add your own event."}
                              </TooltipContent>
                            </Tooltip>
                          )}
                          {!hasAny && !dragAptId && !dragBlockId && (
                            <div className="absolute inset-0 z-[3] flex items-center justify-center opacity-0 group-hover/slot:opacity-100 transition-opacity pointer-events-none">
                              <Plus className="h-4 w-4 text-primary/40" />
                            </div>
                          )}
                          {(externalBusyByDate[format(day, "yyyy-MM-dd")] || [])
                            .filter(seg => segmentAnchorHour(seg, displayStart, displayEnd) === hour)
                            .map(seg => (
                              <ExternalBusyBlock
                                key={seg.id}
                                segment={seg}
                                rowHeight={rowHeight}
                                cellHour={hour}
                                lastHourExclusive={displayEnd}
                                label={googleText.busy}
                                tooltip={googleText.busyTooltip}
                                besideMeeting={overlapsAnyRange(seg.startMin, seg.endMin, meetingRangesByDate[format(day, "yyyy-MM-dd")])}
                              />
                            ))}
                          {(blockedBlocksByDate[format(day, "yyyy-MM-dd")] || [])
                            .filter(b => Math.floor(toMin(b.start) / 60) === hour)
                            .map(b => (
                              <UnavailableTimeBlock
                                key={b.id}
                                block={b}
                                rowHeight={rowHeight}
                                cellHour={hour}
                                onSave={saveBlockedBlock}
                                onUnblock={(blk) => removeBlockedBlock(blk, true)}
                                onDelete={(blk) => removeBlockedBlock(blk, false)}
                                onDragStateChange={(dragging) => setDragBlockId(dragging ? b.id : null)}
                              />
                            ))}
                          {pendingReqs.map((req, idx) => {
                            const heightPx = Math.max((req.duration_minutes / 60) * rowHeight - 4, 20);
                            const name = req.matched_client_name || `${req.first_name}${req.last_name ? " " + req.last_name : ""}`.trim();
                            return (
                              <CalendarEventCard
                                key={req.id}
                                title={name}
                                subtitle={req.status === "needs_linking" ? (t("booking.needsLinking") || "Needs linking") : (t("booking.pending") || "Pending")}
                                tooltipMeta={t("booking.pendingRequest") || "Pending booking request"}
                                leadingIcon={<Inbox className="h-3 w-3" />}
                                toneClassName={CALENDAR_BLOCK_REQUEST}
                                heightPx={heightPx}
                                onClick={(e) => { e.stopPropagation(); setInboxOpen(true); }}
                                className="inset-x-1 z-20 hover:ring-2 hover:ring-warning/40"
                                style={{ top: `${idx * 4}px`, height: `${heightPx}px` }}
                              />
                            );
                          })}
                          {events.map((evt, evtIdx) => {
                            const ss = getSessionStateStyle(evt);
                            const heightPx = Math.max((evt.duration_minutes / 60) * rowHeight - 4, 20);
                            const isActiveEvt = evt.status === "scheduled" || evt.status === "confirmed" || evt.status === "reminder_sent";
                            const client = clients.find(c => c.id === evt.client_id);
                            const isGroupEvt = !!(evt as any).group_session_id;
                            const groupName = (evt as any).group_sessions?.groups?.name;
                            const needsConfirmation = !isGroupEvt && client?.confirmation_required && evt.confirmation_status !== "confirmed";
                            const isConfirmed = !isGroupEvt && evt.confirmation_status === "confirmed";
                            const displayName = (isGroupEvt && groupName ? groupName : (evt as any).clients?.name) || "";
                            const isNowEvt = isSessionInProgress(evt, nowMs);
                            // Split slot horizontally so concurrent events don't overlap (each is visible & clickable)
                            const total = events.length;
                            const evtStart = new Date(evt.scheduled_at).getUTCHours() * 60 + new Date(evt.scheduled_at).getUTCMinutes();
                            // Leave room for Google busy time at the same hour, so both stay visible.
                            const besideBusy = overlapsAnyRange(evtStart, evtStart + (Number(evt.duration_minutes) || 60), externalBusyByDate[format(day, "yyyy-MM-dd")]);
                            const widthPct = (besideBusy ? MEETING_SHARE_BESIDE_BUSY : 100) / total;
                            const leftPct = widthPct * evtIdx;
                            return (
                              <CalendarEventCard
                                key={evt.id}
                                title={displayName}
                                subtitle={gridDensity === "comfortable" ? ((evt as any).services?.name ?? null) : null}
                                tooltipMeta={(t as any)(ss.labelKey) || ss.labelFallback}
                                leadingIcon={isGroupEvt ? <Users className="h-3 w-3" /> : undefined}
                                toneClassName={ss.card}
                                heightPx={heightPx}
                                statusIcons={
                                  <>
                                    {isNowEvt && (
                                      <span className="rounded bg-primary px-1 text-[9px] font-bold uppercase leading-[14px] text-primary-foreground">
                                        {nowLabel}
                                      </span>
                                    )}
                                    {(evt as any).recurring_rule_id && <Repeat className="h-2.5 w-2.5 opacity-50" />}
                                    {needsConfirmation && <span className="h-2 w-2 rounded-full bg-warning" />}
                                    {isConfirmed && <span className="h-2 w-2 rounded-full bg-success" />}
                                  </>
                                }
                                draggable={isActiveEvt}
                                onDragStart={isActiveEvt ? (e) => handleDragStart(e, evt.id) : undefined}
                                onDragEnd={handleDragEnd}
                                onClick={(e) => { e.stopPropagation(); openSessionSheet(evt); }}
                                className={cn(
                                  "top-0 z-10 hover:ring-2 hover:ring-ring/30",
                                  isNowEvt && "z-[15] ring-2 ring-primary ring-offset-1 ring-offset-card shadow-md",
                                  isActiveEvt && "cursor-grab active:cursor-grabbing",
                                  dragAptId === evt.id && "opacity-40 ring-2 ring-primary",
                                )}
                                style={{ height: `${heightPx}px`, left: `calc(${leftPct}% + 4px)`, width: `calc(${widthPct}% - 8px)` }}
                              />
                            );
                          })}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>


        </div>
        )}

        </section>

      </div>




      <Sheet open={inboxOpen} onOpenChange={setInboxOpen}>

        <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Inbox className="h-4 w-4" /> {t("booking.inbox") || "Booking inbox"}
              {pendingRequests.length > 0 && (
                <Badge variant="outline" className="border-warning/40 text-warning">{pendingRequests.length}</Badge>
              )}
            </SheetTitle>
          </SheetHeader>
          <div className="mt-4">
            <BookingInboxPanel className="w-full" />
          </div>
        </SheetContent>
      </Sheet>


      {/* Add day off */}
      <Dialog open={addDayOffOpen} onOpenChange={(o) => { setAddDayOffOpen(o); if (!o) setNewDayOffDate(""); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("settings.addDayOff") || "Add day off"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="rounded-xl border bg-card p-2 flex justify-center">
              <CalendarPicker
                mode="single"
                locale={dateLocale}
                weekStartsOn={1}
                selected={newDayOffDate ? new Date(`${newDayOffDate}T00:00:00`) : undefined}
                onSelect={(d) => setNewDayOffDate(d ? format(d, "yyyy-MM-dd") : "")}
                className="p-0 pointer-events-auto"
              />
            </div>
            {newDayOffDate && (
              <p className="text-sm text-muted-foreground text-center">
                {format(new Date(`${newDayOffDate}T00:00:00`), "PP", { locale: dateLocale })}
              </p>
            )}
            <Button
              className="w-full"
              disabled={!newDayOffDate}
              onClick={async () => {
                if (!newDayOffDate) return;
                setAddDayOffOpen(false);
                await handleQuickDayOff(new Date(`${newDayOffDate}T00:00:00`));
                setNewDayOffDate("");
              }}
            >
              {t("common.save") || "Save"}
            </Button>
          </div>

        </DialogContent>
      </Dialog>

      {/* All upcoming days off */}
      <Dialog open={daysOffListOpen} onOpenChange={setDaysOffListOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("settings.daysOff") || "Days off"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {upcomingDaysOff.length === 0 ? (
              <p className="text-sm text-muted-foreground">{(t as any)("calendar.noDaysOff") || "No upcoming days off."}</p>
            ) : (
              upcomingDaysOff.map((d: any) => (
                <div key={d.id} className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm">
                  <span className="font-medium text-foreground tabular-nums">
                    {format(new Date(`${d.date}T00:00:00`), "PP", { locale: dateLocale })}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">{d.label || dayOffTypeLabel(d.type)}</span>
                  <Button
                    variant="ghost" size="sm" className="ml-auto text-destructive"
                    onClick={async () => {
                      await deleteDayOff.mutateAsync(d.id);
                      toast({ title: t("toast.dayOffRemoved") });
                    }}
                  >
                    {t("common.delete") || "Delete"}
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      <SessionDetailSheet
        appointment={detailApt ? appointments.find(a => a.id === detailApt.id) ?? (linkedAppointment?.id === detailApt.id ? linkedAppointment : detailApt) : null}
        open={sessionSheetOpen}
        onOpenChange={(o) => { setSessionSheetOpen(o); if (!o) setDetailApt(null); }}
        use12h={use12h}
      />

      {/* Day-off cancellation confirmation modal */}
      <Dialog open={!!dayOffConfirm} onOpenChange={(o) => { if (!o) setDayOffConfirm(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("dayOff.cancelTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("dayOff.cancelDesc", { count: dayOffConfirm?.affectedApts.length.toString() ?? "0" })}
            </p>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {dayOffConfirm?.affectedApts.map((apt: any) => (
                <div key={apt.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50 text-sm">
                  <span className="font-medium">{apt.group_session_id && apt.group_sessions?.groups?.name ? apt.group_sessions.groups.name : apt.clients?.name}</span>
                  <span className="text-muted-foreground">
                    {fmtTime(apt.scheduled_at)} · {apt.services?.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDayOffConfirm(null)}>
              {t("dayOff.keepSessions")}
            </Button>
            <Button variant="destructive" onClick={handleConfirmDayOffCancel} disabled={bulkCancel.isPending}>
              {bulkCancel.isPending ? t("common.saving") : t("dayOff.cancelConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recurring move scope dialog */}
      <RecurringBlockScopeDialog
        mode={blockScopeAsk?.mode ?? null}
        busy={blockScopeBusy}
        onConfirm={confirmBlockScope}
        onCancel={cancelBlockScope}
      />

      <Dialog open={recurMoveOpen} onOpenChange={(o) => { if (!o) { setRecurMoveOpen(false); pendingMove.current = null; } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("calendar.moveRecurringTitle")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t("calendar.moveRecurringDesc")}</p>
          <div className="flex flex-col gap-2 mt-2">
            <Button variant="outline" onClick={() => handleRecurringMoveScope("this")}>
              {t("recurring.thisOnly")}
            </Button>
            <Button variant="outline" onClick={() => handleRecurringMoveScope("following")}>
              {t("recurring.thisAndFollowing")}
            </Button>
            <Button variant="outline" onClick={() => handleRecurringMoveScope("all")}>
              {t("recurring.allInSeries")}
            </Button>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setRecurMoveOpen(false); pendingMove.current = null; }}>
              {t("common.cancel")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}

