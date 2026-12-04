import type { AppLanguage } from "@/i18n/translations";

export const invoiceRegisterCopy: Record<AppLanguage, { registers: string; title: string; search: string; empty: string; meeting: string; noMeeting: string; view: string; print: string; basis: string; basisIssue: string; basisPayment: string; payment: string; noPayment: string; coveredPart: string }> = {
  uk: { registers: "Рахунки", title: "Рахунки", search: "Номер або клієнт", empty: "Рахунків поки немає", meeting: "Зустріч", noMeeting: "Без зустрічі", view: "Переглянути", print: "Друк", basis: "Дата фільтра", basisIssue: "Дата рахунку", basisPayment: "Дата оплати", payment: "Оплата", noPayment: "Без оплати", coveredPart: "покрито" },
  en: { registers: "Invoices", title: "Invoices", search: "Number or client", empty: "No invoices yet", meeting: "Meeting", noMeeting: "No meeting", view: "View", print: "Print", basis: "Filter by", basisIssue: "Issue date", basisPayment: "Payment date", payment: "Payment", noPayment: "No payment", coveredPart: "covered" },
  ru: { registers: "Счета", title: "Счета", search: "Номер или клиент", empty: "Счетов пока нет", meeting: "Встреча", noMeeting: "Без встречи", view: "Просмотреть", print: "Печать", basis: "Фильтр по дате", basisIssue: "Дата счёта", basisPayment: "Дата оплаты", payment: "Оплата", noPayment: "Без оплаты", coveredPart: "покрыто" },
  pl: { registers: "Faktury", title: "Faktury", search: "Numer lub klient", empty: "Brak faktur", meeting: "Spotkanie", noMeeting: "Bez spotkania", view: "Podgląd", print: "Drukuj", basis: "Filtruj wg", basisIssue: "Data wystawienia", basisPayment: "Data płatności", payment: "Płatność", noPayment: "Brak płatności", coveredPart: "pokryto" },
  de: { registers: "Rechnungen", title: "Rechnungen", search: "Nummer oder Kunde", empty: "Noch keine Rechnungen", meeting: "Termin", noMeeting: "Kein Termin", view: "Anzeigen", print: "Drucken", basis: "Filtern nach", basisIssue: "Rechnungsdatum", basisPayment: "Zahlungsdatum", payment: "Zahlung", noPayment: "Keine Zahlung", coveredPart: "gedeckt" },
  fr: { registers: "Factures", title: "Factures", search: "Numéro ou client", empty: "Aucune facture", meeting: "Rendez-vous", noMeeting: "Sans rendez-vous", view: "Afficher", print: "Imprimer", basis: "Filtrer par", basisIssue: "Date d’émission", basisPayment: "Date de paiement", payment: "Paiement", noPayment: "Aucun paiement", coveredPart: "couvert" },
};

export type InvoiceDateBasis = "issue" | "payment";

/** Issue basis filters by invoice_date; payment basis by the paid date, so invoices issued later still reconcile with their payment period. */
export function filterInvoiceRegister<T extends { invoice_number: string; client_name: string; invoice_date: string; payment_date?: string | null }>(rows: T[], search: string, from: string, to: string, basis: InvoiceDateBasis = "issue"): T[] {
  const query = search.trim().toLocaleLowerCase();
  return rows.filter(row => {
    const date = basis === "payment" ? row.payment_date || "" : row.invoice_date;
    return (!query || `${row.invoice_number} ${row.client_name}`.toLocaleLowerCase().includes(query)) && (!from || (!!date && date >= from)) && (!to || (!!date && date <= to));
  });
}

export type InvoicePaymentLine = { date: string; amount: number; currency: string; covered: number | null };

/** Payments an invoice documents: its primary 1:1 payment, plus historical partial coverage rows (covered = part of that payment). */
export function invoicePaymentLines(invoice: any): InvoicePaymentLine[] {
  const lines: InvoicePaymentLine[] = [];
  if (invoice.income?.date) lines.push({ date: invoice.income.date, amount: Number(invoice.income.amount), currency: invoice.income.currency || invoice.currency, covered: null });
  for (const c of invoice.invoice_payment_coverage ?? []) {
    if (!c.income) continue;
    const covered = Number(c.amount), amount = Number(c.income.amount);
    lines.push({ date: c.income.date, amount, currency: c.income.currency || invoice.currency, covered: covered === amount ? null : covered });
  }
  return lines;
}
