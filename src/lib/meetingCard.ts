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
  },
};

export const MEETING_CARD_LANGS = Object.keys(C);
export const meetingCardCopy = (lang: string): MeetingCardCopy => C[lang] ?? EN;
