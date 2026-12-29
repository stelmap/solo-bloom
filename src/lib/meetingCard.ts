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

export type PaymentLeadKind =
  | "no_charge"                  // nothing is due (uncharged cancellation or free meeting)
  | "scheduled_price"            // not closed yet: the price, not a debt
  | "scheduled_allocated"        // not closed yet: money already linked to this meeting
  | "scheduled_credit_full"      // not closed yet: available prepayment will cover the price
  | "scheduled_credit_partial"   // not closed yet: available prepayment will cover a part
  | "scheduled_prepaid_session"  // not closed yet: one prepaid meeting will be deducted
  | "due" | "partial" | "paid" | "paid_prepayment"
  | "cancel_fee_due" | "cancel_fee_partial" | "cancel_fee_paid";

/**
 * What the card says about money for this meeting. Display only: it mirrors the
 * existing completion rules (completionRoute, credit consumed on completion)
 * and never decides an allocation. A meeting that is not closed is never "due".
 */
export function sessionPaymentView(i: {
  status?: string | null; paymentStatus?: string | null; price: number; allocated: number;
  creditBalance: number; route: CompletionRoute;
}): { kind: PaymentLeadKind; price: number; paid: number; due: number; fromCredit: number; creditAfter: number } {
  const pay = meetingPaymentSummary({ status: i.status, paymentStatus: i.paymentStatus, price: i.price, allocated: i.allocated });
  const base = { price: pay.price, paid: pay.paid, due: pay.outstanding, fromCredit: 0, creditAfter: Math.max(Number(i.creditBalance || 0), 0) };
  if (pay.state === "none") return { ...base, kind: "no_charge" };
  if (i.status === "cancelled" || i.status === "no-show") {
    return { ...base, kind: pay.state === "paid" ? "cancel_fee_paid" : pay.state === "partial" ? "cancel_fee_partial" : "cancel_fee_due" };
  }
  if (isActiveMeeting(i.status)) {
    if (i.route === "prepaid_session") return { ...base, kind: "scheduled_prepaid_session" };
    if (i.route === "already_paid" || pay.state === "paid") return { ...base, paid: pay.price, due: 0, kind: "scheduled_allocated" };
    // Money linked to a meeting that is not closed is still part of the prepayment balance.
    const credit = Math.max(Number(i.creditBalance || 0), Number(i.allocated || 0), 0);
    const cover = Math.min(credit, pay.price);
    if (cover + EPS >= pay.price) return { ...base, paid: 0, due: 0, fromCredit: pay.price, creditAfter: Math.max(credit - pay.price, 0), kind: "scheduled_credit_full" };
    if (cover > EPS) return { ...base, paid: 0, due: pay.price - cover, fromCredit: cover, creditAfter: 0, kind: "scheduled_credit_partial" };
    return { ...base, paid: 0, due: 0, kind: "scheduled_price" };
  }
  if (pay.state === "paid") return { ...base, kind: String(i.paymentStatus) === "paid_from_prepayment" ? "paid_prepayment" : "paid" };
  return { ...base, kind: pay.state === "partial" ? "partial" : "due" };
}

/**
 * A receipt registered from a meeting goes to that meeting first (owner decision, CAL-UX-03):
 * what it covers there, what the meeting still owes, and what is left over. The leftover is
 * never spread over other meetings here; the shared save keeps it as the client's prepayment.
 */
export function sessionReceiptSplit(amount: number, outstanding: number): { toSession: number; remaining: number; excess: number } {
  const r = (n: number) => Math.round(n * 100) / 100;
  const a = Math.max(Number(amount || 0), 0);
  const o = Math.max(Number(outstanding || 0), 0);
  const toSession = r(Math.min(a, o));
  return { toSession, remaining: r(o - toSession), excess: r(a - toSession) };
}

/** Free-cancellation notice used until the practice can store its own value (needs a database field). */
export const DEFAULT_CANCELLATION_NOTICE_HOURS = 24;

/**
 * Notice hours that apply to one meeting: the meeting's own value, else the practice
 * setting, else the default. Neither value is stored yet (CAL-UX-04 package 2), so
 * today this always returns the default; invalid or negative values are ignored.
 */
export function effectiveNoticeHours(meetingHours?: unknown, practiceHours?: unknown): number {
  for (const v of [meetingHours, practiceHours]) {
    if (v === null || v === undefined || v === "") continue;
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0 && n <= 720) return n;
  }
  return DEFAULT_CANCELLATION_NOTICE_HOURS;
}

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
  tabSession: "Meeting",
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
type BaseCopy = typeof EN;

const C: Record<string, BaseCopy> = {
  en: EN,
  uk: {
    meeting: "Сесія",
    payment: "Оплата",
    completeMeeting: "Завершити сесію",
    completedTitle: "Сесію завершено",
    completedExpected: "Оплату не записано. До сплати: {amount}.",
    editReschedule: "Змінити або перенести",
    reopen: "Відкрити знову",
    reopened: "Сесію відкрито знову",
    reopenTitle: "Відкрити сесію знову?",
    reopenDesc: "Сесія повернеться до статусу «Заплановано», а записані для неї оплати буде видалено.",
    registerPayment: "Записати оплату",
    editPayment: "Редагувати оплату",
    paid: "Сплачено",
    outstanding: "До сплати",
    standardPrice: "Стандартна ціна",
    noAutoPayment: "Завершення сесії не записує оплату. Зареєструйте її окремо, коли отримаєте.",
    coveredByPrepayment: "Покривається передоплатою: {amount} буде списано після завершення.",
    alreadyPaid: "Цю сесію вже оплачено наперед.",
    remove: "Видалити сесію",
    tabSession: "Сесія",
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
    cancelPolicyValue: "не пізніше ніж за {hours} год до сесії",
    clientEmail: "Email клієнта",
    noEmail: "Не вказано",
    markAllPresent: "Позначити всіх присутніми",
    cancelWho: "Що сталося?",
    cancelByClient: "Клієнт скасував",
    cancelByTherapist: "Скасовую я",
    cancelNoShow: "Клієнт не прийшов",
    cancelEarly: "Скасовано вчасно (за {hours} год або раніше): без оплати.",
    cancelLate: "Пізнє скасування (менш ніж за {hours} год до сесії). Стягнути оплату з клієнта?",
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
    tabSession: "Встреча",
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
    tabSession: "Spotkanie",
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
    tabSession: "Rendez-vous",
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
    tabSession: "Termin",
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

/** Wording for the payment line, completion result, notes and group summary of the card. */
const EN_B = {
  dueThis: "Due for this meeting",
  priceThis: "Price of this meeting",
  notDueYet: "Payment becomes due once the meeting is completed.",
  creditWillCover: "{amount} will be deducted from the prepayment · {left} will remain",
  creditPartial: "{amount} will be deducted from the prepayment · {due} will remain to pay",
  noSecondDebit: "Already covered. Nothing more will be deducted.",
  paidFromPrepayment: "Paid from the prepayment",
  creditAvailable: "Available prepayment",
  cancelFee: "Cancellation fee",
  noCharge: "No payment due",
  noChargeCancelled: "Cancelled without charge. Nothing is due.",
  completedAwaiting: "Meeting completed. Payment of {amount} is expected.",
  completedCovered: "Meeting completed. Nothing more to pay.",
  details: "Payment details",
  debtIncludes: "includes this meeting ({amount})",
  debtExcludes: "does not include this meeting",
  addNote: "Add a note",
  groupExpected: "{n} of {total} participants to pay · {amount} expected",
  reviewAttendance: "Review attendance",
  badgeCreditCovers: "Prepayment will cover",
  badgeNotPaidYet: "Not paid yet",
  appliesToThis: "Applied to this meeting",
  remainsDue: "{amount} will remain to pay",
  excessToPrepayment: "{amount} above the amount due becomes a prepayment",
  allocateOther: "Split across other meetings",
  saveFailed: "The payment was not saved. Nothing was recorded; please try again.",
  completeAwaiting: "Complete — awaiting payment",
  completePaid: "Complete paid meeting",
  completeDeduct: "Complete and deduct {amount}",
  completePrepaidSession: "Complete and deduct 1 prepaid meeting",
  amount: "Amount",
  paymentDate: "Payment date",
};
const B: Record<string, typeof EN_B> = {
  en: EN_B,
  uk: {
    dueThis: "До оплати за цю сесію",
    priceThis: "Вартість цієї сесії",
    notDueYet: "Оплата очікуватиметься після завершення сесії.",
    creditWillCover: "{amount} буде списано з передоплати · залишиться {left}",
    creditPartial: "{amount} буде списано з передоплати · до оплати залишиться {due}",
    noSecondDebit: "Уже покрито. Повторного списання не буде.",
    paidFromPrepayment: "Сплачено з передоплати",
    creditAvailable: "Доступна передоплата",
    cancelFee: "Плата за скасування",
    noCharge: "Оплата не потрібна",
    noChargeCancelled: "Скасовано без оплати. Нічого не нараховано.",
    completedAwaiting: "Сесію завершено. Очікується оплата {amount}",
    completedCovered: "Сесію завершено. Доплата не потрібна.",
    details: "Деталі оплати",
    debtIncludes: "включає цю сесію ({amount})",
    debtExcludes: "не включає цю сесію",
    addNote: "Додати нотатку",
    groupExpected: "{n} з {total} учасників до оплати · очікується {amount}",
    reviewAttendance: "Перевірити відвідування",
    badgeCreditCovers: "Покриє передоплата",
    badgeNotPaidYet: "Ще не оплачено",
    appliesToThis: "Зараховується до цієї сесії",
    remainsDue: "До оплати залишиться {amount}",
    excessToPrepayment: "{amount} понад суму до оплати стане передоплатою",
    allocateOther: "Розподілити на інші сесії",
    saveFailed: "Оплату не збережено. Нічого не записано, спробуйте ще раз.",
    completeAwaiting: "Завершити — очікується оплата",
    completePaid: "Завершити оплачену сесію",
    completeDeduct: "Завершити і списати {amount}",
    completePrepaidSession: "Завершити і списати 1 передоплачену сесію",
    amount: "Сума",
    paymentDate: "Дата оплати",
  },
  ru: {
    dueThis: "К оплате за эту встречу",
    priceThis: "Стоимость этой встречи",
    notDueYet: "Оплата будет ожидаться после завершения встречи.",
    creditWillCover: "{amount} будет списано с предоплаты · останется {left}",
    creditPartial: "{amount} будет списано с предоплаты · к оплате останется {due}",
    noSecondDebit: "Уже покрыто. Повторного списания не будет.",
    paidFromPrepayment: "Оплачено из предоплаты",
    creditAvailable: "Доступная предоплата",
    cancelFee: "Плата за отмену",
    noCharge: "Оплата не требуется",
    noChargeCancelled: "Отменено без оплаты. Ничего не начислено.",
    completedAwaiting: "Встреча завершена. Ожидается оплата {amount}",
    completedCovered: "Встреча завершена. Доплата не требуется.",
    details: "Детали оплаты",
    debtIncludes: "включает эту встречу ({amount})",
    debtExcludes: "не включает эту встречу",
    addNote: "Добавить заметку",
    groupExpected: "{n} из {total} участников к оплате · ожидается {amount}",
    reviewAttendance: "Проверить посещение",
    badgeCreditCovers: "Покроет предоплата",
    badgeNotPaidYet: "Ещё не оплачено",
    appliesToThis: "Зачисляется на эту встречу",
    remainsDue: "К оплате останется {amount}",
    excessToPrepayment: "{amount} сверх суммы к оплате станет предоплатой",
    allocateOther: "Распределить на другие встречи",
    saveFailed: "Оплата не сохранена. Ничего не записано, попробуйте ещё раз.",
    completeAwaiting: "Завершить — ожидается оплата",
    completePaid: "Завершить оплаченную встречу",
    completeDeduct: "Завершить и списать {amount}",
    completePrepaidSession: "Завершить и списать 1 предоплаченную встречу",
    amount: "Сумма",
    paymentDate: "Дата оплаты",
  },
  pl: {
    dueThis: "Do zapłaty za to spotkanie",
    priceThis: "Cena tego spotkania",
    notDueYet: "Płatność będzie oczekiwana po zakończeniu spotkania.",
    creditWillCover: "{amount} zostanie pobrane z przedpłaty · pozostanie {left}",
    creditPartial: "{amount} zostanie pobrane z przedpłaty · do zapłaty pozostanie {due}",
    noSecondDebit: "Już pokryte. Nic więcej nie zostanie pobrane.",
    paidFromPrepayment: "Zapłacono z przedpłaty",
    creditAvailable: "Dostępna przedpłata",
    cancelFee: "Opłata za odwołanie",
    noCharge: "Płatność nie jest wymagana",
    noChargeCancelled: "Odwołano bez opłaty. Nic nie naliczono.",
    completedAwaiting: "Spotkanie zakończone. Oczekiwana płatność: {amount}",
    completedCovered: "Spotkanie zakończone. Dopłata nie jest potrzebna.",
    details: "Szczegóły płatności",
    debtIncludes: "obejmuje to spotkanie ({amount})",
    debtExcludes: "nie obejmuje tego spotkania",
    addNote: "Dodaj notatkę",
    groupExpected: "{n} z {total} uczestników do zapłaty · oczekiwane {amount}",
    reviewAttendance: "Sprawdź obecność",
    badgeCreditCovers: "Pokryje przedpłata",
    badgeNotPaidYet: "Jeszcze nie zapłacono",
    appliesToThis: "Zaliczane na to spotkanie",
    remainsDue: "Do zapłaty pozostanie {amount}",
    excessToPrepayment: "{amount} ponad kwotę do zapłaty stanie się przedpłatą",
    allocateOther: "Rozdziel na inne spotkania",
    saveFailed: "Płatność nie została zapisana. Nic nie zapisano, spróbuj ponownie.",
    completeAwaiting: "Zakończ — oczekiwana płatność",
    completePaid: "Zakończ opłacone spotkanie",
    completeDeduct: "Zakończ i pobierz {amount}",
    completePrepaidSession: "Zakończ i pobierz 1 opłacone z góry spotkanie",
    amount: "Kwota",
    paymentDate: "Data płatności",
  },
  fr: {
    dueThis: "À payer pour ce rendez-vous",
    priceThis: "Prix de ce rendez-vous",
    notDueYet: "Le paiement sera attendu une fois le rendez-vous terminé.",
    creditWillCover: "{amount} seront déduits du prépaiement · il restera {left}",
    creditPartial: "{amount} seront déduits du prépaiement · il restera {due} à payer",
    noSecondDebit: "Déjà couvert. Rien d'autre ne sera déduit.",
    paidFromPrepayment: "Payé par le prépaiement",
    creditAvailable: "Prépaiement disponible",
    cancelFee: "Frais d'annulation",
    noCharge: "Aucun paiement dû",
    noChargeCancelled: "Annulé sans frais. Rien n'est dû.",
    completedAwaiting: "Rendez-vous terminé. Paiement attendu : {amount}",
    completedCovered: "Rendez-vous terminé. Rien d'autre à payer.",
    details: "Détails du paiement",
    debtIncludes: "inclut ce rendez-vous ({amount})",
    debtExcludes: "n'inclut pas ce rendez-vous",
    addNote: "Ajouter une note",
    groupExpected: "{n} participants sur {total} à payer · {amount} attendus",
    reviewAttendance: "Vérifier la présence",
    badgeCreditCovers: "Couvert par le prépaiement",
    badgeNotPaidYet: "Pas encore payé",
    appliesToThis: "Affecté à ce rendez-vous",
    remainsDue: "Il restera {amount} à payer",
    excessToPrepayment: "{amount} au-delà du montant dû deviennent un prépaiement",
    allocateOther: "Répartir sur d'autres rendez-vous",
    saveFailed: "Le paiement n'a pas été enregistré. Rien n'a été écrit, veuillez réessayer.",
    completeAwaiting: "Terminer — paiement attendu",
    completePaid: "Terminer le rendez-vous payé",
    completeDeduct: "Terminer et déduire {amount}",
    completePrepaidSession: "Terminer et déduire 1 rendez-vous prépayé",
    amount: "Montant",
    paymentDate: "Date du paiement",
  },
  de: {
    dueThis: "Offen für diesen Termin",
    priceThis: "Preis dieses Termins",
    notDueYet: "Die Zahlung wird nach Abschluss des Termins erwartet.",
    creditWillCover: "{amount} werden von der Vorauszahlung abgezogen · es bleiben {left}",
    creditPartial: "{amount} werden von der Vorauszahlung abgezogen · offen bleiben {due}",
    noSecondDebit: "Bereits gedeckt. Es wird nichts weiter abgezogen.",
    paidFromPrepayment: "Aus Vorauszahlung bezahlt",
    creditAvailable: "Verfügbare Vorauszahlung",
    cancelFee: "Ausfallgebühr",
    noCharge: "Keine Zahlung fällig",
    noChargeCancelled: "Ohne Gebühr abgesagt. Es ist nichts fällig.",
    completedAwaiting: "Termin abgeschlossen. Erwartete Zahlung: {amount}",
    completedCovered: "Termin abgeschlossen. Nichts weiter zu zahlen.",
    details: "Zahlungsdetails",
    debtIncludes: "enthält diesen Termin ({amount})",
    debtExcludes: "enthält diesen Termin nicht",
    addNote: "Notiz hinzufügen",
    groupExpected: "{n} von {total} Teilnehmenden zahlungspflichtig · {amount} erwartet",
    reviewAttendance: "Anwesenheit prüfen",
    badgeCreditCovers: "Vorauszahlung deckt",
    badgeNotPaidYet: "Noch nicht bezahlt",
    appliesToThis: "Wird diesem Termin zugeordnet",
    remainsDue: "Offen bleiben {amount}",
    excessToPrepayment: "{amount} über dem offenen Betrag werden zur Vorauszahlung",
    allocateOther: "Auf andere Termine aufteilen",
    saveFailed: "Die Zahlung wurde nicht gespeichert. Es wurde nichts erfasst, bitte erneut versuchen.",
    completeAwaiting: "Abschließen — Zahlung offen",
    completePaid: "Bezahlten Termin abschließen",
    completeDeduct: "Abschließen und {amount} abziehen",
    completePrepaidSession: "Abschließen und 1 vorausbezahlten Termin abziehen",
    amount: "Betrag",
    paymentDate: "Zahlungsdatum",
  },
};
export type MeetingCardCopy = BaseCopy & typeof EN_B;
export const meetingCardCopy = (lang: string): MeetingCardCopy => ({ ...(C[lang] ?? EN), ...(B[lang] ?? EN_B) });

/**
 * Reminder bookkeeping. A meeting is marked as reminded, and its client as
 * asked to confirm, only when the email service accepted the reminder; a
 * skipped, suppressed, refused or failed send changes nothing on the meeting.
 */
export function reminderSavePatch(sent: boolean, askedToConfirm: boolean): { status: "reminder_sent"; confirmation_status?: "pending" } | null {
  if (sent !== true) return null;
  return askedToConfirm ? { status: "reminder_sent", confirmation_status: "pending" } : { status: "reminder_sent" };
}

// ── SESSION-EDIT-01: correcting the client or service of an existing meeting ──

export type ClientChangeBlock = "group" | "closed" | "payment" | "notes";

/**
 * Whether the client of one existing meeting may be changed in place. Money, private notes and
 * group participants never follow a meeting to another person: the owner first reopens the
 * meeting, removes the payment or the note, then corrects the client. Returns the first reason.
 */
export function clientChangeBlock(i: { isGroup: boolean; status?: string | null; hasPayment: boolean; hasNotes: boolean }): ClientChangeBlock | null {
  if (i.isGroup) return "group";
  if (!isActiveMeeting(i.status)) return "closed";
  if (i.hasPayment) return "payment";
  if (i.hasNotes) return "notes";
  return null;
}

/**
 * Price shown in the edit form after another service is picked: the service's default (existing
 * behaviour), except that a manually overridden price or a meeting with money already linked keeps
 * its price until the owner changes it by hand.
 */
export function priceAfterServiceChange(i: { currentPrice: number; servicePrice?: number | null; hasOverride: boolean; hasPayment: boolean }): { price: number; kept: boolean } {
  const next = i.servicePrice == null ? i.currentPrice : Number(i.servicePrice);
  if ((i.hasOverride || i.hasPayment) && next !== i.currentPrice) return { price: i.currentPrice, kept: true };
  return { price: next, kept: false };
}

/** A client change on a repeating meeting applies to that one meeting only; other meetings of the series may carry payments or notes. */
export const recurringScopeAllowed = (scope: "this" | "following" | "all", clientChanged: boolean) => scope === "this" || !clientChanged;

const EDIT_EN = {
  changeClient: "Change client",
  changeService: "Change service",
  openClient: "Open client card",
  openServices: "Open services",
  blockGroup: "Participants of a group meeting are changed in Attendance or in the group.",
  blockClosed: "This meeting is already closed. Reopen it first, then change the client.",
  blockPayment: "A payment or invoice is linked to this meeting. Remove or correct the payment first — it is never moved to another client.",
  blockNotes: "This meeting has private notes. Delete or move the notes first — they are never moved to another client.",
  priceKept: "The price was kept ({amount}) because it was set manually or a payment is linked. Change it here if needed.",
  seriesClientOnly: "A client change applies to this meeting only.",
};
export type MeetingEditCopy = typeof EDIT_EN;
const EDIT: Record<string, MeetingEditCopy> = {
  en: EDIT_EN,
  uk: {
    changeClient: "Змінити клієнта",
    changeService: "Змінити послугу",
    openClient: "Відкрити картку клієнта",
    openServices: "Відкрити послуги",
    blockGroup: "Учасників групової сесії змінюють у «Відвідуванні» або в групі.",
    blockClosed: "Цю сесію вже закрито. Спершу відкрийте її знову, потім змініть клієнта.",
    blockPayment: "До цієї сесії прив’язано оплату або рахунок. Спершу видаліть або виправте оплату — її ніколи не переносять на іншого клієнта.",
    blockNotes: "У цієї сесії є приватні нотатки. Спершу видаліть або перенесіть нотатки — їх ніколи не переносять на іншого клієнта.",
    priceKept: "Ціну залишено ({amount}), бо її задано вручну або прив’язано оплату. За потреби змініть її тут.",
    seriesClientOnly: "Зміна клієнта стосується лише цієї сесії.",
  },
  ru: {
    changeClient: "Изменить клиента",
    changeService: "Изменить услугу",
    openClient: "Открыть карточку клиента",
    openServices: "Открыть услуги",
    blockGroup: "Участников групповой встречи меняют в «Посещаемости» или в группе.",
    blockClosed: "Эта встреча уже закрыта. Сначала откройте её снова, затем измените клиента.",
    blockPayment: "К этой встрече привязана оплата или счёт. Сначала удалите или исправьте оплату — она никогда не переносится на другого клиента.",
    blockNotes: "У этой встречи есть личные заметки. Сначала удалите или перенесите заметки — они никогда не переносятся на другого клиента.",
    priceKept: "Цена сохранена ({amount}), так как она задана вручную или привязана оплата. При необходимости измените её здесь.",
    seriesClientOnly: "Смена клиента относится только к этой встрече.",
  },
  pl: {
    changeClient: "Zmień klienta",
    changeService: "Zmień usługę",
    openClient: "Otwórz kartę klienta",
    openServices: "Otwórz usługi",
    blockGroup: "Uczestników spotkania grupowego zmienia się w „Obecności” lub w grupie.",
    blockClosed: "To spotkanie jest już zamknięte. Najpierw otwórz je ponownie, potem zmień klienta.",
    blockPayment: "Z tym spotkaniem powiązana jest płatność lub faktura. Najpierw usuń lub popraw płatność — nigdy nie jest przenoszona na innego klienta.",
    blockNotes: "To spotkanie ma prywatne notatki. Najpierw usuń lub przenieś notatki — nigdy nie są przenoszone na innego klienta.",
    priceKept: "Cena została zachowana ({amount}), bo ustawiono ją ręcznie lub powiązano płatność. W razie potrzeby zmień ją tutaj.",
    seriesClientOnly: "Zmiana klienta dotyczy tylko tego spotkania.",
  },
  fr: {
    changeClient: "Changer de client",
    changeService: "Changer de service",
    openClient: "Ouvrir la fiche client",
    openServices: "Ouvrir les services",
    blockGroup: "Les participants d’une séance de groupe se modifient dans « Présences » ou dans le groupe.",
    blockClosed: "Cette séance est déjà clôturée. Rouvrez-la d’abord, puis changez de client.",
    blockPayment: "Un paiement ou une facture est lié à cette séance. Supprimez ou corrigez d’abord le paiement — il n’est jamais transféré à un autre client.",
    blockNotes: "Cette séance a des notes privées. Supprimez ou déplacez d’abord les notes — elles ne sont jamais transférées à un autre client.",
    priceKept: "Le prix a été conservé ({amount}) car il a été défini manuellement ou un paiement est lié. Modifiez-le ici si nécessaire.",
    seriesClientOnly: "Le changement de client ne concerne que cette séance.",
  },
  de: {
    changeClient: "Klient ändern",
    changeService: "Leistung ändern",
    openClient: "Klientenkarte öffnen",
    openServices: "Leistungen öffnen",
    blockGroup: "Teilnehmende eines Gruppentermins werden unter „Anwesenheit“ oder in der Gruppe geändert.",
    blockClosed: "Dieser Termin ist bereits abgeschlossen. Öffnen Sie ihn zuerst wieder, dann ändern Sie den Klienten.",
    blockPayment: "Mit diesem Termin ist eine Zahlung oder Rechnung verknüpft. Entfernen oder korrigieren Sie zuerst die Zahlung — sie wird nie auf einen anderen Klienten übertragen.",
    blockNotes: "Dieser Termin hat private Notizen. Löschen oder verschieben Sie zuerst die Notizen — sie werden nie auf einen anderen Klienten übertragen.",
    priceKept: "Der Preis wurde beibehalten ({amount}), weil er manuell festgelegt wurde oder eine Zahlung verknüpft ist. Ändern Sie ihn bei Bedarf hier.",
    seriesClientOnly: "Die Änderung des Klienten gilt nur für diesen Termin.",
  },
};
export const meetingEditCopy = (lang: string): MeetingEditCopy => EDIT[lang] ?? EDIT_EN;
export const clientChangeBlockText = (b: ClientChangeBlock, c: MeetingEditCopy) =>
  b === "group" ? c.blockGroup : b === "closed" ? c.blockClosed : b === "payment" ? c.blockPayment : c.blockNotes;
