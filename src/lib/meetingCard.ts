/**
 * Appointment card rules: closing a meeting is separate from recording money.
 * Pure helpers shared by the card and its tests; wording for six languages.
 */

export type CompletionRoute =
  | "prepaid_session"       // deduct one prepaid meeting (existing package rule)
  | "already_paid"          // a payment was already linked to this meeting
  | "paid_from_prepayment"  // the client's prepayment balance covers the price
  | "waiting_for_payment";  // close the meeting; the price becomes an expected payment

const ACTIVE = new Set(["scheduled", "confirmed", "reminder_sent"]);
const PAID = new Set(["paid_now", "paid_in_advance", "paid_from_prepayment"]);
const EPS = 0.001;

export const isActiveMeeting = (status?: string | null) => ACTIVE.has(String(status ?? ""));

/**
 * What "Complete meeting" does. It never records a new payment: money already
 * received (prepaid meetings, a linked payment, prepayment balance) is applied
 * by the existing rules, anything else stays outstanding.
 */
export function completionRoute(i: {
  isGroup: boolean;
  prepaidSessionsMode: boolean;
  prepaidSessionsLeft: number;
  price: number;
  alreadyAllocated: number;
  creditBalance: number;
}): CompletionRoute {
  if (i.isGroup) return "waiting_for_payment";
  if (i.prepaidSessionsMode && i.prepaidSessionsLeft > 0) return "prepaid_session";
  const price = Number(i.price || 0);
  if (price > 0 && Number(i.alreadyAllocated || 0) + EPS >= price) return "already_paid";
  const credit = Number(i.creditBalance || 0);
  if (credit > EPS && Math.min(credit, price) >= price - EPS) return "paid_from_prepayment";
  return "waiting_for_payment";
}

export type MeetingPaymentState = "none" | "unpaid" | "partial" | "paid";

/** Price, paid and outstanding for one meeting, from its saved payment status and linked payments. */
export function meetingPaymentSummary(i: {
  status?: string | null;
  paymentStatus?: string | null;
  price: number;
  allocated: number;
}): { price: number; paid: number; outstanding: number; state: MeetingPaymentState } {
  const price = Math.max(Number(i.price || 0), 0);
  const ps = String(i.paymentStatus ?? "");
  const closedWithoutCharge =
    (i.status === "cancelled" || i.status === "no-show") && (ps === "not_applicable" || ps === "");
  if (closedWithoutCharge || price <= EPS) return { price, paid: 0, outstanding: 0, state: "none" };
  if (PAID.has(ps)) return { price, paid: price, outstanding: 0, state: "paid" };
  const paid = Math.min(Math.max(Number(i.allocated || 0), 0), price);
  const outstanding = Math.max(price - paid, 0);
  const state: MeetingPaymentState = outstanding <= EPS ? "paid" : paid > EPS ? "partial" : "unpaid";
  return { price, paid, outstanding: outstanding <= EPS ? 0 : outstanding, state };
}

/** Free-cancellation notice used until the practice can store its own value (needs a database field). */
export const DEFAULT_CANCELLATION_NOTICE_HOURS = 24;

export type CancelKind = "client" | "therapist" | "no_show";
export type CancelReasonCode = "cancelled_by_therapist" | "cancelled_by_client_early" | "cancelled_by_client_late" | "no_show";

/**
 * Cancellation policy: the therapist's own cancellation and a client cancellation
 * at or before the notice threshold are never charged; a late cancellation or a
 * no-show asks whether to charge. Times are practice wall-clock milliseconds.
 */
export function cancellationRule(i: { kind: CancelKind; startMs: number; nowMs: number; noticeHours?: number }): {
  timing: "early" | "late"; charge: "never" | "ask"; status: "cancelled" | "no-show"; reason: CancelReasonCode;
} {
  const notice = (i.noticeHours ?? DEFAULT_CANCELLATION_NOTICE_HOURS) * 3600_000;
  const timing = i.startMs - i.nowMs >= notice ? "early" : "late";
  if (i.kind === "therapist") return { timing, charge: "never", status: "cancelled", reason: "cancelled_by_therapist" };
  if (i.kind === "no_show") return { timing: "late", charge: "ask", status: "no-show", reason: "no_show" };
  return timing === "early"
    ? { timing, charge: "never", status: "cancelled", reason: "cancelled_by_client_early" }
    : { timing, charge: "ask", status: "cancelled", reason: "cancelled_by_client_late" };
}

/** Localized text for a stored cancellation reason code; unknown text is shown as saved. */
export function cancelReasonLabel(reason: string | null | undefined, c: MeetingCardCopy): string {
  switch (reason) {
    case "cancelled_by_therapist": return c.reasonTherapist;
    case "cancelled_by_client_early": return c.reasonClientEarly;
    case "cancelled_by_client_late": return c.reasonClientLate;
    case "no_show": return c.reasonNoShow;
    default: return reason ?? "";
  }
}

const EN = {
  meeting: "Meeting",
  payment: "Payment",
  completeMeeting: "Complete meeting",
  completedTitle: "Meeting completed",
  completedExpected: "No payment was recorded. {amount} is now outstanding.",
  editReschedule: "Edit or reschedule",
  reopen: "Reopen",
  reopened: "Meeting reopened",
  reopenTitle: "Reopen meeting?",
  reopenDesc: "The meeting returns to Scheduled and payments recorded for it are removed.",
  registerPayment: "Register payment",
  editPayment: "Edit payment",
  paid: "Paid",
  outstanding: "Outstanding",
  standardPrice: "Standard price",
  noAutoPayment: "Completing the meeting does not record a payment. Register it separately when you receive it.",
  coveredByPrepayment: "Covered by the prepayment balance: {amount} will be deducted on completion.",
  alreadyPaid: "This meeting is already paid in advance.",
  remove: "Delete meeting",
  tabSession: "Meeting & payment",
  tabAppointment: "Appointment",
  tabAttendance: "Attendance",
  clientDebt: "Client's total debt",
  methodUsed: "Payment method",
  privateNotes: "Private notes, visible only to you",
  source: "Source",
  sourceBooking: "Online booking",
  sourceRecurring: "Recurring series",
  sourceGroup: "Group schedule",
  sourceManual: "Added manually",
  recurrence: "Repeats",
  cancelPolicy: "Free cancellation",
  cancelPolicyValue: "up to {hours} h before the meeting",
  clientEmail: "Client email",
  noEmail: "Not provided",
  markAllPresent: "Mark all present",
  cancelWho: "What happened?",
  cancelByClient: "Client cancelled",
  cancelByTherapist: "I am cancelling",
  cancelNoShow: "Client did not come",
  cancelEarly: "Cancelled in time ({hours} h or more before the meeting): no charge.",
  cancelLate: "Late cancellation (less than {hours} h before the meeting). Charge the client?",
  cancelTherapistNote: "Cancelled by you: the client is not charged.",
  noShowAsk: "The client did not come. Charge the client?",
  confirmCancel: "Cancel without charge",
  reasonTherapist: "Cancelled by therapist",
  reasonClientEarly: "Cancelled by client in time",
  reasonClientLate: "Late cancellation by client",
  reasonNoShow: "No-show",
};
export type MeetingCardCopy = typeof EN;

const C: Record<string, MeetingCardCopy> = {
  en: EN,
  uk: {
    meeting: "Зустріч",
    payment: "Оплата",
    completeMeeting: "Завершити зустріч",
    completedTitle: "Зустріч завершено",
    completedExpected: "Оплату не записано. До сплати: {amount}.",
    editReschedule: "Змінити або перенести",
    reopen: "Відкрити знову",
    reopened: "Зустріч відкрито знову",
    reopenTitle: "Відкрити зустріч знову?",
    reopenDesc: "Зустріч повернеться до статусу «Заплановано», а записані для неї оплати буде видалено.",
    registerPayment: "Зареєструвати оплату",
    editPayment: "Змінити оплату",
    paid: "Сплачено",
    outstanding: "До сплати",
    standardPrice: "Стандартна ціна",
    noAutoPayment: "Завершення зустрічі не записує оплату. Зареєструйте її окремо, коли отримаєте.",
    coveredByPrepayment: "Покривається передоплатою: {amount} буде списано після завершення.",
    alreadyPaid: "Цю зустріч уже оплачено наперед.",
    remove: "Видалити зустріч",
    tabSession: "Зустріч і оплата",
    tabAppointment: "Запис",
    tabAttendance: "Відвідування",
    clientDebt: "Загальний борг клієнта",
    methodUsed: "Спосіб оплати",
    privateNotes: "Приватні нотатки, бачите лише ви",
    source: "Джерело",
    sourceBooking: "Онлайн-запис",
    sourceRecurring: "Повторювана серія",
    sourceGroup: "Розклад групи",
    sourceManual: "Додано вручну",
    recurrence: "Повторення",
    cancelPolicy: "Безкоштовне скасування",
    cancelPolicyValue: "не пізніше ніж за {hours} год до зустрічі",
    clientEmail: "Email клієнта",
    noEmail: "Не вказано",
    markAllPresent: "Позначити всіх присутніми",
    cancelWho: "Що сталося?",
    cancelByClient: "Клієнт скасував",
    cancelByTherapist: "Скасовую я",
    cancelNoShow: "Клієнт не прийшов",
    cancelEarly: "Скасовано вчасно (за {hours} год або раніше): без оплати.",
    cancelLate: "Пізнє скасування (менш ніж за {hours} год до зустрічі). Стягнути оплату з клієнта?",
    cancelTherapistNote: "Скасовано вами: клієнт не платить.",
    noShowAsk: "Клієнт не прийшов. Стягнути оплату з клієнта?",
    confirmCancel: "Скасувати без оплати",
    reasonTherapist: "Скасовано терапевтом",
    reasonClientEarly: "Скасовано клієнтом вчасно",
    reasonClientLate: "Пізнє скасування клієнтом",
    reasonNoShow: "Клієнт не прийшов",
  },
  ru: {
    meeting: "Встреча",
    payment: "Оплата",
    completeMeeting: "Завершить встречу",
    completedTitle: "Встреча завершена",
    completedExpected: "Оплата не записана. К оплате: {amount}.",
    editReschedule: "Изменить или перенести",
    reopen: "Открыть снова",
    reopened: "Встреча открыта снова",
    reopenTitle: "Открыть встречу снова?",
    reopenDesc: "Встреча вернётся в статус «Запланировано», а записанные для неё оплаты будут удалены.",
    registerPayment: "Зарегистрировать оплату",
    editPayment: "Изменить оплату",
    paid: "Оплачено",
    outstanding: "К оплате",
    standardPrice: "Стандартная цена",
    noAutoPayment: "Завершение встречи не записывает оплату. Зарегистрируйте её отдельно, когда получите.",
    coveredByPrepayment: "Покрывается предоплатой: {amount} будет списано при завершении.",
    alreadyPaid: "Эта встреча уже оплачена заранее.",
    remove: "Удалить встречу",
    tabSession: "Встреча и оплата",
    tabAppointment: "Запись",
    tabAttendance: "Посещение",
    clientDebt: "Общий долг клиента",
    methodUsed: "Способ оплаты",
    privateNotes: "Личные заметки, видите только вы",
    source: "Источник",
    sourceBooking: "Онлайн-запись",
    sourceRecurring: "Повторяющаяся серия",
    sourceGroup: "Расписание группы",
    sourceManual: "Добавлено вручную",
    recurrence: "Повторение",
    cancelPolicy: "Бесплатная отмена",
    cancelPolicyValue: "не позднее чем за {hours} ч до встречи",
    clientEmail: "Email клиента",
    noEmail: "Не указан",
    markAllPresent: "Отметить всех присутствующими",
    cancelWho: "Что произошло?",
    cancelByClient: "Клиент отменил",
    cancelByTherapist: "Отменяю я",
    cancelNoShow: "Клиент не пришёл",
    cancelEarly: "Отменено вовремя (за {hours} ч или раньше): без оплаты.",
    cancelLate: "Поздняя отмена (менее чем за {hours} ч до встречи). Взять оплату с клиента?",
    cancelTherapistNote: "Отменено вами: клиент не платит.",
    noShowAsk: "Клиент не пришёл. Взять оплату с клиента?",
    confirmCancel: "Отменить без оплаты",
    reasonTherapist: "Отменено терапевтом",
    reasonClientEarly: "Отменено клиентом вовремя",
    reasonClientLate: "Поздняя отмена клиентом",
    reasonNoShow: "Клиент не пришёл",
  },
  pl: {
    meeting: "Spotkanie",
    payment: "Płatność",
    completeMeeting: "Zakończ spotkanie",
    completedTitle: "Spotkanie zakończone",
    completedExpected: "Nie zapisano płatności. Do zapłaty: {amount}.",
    editReschedule: "Edytuj lub przełóż",
    reopen: "Otwórz ponownie",
    reopened: "Spotkanie otwarto ponownie",
    reopenTitle: "Otworzyć spotkanie ponownie?",
    reopenDesc: "Spotkanie wróci do statusu „Zaplanowane”, a zapisane dla niego płatności zostaną usunięte.",
    registerPayment: "Zarejestruj płatność",
    editPayment: "Edytuj płatność",
    paid: "Zapłacono",
    outstanding: "Do zapłaty",
    standardPrice: "Cena standardowa",
    noAutoPayment: "Zakończenie spotkania nie zapisuje płatności. Zarejestruj ją osobno po otrzymaniu.",
    coveredByPrepayment: "Pokryte z przedpłaty: {amount} zostanie pobrane po zakończeniu.",
    alreadyPaid: "To spotkanie jest już opłacone z góry.",
    remove: "Usuń spotkanie",
    tabSession: "Spotkanie i płatność",
    tabAppointment: "Wizyta",
    tabAttendance: "Obecność",
    clientDebt: "Łączne zadłużenie klienta",
    methodUsed: "Metoda płatności",
    privateNotes: "Prywatne notatki, widoczne tylko dla Ciebie",
    source: "Źródło",
    sourceBooking: "Rezerwacja online",
    sourceRecurring: "Seria cykliczna",
    sourceGroup: "Harmonogram grupy",
    sourceManual: "Dodano ręcznie",
    recurrence: "Powtarzanie",
    cancelPolicy: "Bezpłatne odwołanie",
    cancelPolicyValue: "najpóźniej {hours} godz. przed spotkaniem",
    clientEmail: "E-mail klienta",
    noEmail: "Nie podano",
    markAllPresent: "Oznacz wszystkich jako obecnych",
    cancelWho: "Co się stało?",
    cancelByClient: "Klient odwołał",
    cancelByTherapist: "Odwołuję ja",
    cancelNoShow: "Klient nie przyszedł",
    cancelEarly: "Odwołano w terminie ({hours} godz. lub więcej przed spotkaniem): bez opłaty.",
    cancelLate: "Późne odwołanie (mniej niż {hours} godz. przed spotkaniem). Obciążyć klienta?",
    cancelTherapistNote: "Odwołane przez Ciebie: klient nie płaci.",
    noShowAsk: "Klient nie przyszedł. Obciążyć klienta?",
    confirmCancel: "Odwołaj bez opłaty",
    reasonTherapist: "Odwołane przez terapeutę",
    reasonClientEarly: "Odwołane przez klienta w terminie",
    reasonClientLate: "Późne odwołanie przez klienta",
    reasonNoShow: "Nieobecność",
  },
  fr: {
    meeting: "Rendez-vous",
    payment: "Paiement",
    completeMeeting: "Terminer le rendez-vous",
    completedTitle: "Rendez-vous terminé",
    completedExpected: "Aucun paiement enregistré. Reste à payer : {amount}.",
    editReschedule: "Modifier ou reporter",
    reopen: "Rouvrir",
    reopened: "Rendez-vous rouvert",
    reopenTitle: "Rouvrir le rendez-vous ?",
    reopenDesc: "Le rendez-vous repasse à « Planifié » et les paiements enregistrés pour lui sont supprimés.",
    registerPayment: "Enregistrer un paiement",
    editPayment: "Modifier le paiement",
    paid: "Payé",
    outstanding: "Reste à payer",
    standardPrice: "Prix standard",
    noAutoPayment: "Terminer le rendez-vous n'enregistre aucun paiement. Enregistrez-le séparément à réception.",
    coveredByPrepayment: "Couvert par le prépaiement : {amount} sera déduit à la clôture.",
    alreadyPaid: "Ce rendez-vous est déjà payé d'avance.",
    remove: "Supprimer le rendez-vous",
    tabSession: "Rendez-vous et paiement",
    tabAppointment: "Détails",
    tabAttendance: "Présence",
    clientDebt: "Dette totale du client",
    methodUsed: "Mode de paiement",
    privateNotes: "Notes privées, visibles par vous seul",
    source: "Origine",
    sourceBooking: "Réservation en ligne",
    sourceRecurring: "Série récurrente",
    sourceGroup: "Planning du groupe",
    sourceManual: "Ajouté manuellement",
    recurrence: "Répétition",
    cancelPolicy: "Annulation gratuite",
    cancelPolicyValue: "jusqu'à {hours} h avant le rendez-vous",
    clientEmail: "E-mail du client",
    noEmail: "Non renseigné",
    markAllPresent: "Marquer tous présents",
    cancelWho: "Que s'est-il passé ?",
    cancelByClient: "Le client a annulé",
    cancelByTherapist: "J'annule",
    cancelNoShow: "Le client n'est pas venu",
    cancelEarly: "Annulé à temps ({hours} h ou plus avant le rendez-vous) : sans frais.",
    cancelLate: "Annulation tardive (moins de {hours} h avant le rendez-vous). Facturer le client ?",
    cancelTherapistNote: "Annulé par vous : le client n'est pas facturé.",
    noShowAsk: "Le client n'est pas venu. Facturer le client ?",
    confirmCancel: "Annuler sans frais",
    reasonTherapist: "Annulé par le thérapeute",
    reasonClientEarly: "Annulé à temps par le client",
    reasonClientLate: "Annulation tardive du client",
    reasonNoShow: "Absence",
  },
  de: {
    meeting: "Termin",
    payment: "Zahlung",
    completeMeeting: "Termin abschließen",
    completedTitle: "Termin abgeschlossen",
    completedExpected: "Es wurde keine Zahlung erfasst. Offen: {amount}.",
    editReschedule: "Bearbeiten oder verschieben",
    reopen: "Wieder öffnen",
    reopened: "Termin wieder geöffnet",
    reopenTitle: "Termin wieder öffnen?",
    reopenDesc: "Der Termin wird wieder auf „Geplant“ gesetzt und dafür erfasste Zahlungen werden entfernt.",
    registerPayment: "Zahlung erfassen",
    editPayment: "Zahlung bearbeiten",
    paid: "Bezahlt",
    outstanding: "Offen",
    standardPrice: "Standardpreis",
    noAutoPayment: "Das Abschließen des Termins erfasst keine Zahlung. Erfassen Sie sie separat, sobald sie eingeht.",
    coveredByPrepayment: "Durch Vorauszahlung gedeckt: {amount} wird beim Abschluss abgezogen.",
    alreadyPaid: "Dieser Termin ist bereits im Voraus bezahlt.",
    remove: "Termin löschen",
    tabSession: "Termin & Zahlung",
    tabAppointment: "Details",
    tabAttendance: "Anwesenheit",
    clientDebt: "Gesamtschuld des Klienten",
    methodUsed: "Zahlungsart",
    privateNotes: "Private Notizen, nur für Sie sichtbar",
    source: "Quelle",
    sourceBooking: "Online-Buchung",
    sourceRecurring: "Terminserie",
    sourceGroup: "Gruppenplan",
    sourceManual: "Manuell hinzugefügt",
    recurrence: "Wiederholung",
    cancelPolicy: "Kostenlose Absage",
    cancelPolicyValue: "bis {hours} Std. vor dem Termin",
    clientEmail: "E-Mail des Klienten",
    noEmail: "Nicht angegeben",
    markAllPresent: "Alle als anwesend markieren",
    cancelWho: "Was ist passiert?",
    cancelByClient: "Klient hat abgesagt",
    cancelByTherapist: "Ich sage ab",
    cancelNoShow: "Klient ist nicht erschienen",
    cancelEarly: "Rechtzeitig abgesagt ({hours} Std. oder mehr vor dem Termin): keine Gebühr.",
    cancelLate: "Späte Absage (weniger als {hours} Std. vor dem Termin). Dem Klienten berechnen?",
    cancelTherapistNote: "Von Ihnen abgesagt: Dem Klienten wird nichts berechnet.",
    noShowAsk: "Der Klient ist nicht erschienen. Dem Klienten berechnen?",
    confirmCancel: "Ohne Gebühr absagen",
    reasonTherapist: "Vom Therapeuten abgesagt",
    reasonClientEarly: "Vom Klienten rechtzeitig abgesagt",
    reasonClientLate: "Späte Absage des Klienten",
    reasonNoShow: "Nicht erschienen",
  },
};

export const MEETING_CARD_LANGS = Object.keys(C);
export const meetingCardCopy = (lang: string): MeetingCardCopy => C[lang] ?? EN;
