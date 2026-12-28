import { useCallback, useEffect, useMemo, useState } from "react";
import { bookingNeedsApproval, confirmationLacksMeeting } from "@/lib/bookingOutcome";
import { bookingSlotSummary, bookingSlotTime } from "@/lib/bookingSlotLabel";
import { originFromParam, recordBookingOrigin, recordPublicPageEvent } from "@/lib/publicPageTracking";
import { useParams, useSearchParams } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import bookingRoom from "@/assets/booking-room.jpg";
import { CalendarCheck, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, Hourglass, Globe, Loader2, MapPin, Mail, Building2 } from "lucide-react";
import { z } from "zod";
import { toast } from "@/hooks/use-toast";
import { describeError } from "@/lib/errorMessages";
import { getStoredLang, setViewLang, clearViewLang } from '@/i18n/LanguageContext';
import { PUBLIC_NAV_COPY } from '@/lib/publicLanguage';
import { SeoHead } from "@/components/SeoHead";
import { TherapistProfileView } from "@/components/therapist/TherapistProfileView";
import { TP_COPY, normalizeProfile, type TherapistProfileData } from "@/lib/therapistProfile";

type PageInfo = {
  display_name: string;
  session_duration_minutes: number;
  mode: "manual" | "auto";
  is_active: boolean;
  language: string;
  timezone: string;
  show_practice_profile?: boolean;
  business_name?: string | null;
  business_address?: string | null;
  practice_email?: string | null;
  avatar_url?: string | null;
};

type Lang = "en" | "uk" | "fr" | "pl" | "de" | "ru";

const PICKER_COPY: Record<Lang, {
  heading: string; intro: string; selectDate: string; selectDateHint: string; selectTime: string; slotsFor: string;
  today: string; available: (n: number) => string; yourTz: string; duration: string; continue: string;
}> = {
  de: { heading: "Datum und Uhrzeit wählen", intro: "Wählen Sie einen Termin. Alle Zeiten werden in der Zeitzone der Fachperson angezeigt.", selectDate: "Datum wählen", selectDateHint: "Wählen Sie einen Tag mit freien Terminen.", selectTime: "Uhrzeit wählen", slotsFor: "Freie Termine für", today: "Heute", available: (n) => `${n} freie Termine`, yourTz: "Zeitzone:", duration: "Dauer:", continue: "Weiter" },
  ru: { heading: "Выберите дату и время", intro: "Выберите удобные дату и время. Время указано в часовом поясе специалиста.", selectDate: "Выберите дату", selectDateHint: "Выберите день со свободным временем.", selectTime: "Выберите время", slotsFor: "Свободное время на", today: "Сегодня", available: (n) => `Свободных мест: ${n}`, yourTz: "Часовой пояс:", duration: "Длительность:", continue: "Продолжить" },
  en: { heading: "Choose a date and time", intro: "Choose a convenient date and time for your meeting. All times are shown in the specialist's time zone.", selectDate: "Select date", selectDateHint: "Choose a day with available time slots.", selectTime: "Select time", slotsFor: "Available time slots for", today: "Today", available: (n) => `${n} available time ${n === 1 ? "slot" : "slots"}`, yourTz: "Time zone:", duration: "Meeting duration:", continue: "Continue" },
  uk: { heading: "Оберіть дату та час", intro: "Оберіть зручні дату й час. Час показано в часовому поясі спеціаліста.", selectDate: "Оберіть дату", selectDateHint: "Оберіть день із вільним часом.", selectTime: "Оберіть час", slotsFor: "Вільний час на", today: "Сьогодні", available: (n) => `Вільних слотів: ${n}`, yourTz: "Часовий пояс:", duration: "Тривалість:", continue: "Продовжити" },
  fr: { heading: "Choisissez une date et une heure", intro: "Choisissez une date et une heure. Les horaires sont affichés dans le fuseau du spécialiste.", selectDate: "Choisir une date", selectDateHint: "Choisissez un jour avec des créneaux libres.", selectTime: "Choisir l'heure", slotsFor: "Créneaux disponibles le", today: "Aujourd'hui", available: (n) => `${n} créneau${n === 1 ? "" : "x"} disponible${n === 1 ? "" : "s"}`, yourTz: "Fuseau horaire :", duration: "Durée :", continue: "Continuer" },
  pl: { heading: "Wybierz datę i godzinę", intro: "Wybierz dogodną datę i godzinę. Godziny są w strefie czasowej specjalisty.", selectDate: "Wybierz datę", selectDateHint: "Wybierz dzień z wolnymi terminami.", selectTime: "Wybierz godzinę", slotsFor: "Wolne terminy na", today: "Dziś", available: (n) => `Wolne terminy: ${n}`, yourTz: "Strefa czasowa:", duration: "Czas trwania:", continue: "Dalej" },
};
function normLang(v: unknown): Lang {
  const s = String(v || "").toLowerCase().slice(0, 2);
  return s === "uk" || s === "fr" || s === "pl" || s === "de" || s === "ru" ? (s as Lang) : "en";
}

const COPY: Record<Lang, {
  invalid: string; inactive: string;
  thankYou: string; requestReceived: string; sessionConfirmed: string;
  minSession: (n: number) => string;
  chooseTime: string;
  noSlots14: string; contactDirect: string;
  slot: (n: number) => string;
  noTimesThisDay: string;
  changeTime: string;
  yourSession: string;
  minutes: (n: number) => string;
  yourDetails: string;
  firstName: string; lastName: string; email: string; phone: string; comment: string;
  consent: string;
  confirmBooking: string; requestBooking: string;
  manualNote: string;
  checkForm: string;
  takenTitle: string; takenDesc: string; couldNotBook: string;
}> = {
  de: {
    invalid: "Dieser Buchungslink ist ungültig oder wurde deaktiviert.",
    inactive: "Dieser Buchungslink ist nicht mehr aktiv. Kontaktieren Sie die Fachperson direkt.",
    thankYou: "Vielen Dank!",
    requestReceived: "Ihre Terminanfrage wurde registriert. Sie erhalten eine E-Mail, sobald die Fachperson sie bestätigt.",
    sessionConfirmed: "Ihre Terminanfrage wurde registriert. Sie erhalten eine E-Mail, sobald die Fachperson sie bestätigt.",
    minSession: (n) => `Termin: ${n} Min.`,
    chooseTime: "Uhrzeit wählen",
    noSlots14: "Keine freien Termine in den nächsten 14 Tagen.",
    contactDirect: "Kontaktieren Sie die Fachperson direkt, um einen Termin zu vereinbaren.",
    slot: (n) => n === 1 ? "Termin" : "Termine",
    noTimesThisDay: "An diesem Tag sind keine Termine frei.",
    changeTime: "Uhrzeit ändern",
    yourSession: "Ihr Termin",
    minutes: (n) => `${n} Minuten`,
    yourDetails: "Ihre Angaben",
    firstName: "Vorname *",
    lastName: "Nachname",
    email: "E-Mail *",
    phone: "Telefon (optional)",
    comment: "Kommentar (optional)",
    consent: "Ich stimme der Verarbeitung meiner personenbezogenen Daten zur Vereinbarung dieses Termins zu.",
    confirmBooking: "Buchung bestätigen",
    requestBooking: "Termin anfragen",
    manualNote: "Die Fachperson prüft und bestätigt Ihre Anfrage per E-Mail.",
    checkForm: "Bitte prüfen Sie die Formularfelder.",
    takenTitle: "Dieser Termin wurde gerade gebucht",
    takenDesc: "Bitte wählen Sie einen anderen freien Termin.",
    couldNotBook: "Buchung nicht möglich",
  },
  ru: {
    invalid: "Эта ссылка для записи недействительна или отключена.",
    inactive: "Эта ссылка больше не активна. Свяжитесь со специалистом напрямую.",
    thankYou: "Спасибо!",
    requestReceived: "Ваш запрос на встречу зарегистрирован. Вы получите письмо, когда специалист подтвердит запись.",
    sessionConfirmed: "Ваш запрос на встречу зарегистрирован. Вы получите письмо, когда специалист подтвердит запись.",
    minSession: (n) => `Встреча ${n} мин`,
    chooseTime: "Выберите время",
    noSlots14: "Нет свободного времени в ближайшие 14 дней.",
    contactDirect: "Свяжитесь со специалистом напрямую, чтобы договориться о времени.",
    slot: (_n) => "мест",
    noTimesThisDay: "В этот день нет свободного времени.",
    changeTime: "Изменить время",
    yourSession: "Ваша встреча",
    minutes: (n) => `${n} минут`,
    yourDetails: "Ваши данные",
    firstName: "Имя *",
    lastName: "Фамилия",
    email: "Email *",
    phone: "Телефон (необязательно)",
    comment: "Комментарий (необязательно)",
    consent: "Я согласен на обработку моих персональных данных для организации этой встречи.",
    confirmBooking: "Подтвердить запись",
    requestBooking: "Запросить запись",
    manualNote: "Специалист рассмотрит и подтвердит ваш запрос по электронной почте.",
    checkForm: "Проверьте поля формы.",
    takenTitle: "Это время только что заняли",
    takenDesc: "Выберите другое свободное время.",
    couldNotBook: "Не удалось записаться",
  },
  en: {
    invalid: "This booking link is not valid or has been disabled.",
    inactive: "This booking link is no longer active. Please contact the specialist directly.",
    thankYou: "Thank you!",
    requestReceived: "Your booking request has been registered. You'll receive a confirmation email once the specialist approves it.",
    sessionConfirmed: "Your booking request has been registered. You'll receive a confirmation email once the specialist approves it.",
    minSession: (n) => `${n} min meeting`,
    chooseTime: "Choose a time",
    noSlots14: "No available slots in the next 14 days.",
    contactDirect: "Please contact the specialist directly to arrange a time.",
    slot: (n) => (n === 1 ? "slot" : "slots"),
    noTimesThisDay: "No times available on this day.",
    changeTime: "Change time",
    yourSession: "Your meeting",
    minutes: (n) => `${n} minutes`,
    yourDetails: "Your details",
    firstName: "First name *", lastName: "Last name", email: "Email *", phone: "Phone (optional)", comment: "Comment (optional)",
    consent: "I consent to the processing of my personal data for the purpose of arranging this meeting.",
    confirmBooking: "Confirm booking", requestBooking: "Request booking",
    manualNote: "The specialist will review and confirm your request via email.",
    checkForm: "Please check the form fields.",
    takenTitle: "This time was just booked", takenDesc: "Please pick another available time.", couldNotBook: "Could not book",
  },
  uk: {
    invalid: "Це посилання для бронювання недійсне або вимкнене.",
    inactive: "Це посилання більше не активне. Будь ласка, зверніться до спеціаліста безпосередньо.",
    thankYou: "Дякуємо!",
    requestReceived: "Ваш запит на зустріч зареєстровано. Ви отримаєте лист із підтвердженням після того, як спеціаліст підтвердить запис.",
    sessionConfirmed: "Ваш запит на зустріч зареєстровано. Ви отримаєте лист із підтвердженням після того, як спеціаліст підтвердить запис.",
    minSession: (n) => `Зустріч ${n} хв`,
    chooseTime: "Оберіть час",
    noSlots14: "Немає доступних слотів у найближчі 14 днів.",
    contactDirect: "Будь ласка, зверніться до спеціаліста безпосередньо, щоб домовитися про час.",
    slot: (_n) => "слотів",
    noTimesThisDay: "На цей день немає доступного часу.",
    changeTime: "Змінити час",
    yourSession: "Ваша зустріч",
    minutes: (n) => `${n} хвилин`,
    yourDetails: "Ваші дані",
    firstName: "Ім'я *", lastName: "Прізвище", email: "Email *", phone: "Телефон (необов'язково)", comment: "Коментар (необов'язково)",
    consent: "Я погоджуюся на обробку моїх персональних даних для організації цієї зустрічі.",
    confirmBooking: "Підтвердити бронювання", requestBooking: "Запросити бронювання",
    manualNote: "Спеціаліст перегляне та підтвердить ваш запит електронною поштою.",
    checkForm: "Будь ласка, перевірте поля форми.",
    takenTitle: "Цей час щойно зайняли", takenDesc: "Будь ласка, оберіть інший доступний час.", couldNotBook: "Не вдалося забронювати",
  },
  fr: {
    invalid: "Ce lien de réservation n'est pas valide ou a été désactivé.",
    inactive: "Ce lien de réservation n'est plus actif. Veuillez contacter le spécialiste directement.",
    thankYou: "Merci !",
    requestReceived: "Votre demande de réservation a été enregistrée. Vous recevrez un email de confirmation dès que le spécialiste l'aura validée.",
    sessionConfirmed: "Votre demande de réservation a été enregistrée. Vous recevrez un email de confirmation dès que le spécialiste l'aura validée.",
    minSession: (n) => `Rendez-vous de ${n} min`,
    chooseTime: "Choisir un horaire",
    noSlots14: "Aucun créneau disponible dans les 14 prochains jours.",
    contactDirect: "Veuillez contacter le spécialiste directement pour fixer un rendez-vous.",
    slot: (n) => (n === 1 ? "créneau" : "créneaux"),
    noTimesThisDay: "Aucun horaire disponible ce jour-là.",
    changeTime: "Changer l'horaire",
    yourSession: "Votre rendez-vous",
    minutes: (n) => `${n} minutes`,
    yourDetails: "Vos coordonnées",
    firstName: "Prénom *", lastName: "Nom", email: "Email *", phone: "Téléphone (optionnel)", comment: "Commentaire (optionnel)",
    consent: "Je consens au traitement de mes données personnelles aux fins de l'organisation de ce rendez-vous.",
    confirmBooking: "Confirmer la réservation", requestBooking: "Demander une réservation",
    manualNote: "Le spécialiste examinera et confirmera votre demande par email.",
    checkForm: "Veuillez vérifier les champs du formulaire.",
    takenTitle: "Ce créneau vient d'être réservé", takenDesc: "Veuillez choisir un autre horaire disponible.", couldNotBook: "Échec de la réservation",
  },
  pl: {
    invalid: "Ten link rezerwacji jest nieprawidłowy lub został wyłączony.",
    inactive: "Ten link rezerwacji nie jest już aktywny. Skontaktuj się ze specjalistą bezpośrednio.",
    thankYou: "Dziękujemy!",
    requestReceived: "Twoja prośba o rezerwację została zarejestrowana. Otrzymasz email z potwierdzeniem, gdy specjalista ją zatwierdzi.",
    sessionConfirmed: "Twoja prośba o rezerwację została zarejestrowana. Otrzymasz email z potwierdzeniem, gdy specjalista ją zatwierdzi.",
    minSession: (n) => `Spotkanie ${n} min`,
    chooseTime: "Wybierz termin",
    noSlots14: "Brak dostępnych terminów w ciągu najbliższych 14 dni.",
    contactDirect: "Skontaktuj się ze specjalistą bezpośrednio, aby umówić termin.",
    slot: (n) => (n === 1 ? "termin" : "terminów"),
    noTimesThisDay: "Brak dostępnych godzin tego dnia.",
    changeTime: "Zmień termin",
    yourSession: "Twoje spotkanie",
    minutes: (n) => `${n} minut`,
    yourDetails: "Twoje dane",
    firstName: "Imię *", lastName: "Nazwisko", email: "Email *", phone: "Telefon (opcjonalnie)", comment: "Komentarz (opcjonalnie)",
    consent: "Wyrażam zgodę na przetwarzanie moich danych osobowych w celu organizacji tego spotkania.",
    confirmBooking: "Potwierdź rezerwację", requestBooking: "Poproś o rezerwację",
    manualNote: "Specjalista przejrzy i potwierdzi Twoją prośbę przez email.",
    checkForm: "Sprawdź pola formularza.",
    takenTitle: "Ten termin został właśnie zarezerwowany", takenDesc: "Wybierz inny dostępny termin.", couldNotBook: "Nie udało się zarezerwować",
  },
};

const LOCALE_MAP: Record<Lang, string> = { en: "en-US", uk: "uk-UA", fr: "fr-FR", pl: "pl-PL", de: "de-DE", ru: "ru-RU" };

const formSchema = z.object({
  first_name: z.string().trim().min(1).max(120),
  last_name: z.string().trim().max(120).optional().or(z.literal("")),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  comment: z.string().trim().max(2000).optional().or(z.literal("")),
  consent: z.literal(true),
});

function fmtDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default function PublicBookingPage() {
  const { token } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [aboutProfile, setAboutProfile] = useState<TherapistProfileData | null>(null);
  const view = searchParams.get("view") === "about" && aboutProfile ? "about" : "book";
  const setView = (v: "about" | "book") => {
    const params = new URLSearchParams(searchParams);
    if (v === "about") params.set("view", "about"); else params.delete("view");
    setSearchParams(params, { replace: false });
    window.scrollTo({ top: 0 });
  };
  useEffect(() => {
    if (!token) return;
    let on = true;
    void supabase.rpc("public_get_therapist_profile", { p_token: token }).then(({ data }) => {
      if (on && data) setAboutProfile(normalizeProfile(data));
    });
    return () => { on = false; };
  }, [token]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slots, setSlots] = useState<string[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [activeDay, setActiveDay] = useState<string | null>(null);
  // Set when an auto-refresh removed the slot the visitor had selected.
  const [slotGone, setSlotGone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ requiresApproval: boolean } | null>(null);
  const [langOverride, setLangOverride] = useState<Lang | null>(null);

  // Resolve language: URL parameter > manual override > existing app/browser preference.
  const urlLang = searchParams.get("lang");
  const lang: Lang = urlLang
    ? normLang(urlLang)
    : langOverride ?? normLang(getStoredLang());
  const L = COPY[lang];
  const intlLocale = LOCALE_MAP[lang];
  // Display only: a booking link never changes the language this browser or an account remembers.
  useEffect(() => { setViewLang(lang); }, [lang]);
  useEffect(() => () => clearViewLang(), []);

  function changeLang(next: Lang) {
    setLangOverride(next);
    const params = new URLSearchParams(searchParams);
    params.set("lang", next);
    setSearchParams(params, { replace: true });
  }

  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      const { data, error } = await supabase.rpc("public_get_booking_page", { p_token: token });
      if (!active) return;
      if (error || !data || (Array.isArray(data) && data.length === 0)) {
        setError("invalid");
      } else {
        const row = (Array.isArray(data) ? data[0] : data) as PageInfo;
        recordPublicPageEvent(token, "booking_page_view", originFromParam(searchParams.get("from")));
        if (!row.is_active) setError("inactive");
        else { setInfo(row); window.__lovableEvents?.track?.("project.booking_link_opened", {}); }
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [token]);

  /**
   * Load the next 14 days of slots. Kept in a ref-stable callback so the same
   * fetch can be re-run by the auto-refresh triggers below (interval, tab
   * focus, and realtime signals) — clients must never act on a stale list.
   */
  const loadSlots = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!info || !token) return;
      if (!opts?.silent) setSlotsLoading(true);
      const from = new Date();
      const to = new Date();
      to.setDate(to.getDate() + 14);
      const { data, error } = await supabase.rpc("public_get_available_slots", {
        p_token: token,
        p_from_date: fmtDate(from),
        p_to_date: fmtDate(to),
      });
      if (error) {
        if (!opts?.silent) setError(describeError(error));
      } else {
        // Always chronological: earliest date/time first (sort BEFORE the cap
        // so the first slots we keep are the soonest ones).
        const next = ((data as any[]) || [])
          .map((r) => r.slot_at)
          .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
          .slice(0, 200);
        setSlots((prev) => (prev.length === next.length && prev.every((s, i) => s === next[i]) ? prev : next));
        // If the visitor had picked a slot that has since been taken or
        // blocked, drop the selection and tell them right away.
        setSelectedSlot((cur) => {
          if (cur && !next.includes(cur)) {
            setSlotGone(true);
            return null;
          }
          return cur;
        });
      }
      if (!opts?.silent) setSlotsLoading(false);
    },
    [info, token],
  );

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  // Tell the visitor as soon as their chosen time stops being available.
  useEffect(() => {
    if (!slotGone) return;
    toast({ title: L.takenTitle, description: L.takenDesc, variant: "destructive" });
    setSlotGone(false);
  }, [slotGone, L]);

  // --- Auto-refresh -------------------------------------------------------
  // 1) Realtime: any new/changed pending request, appointment, unavailable
  //    time or availability rule invalidates the published slot list.
  // 2) Polling every 45s as a safety net (realtime may be unavailable to
  //    anonymous visitors depending on row access).
  // 3) On tab focus / visibility change, so a page left open never submits
  //    against a list built minutes ago.
  useEffect(() => {
    if (!info || !token) return;
    const refresh = () => loadSlots({ silent: true });

    const channel = supabase
      .channel(`public-booking-${token}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "session_booking_requests" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "days_off" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "booking_availability" }, refresh)
      .subscribe();

    const interval = window.setInterval(refresh, 45_000);
    const onFocus = () => refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [info, token, loadSlots]);

  // Display label for the practitioner's working timezone (informational only).
  const tzLabel = info?.timezone || "UTC";
  // Slot timestamps are stored in wall-clock UTC (same convention as the
  // internal Calendar), so render them in UTC to stay in sync.
  const tz = "UTC";

  const groupedByDay = useMemo(() => {
    const m: Record<string, { label: string; slots: string[] }> = {};
    const ordered = [...slots].sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
    for (const s of ordered) {
      const d = new Date(s);
      const key = d.toLocaleDateString("en-CA", { timeZone: tz });
      const label = d.toLocaleDateString(intlLocale, {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: tz,
      });
      if (!m[key]) m[key] = { label, slots: [] };
      m[key].slots.push(s);
    }
    return m;
  }, [slots, tz, intlLocale]);

  const dayKeys = useMemo(() => Object.keys(groupedByDay).sort(), [groupedByDay]);

  useEffect(() => {
    if (!activeDay && dayKeys.length > 0) setActiveDay(dayKeys[0]);
    if (activeDay && !dayKeys.includes(activeDay) && dayKeys.length > 0) setActiveDay(dayKeys[0]);
  }, [dayKeys, activeDay]);

  // Month calendar for the redesigned picker.
  const [pendingSlot, setPendingSlot] = useState<string | null>(null);
  const [viewMonth, setViewMonth] = useState<{ y: number; m: number }>(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  useEffect(() => {
    if (!activeDay) return;
    const [y, m] = activeDay.split("-").map(Number);
    setViewMonth((v) => (v.y === y && v.m === m - 1 ? v : { y, m: m - 1 }));
  }, [activeDay]);
  const shiftMonth = (delta: number) =>
    setViewMonth((v) => { const d = new Date(Date.UTC(v.y, v.m + delta, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
  const monthCells = useMemo(() => {
    const first = new Date(Date.UTC(viewMonth.y, viewMonth.m, 1));
    const offset = (first.getUTCDay() + 6) % 7; // Monday first
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(Date.UTC(viewMonth.y, viewMonth.m, 1 - offset + i));
      return { key: d.toISOString().slice(0, 10), day: d.getUTCDate(), inMonth: d.getUTCMonth() === viewMonth.m };
    }).filter((c, i, arr) => i < 35 || arr.slice(35).some((x) => x.inMonth));
  }, [viewMonth]);
  const weekdayLabels = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(intlLocale, { weekday: "short", timeZone: "UTC" })),
    [intlLocale],
  );
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: info?.timezone || undefined });
  const X = PICKER_COPY[lang];

  async function getIpHash(): Promise<string | null> {
    try {
      const fingerprint = `${navigator.userAgent}|${navigator.language}|${screen.width}x${screen.height}`;
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fingerprint));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
    } catch {
      return null;
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedSlot || !token) return;
    const fd = new FormData(e.currentTarget);
    const parsed = formSchema.safeParse({
      first_name: String(fd.get("first_name") ?? ""),
      last_name: String(fd.get("last_name") ?? ""),
      email: String(fd.get("email") ?? ""),
      phone: String(fd.get("phone") ?? ""),
      comment: String(fd.get("comment") ?? ""),
      consent: fd.get("consent") === "on",
    });
    if (!parsed.success) {
      toast({ title: L.checkForm, variant: "destructive" });
      return;
    }
    if (fd.get("website")) return;

    setSubmitting(true);
    const ip_hash = await getIpHash();
    const { data, error } = await supabase.rpc("public_create_booking", {
      p_token: token,
      p_slot_at: selectedSlot,
      p_first_name: parsed.data.first_name,
      p_last_name: parsed.data.last_name || null,
      p_email: parsed.data.email,
      p_phone: parsed.data.phone || null,
      p_comment: parsed.data.comment || null,
      p_consent: true,
      p_ip_hash: ip_hash,
    });
    setSubmitting(false);
    if (error) {
      const isTaken = /no longer available/i.test(error.message);
      toast({
        title: isTaken ? L.takenTitle : L.couldNotBook,
        description: isTaken ? L.takenDesc : describeError(error.message),
        variant: "destructive",
      });
      if (isTaken) {
        setSelectedSlot(null);
        setSlotsLoading(true);
        const from = new Date();
        const to = new Date();
        to.setDate(to.getDate() + 14);
        const { data: fresh } = await supabase.rpc("public_get_available_slots", {
          p_token: token,
          p_from_date: fmtDate(from),
          p_to_date: fmtDate(to),
        });
        setSlots(
          ((fresh as any[]) || [])
            .map((r) => r.slot_at)
            .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
            .slice(0, 200),
        );
        setSlotsLoading(false);
      }
      return;
    }
    const row = Array.isArray(data) ? data[0] : (data as any);
    // Only a request the server marked confirmed is shown as a confirmed meeting.
    setDone({ requiresApproval: bookingNeedsApproval(row) });
    recordBookingOrigin(row?.request_id, originFromParam(searchParams.get("from")));

    // Notify the specialist in the background; never block or fail the booking.
    if (row?.request_id) {
      supabase.functions
        .invoke("send-booking-owner-notification", { body: { requestId: row.request_id, email: parsed.data.email } })
        .then(({ error }) => { if (error) console.warn("owner booking email failed", error); })
        .catch((e) => console.warn("owner booking email failed", e));
    }

    // If the booking was auto-confirmed (link mode = auto and the client matched
    // an existing profile), trigger the confirmation email immediately. Manual
    // mode emails are sent by the therapist from the Booking Inbox on approval.
    // Confirmed bookings get the confirmation; pending ones get "request received".
    if (row?.request_id) {
      try {
        const slot = new Date(selectedSlot);
        const lang = normLang(info?.language);
        const dateFmt = slot.toLocaleDateString(lang, {
          year: "numeric", month: "long", day: "numeric", timeZone: "UTC",
        });
        const timeFmt = slot.toLocaleTimeString(lang, {
          hour: "2-digit", minute: "2-digit", timeZone: "UTC",
        });
        const specialistName =
          info?.business_name || info?.display_name || "your specialist";
        const clientName =
          `${parsed.data.first_name}${parsed.data.last_name ? " " + parsed.data.last_name : ""}`.trim() || "Client";
        const { data: mail } = await supabase.functions.invoke("send-booking-confirmation-email", {
          body: {
            requestId: row.request_id,
            email: parsed.data.email,
            clientName,
            specialistName,
            sessionDate: dateFmt,
            sessionTime: timeFmt,
            language: lang,
          },
        });
        // The server found no meeting behind the confirmation: say "request received".
        if (confirmationLacksMeeting(mail)) setDone({ requiresApproval: true });
      } catch (e) {
        console.warn("auto-confirm email send failed", e);
      }
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !info) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <SeoHead lang={lang} path={`/book/${token ?? ""}`} title={`${L.requestBooking} — Solo .Bizz`} description={X.intro} noindex />
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center text-muted-foreground">{error === "inactive" ? L.inactive : error === "invalid" || !info ? L.invalid : error}</CardContent>
        </Card>
      </div>
    );
  }

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <SeoHead lang={lang} path={`/book/${token ?? ""}`} title={`${L.requestBooking} — Solo .Bizz`} description={X.intro} noindex />
        <Card className="max-w-md w-full">
          <CardContent className="pt-8 pb-8 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-primary mb-3" />
            <h1 className="text-xl font-semibold mb-2">{L.thankYou}</h1>
            <p className="text-sm text-muted-foreground">
              {done.requiresApproval ? L.requestReceived : L.sessionConfirmed}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const activeSlots = activeDay ? groupedByDay[activeDay]?.slots ?? [] : [];

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-background via-background to-primary/10 px-3 py-3 pb-28 sm:px-4 sm:py-6 sm:pb-6">
      <img src={bookingRoom} alt="" aria-hidden width={1024} height={768} className="pointer-events-none absolute right-0 top-0 hidden w-[30%] max-w-md select-none opacity-70 [mask-image:radial-gradient(ellipse_at_top_right,black_40%,transparent_72%)] lg:block" />
      <SeoHead
        lang={lang}
        path={`/book/${token ?? ""}`}
        title={`${L.requestBooking} — Solo .Bizz`}
        description={X.intro}
        noindex
      />
      <div className="relative mx-auto max-w-[1080px] space-y-4">
        <header className="flex items-start justify-between gap-3 sm:items-center sm:gap-4">
          <div className="flex min-w-0 items-center gap-3">
            {info.show_practice_profile !== false && info.avatar_url && (
              <img src={info.avatar_url} alt={info.business_name || info.display_name} className="h-10 w-10 sm:h-12 sm:w-12 shrink-0 rounded-full border border-border object-cover shadow-sm" />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {(info.show_practice_profile !== false && info.business_name) || info.display_name}
              </p>
              {info.show_practice_profile !== false && (info.business_address || info.practice_email) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                  {info.business_address && (
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{info.business_address}</span>
                  )}
                  {info.practice_email && (
                    <a href={`mailto:${info.practice_email}`} className="inline-flex items-center gap-1 hover:text-foreground"><Mail className="h-3 w-3" />{info.practice_email}</a>
                  )}
                </div>
              )}
            </div>
          </div>
          <Select value={lang} onValueChange={(v) => changeLang(v as Lang)}>
            <SelectTrigger aria-label={PUBLIC_NAV_COPY[lang].language} className="h-8 w-auto shrink-0 gap-2 text-xs">
              <Globe className="h-3.5 w-3.5" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="en">English</SelectItem>
              <SelectItem value="uk">Українська</SelectItem>
              <SelectItem value="fr">Français</SelectItem>
              <SelectItem value="pl">Polski</SelectItem>
              <SelectItem value="de">Deutsch</SelectItem>
              <SelectItem value="ru">Русский</SelectItem>
            </SelectContent>
          </Select>
        </header>
        {aboutProfile && (
          <nav className="flex justify-center gap-1 rounded-full border border-border bg-card p-1 w-fit mx-auto" aria-label={TP_COPY[lang].aboutNav}>
            {(["book", "about"] as const).map((v) => (
              <Button key={v} size="sm" variant={view === v ? "default" : "ghost"} className="rounded-full" onClick={() => setView(v)} aria-current={view === v ? "page" : undefined}>
                {v === "book" ? TP_COPY[lang].bookingNav : TP_COPY[lang].aboutNav}
              </Button>
            ))}
          </nav>
        )}
        {view === "about" && aboutProfile && <TherapistProfileView profile={aboutProfile} lang={lang} onBook={() => setView("book")} />}
        <div className={view === "about" ? "hidden" : "space-y-4"}>
        <h1 className="text-center text-xl font-bold tracking-tight text-foreground sm:text-2xl">{X.heading}</h1>

        {!selectedSlot ? (
          <div className="relative overflow-visible sm:overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
            {slotsLoading ? (
              <div className="grid gap-6 p-6 md:grid-cols-2">
                <Skeleton className="h-72 rounded-xl" />
                <div className="grid grid-cols-3 gap-2 content-start">{Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
              </div>
            ) : dayKeys.length === 0 ? (
              <div className="space-y-2 py-14 text-center">
                <CalendarDays className="mx-auto h-8 w-8 text-muted-foreground opacity-50" />
                <p className="text-sm text-muted-foreground">{L.noSlots14}</p>
                <p className="text-xs text-muted-foreground">{L.contactDirect}</p>
              </div>
            ) : (
              <>
                <div className="grid md:grid-cols-2">
                  {/* Date */}
                  <section className="p-4 sm:p-5 md:border-r md:border-border">
                    <div className="flex items-start gap-3">
                      <CalendarDays className="mt-0.5 h-5 w-5 text-primary" />
                      <div>
                        <h2 className="font-semibold text-foreground">{X.selectDate}</h2>
                        <p className="text-sm text-muted-foreground">{X.selectDateHint}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <p className="font-semibold capitalize text-foreground">
                        {new Date(Date.UTC(viewMonth.y, viewMonth.m, 15)).toLocaleDateString(intlLocale, { month: "long", year: "numeric", timeZone: "UTC" })}
                      </p>
                      <div className="flex gap-1">
                        <Button type="button" variant="ghost" size="icon" aria-label={PUBLIC_NAV_COPY[lang].previous} onClick={() => shiftMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
                        <Button type="button" variant="ghost" size="icon" aria-label={PUBLIC_NAV_COPY[lang].next} onClick={() => shiftMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
                      </div>
                    </div>
                    <div className="mt-1 grid grid-cols-7 gap-y-1 sm:gap-y-0.5 text-center">
                      {weekdayLabels.map((w) => <div key={w} className="pb-1 text-xs font-medium text-muted-foreground">{w}</div>)}
                      {monthCells.map((cell) => {
                        const has = !!groupedByDay[cell.key];
                        const isActive = cell.key === activeDay;
                        return (
                          <div key={cell.key} className="flex justify-center">
                            <button
                              type="button"
                              disabled={!has}
                              onClick={() => { setActiveDay(cell.key); setPendingSlot(null); }}
                              aria-pressed={isActive}
                              className={`relative flex h-11 w-11 sm:h-9 sm:w-9 flex-col items-center justify-center rounded-full text-sm transition-colors ${
                                isActive ? "bg-primary font-semibold text-primary-foreground shadow-md"
                                  : has ? "font-medium text-foreground hover:bg-primary/10"
                                  : cell.inMonth ? "text-muted-foreground/70" : "text-muted-foreground/40"
                              }`}
                            >
                              {cell.day}
                              {has && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${isActive ? "bg-primary-foreground" : "bg-primary"}`} />}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    {activeDay && (
                      <div className="mt-3 flex items-center gap-3 rounded-xl bg-primary/10 px-3 py-2">
                        <CalendarCheck className="h-5 w-5 text-primary" />
                        <div className="text-sm">
                          <p className="font-semibold text-foreground">
                            {activeDay === todayKey ? `${X.today}, ` : ""}
                            {new Date(`${activeDay}T12:00:00Z`).toLocaleDateString(intlLocale, { day: "numeric", month: "short", timeZone: "UTC" })}
                          </p>
                          <p className="text-muted-foreground">{X.available(activeSlots.length)}</p>
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Time */}
                  <section className="border-t border-border p-4 sm:p-5 md:border-t-0">
                    <div className="flex items-start gap-3">
                      <Clock className="mt-0.5 h-5 w-5 text-primary" />
                      <div>
                        <h2 className="font-semibold text-foreground">{X.selectTime}</h2>
                        {activeDay && (
                          <p className="text-sm text-muted-foreground">
                            {X.slotsFor}{" "}
                            <span className="font-medium text-foreground">
                              {new Date(`${activeDay}T12:00:00Z`).toLocaleDateString(intlLocale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>
                    {activeSlots.length > 0 ? (
                      <div className="mt-4 grid grid-cols-3 gap-2 min-[400px]:grid-cols-4 md:grid-cols-3 lg:grid-cols-4">
                        {activeSlots.map((s) => {
                          const sel = s === pendingSlot;
                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setPendingSlot(s)}
                              aria-pressed={sel}
                              className={`h-11 sm:h-10 rounded-lg border text-sm font-semibold tabular-nums transition-colors ${
                                sel ? "border-primary bg-primary/10 text-primary" : "border-border bg-background text-foreground hover:border-primary/50"
                              }`}
                            >
                              {bookingSlotTime(s, intlLocale)}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="py-10 text-center text-sm text-muted-foreground">{L.noTimesThisDay}</p>
                    )}
                  </section>
                </div>

                <footer className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 border-t border-border bg-card/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_hsl(var(--foreground)/0.08)] backdrop-blur sm:static sm:z-auto sm:gap-3 sm:bg-transparent sm:pb-3 sm:shadow-none sm:backdrop-blur-none sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:gap-y-2 sm:text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-2"><Globe className="h-4 w-4 text-primary" />{X.yourTz} <span className="text-foreground">{tzLabel}</span></span>
                    <span className="hidden h-4 w-px bg-border sm:block" />
                    <span className="inline-flex items-center gap-2"><Hourglass className="h-4 w-4 text-primary" />{X.duration} {L.minutes(info.session_duration_minutes)}</span>
                  </div>
                  <Button type="button" size="lg" className="w-full rounded-full px-8 sm:w-auto" disabled={!pendingSlot} onClick={() => pendingSlot && setSelectedSlot(pendingSlot)}>
                    {X.continue} <ChevronRight className="h-4 w-4" />
                  </Button>
                </footer>
              </>
            )}
          </div>
        ) : (
          <Card>
            <CardHeader className="space-y-3">
              <Button
                variant="ghost"
                size="sm"
                className="w-fit -ml-2 h-8 text-muted-foreground"
                onClick={() => setSelectedSlot(null)}
                type="button"
              >
                <ChevronLeft className="h-4 w-4" />
                {L.changeTime}
              </Button>
              <div className="rounded-lg bg-muted p-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
                  {L.yourSession}
                </div>
                <div className="font-semibold text-base">
                  <span data-testid="booking-summary-time">{bookingSlotSummary(selectedSlot, intlLocale, tzLabel)}</span>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {L.minutes(info.session_duration_minutes)}
                </div>
              </div>
              <CardTitle className="text-base">{L.yourDetails}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="first_name">{L.firstName}</Label>
                    <Input id="first_name" name="first_name" required maxLength={120} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="last_name">{L.lastName}</Label>
                    <Input id="last_name" name="last_name" maxLength={120} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">{L.email}</Label>
                  <Input id="email" name="email" type="email" required maxLength={254} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">{L.phone}</Label>
                  <Input id="phone" name="phone" type="tel" maxLength={40} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="comment">{L.comment}</Label>
                  <Textarea id="comment" name="comment" rows={3} maxLength={2000} />
                </div>
                <div className="flex items-start gap-2">
                  <Checkbox id="consent" name="consent" required />
                  <Label htmlFor="consent" className="text-sm font-normal leading-snug">
                    {L.consent}
                  </Label>
                </div>
                <Button type="submit" disabled={submitting} className="w-full gap-2" size="lg">
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {info.mode === "auto" ? L.confirmBooking : L.requestBooking}
                </Button>
                {info.mode === "manual" && (
                  <p className="text-xs text-muted-foreground text-center">{L.manualNote}</p>
                )}
              </form>
            </CardContent>
          </Card>
        )}
        </div>
      </div>
    </div>
  );
}
