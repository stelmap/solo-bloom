import type { AppLanguage } from "@/i18n/translations";

type InvoiceRef = { id: string; invoice_number: string; invoice_date?: string | null; income_id?: string | null; appointment_id?: string | null };

/** A payment's invoice is the one linked to that payment; the meeting link is only a fallback for invoices made before payment links existed. */
export function indexInvoices<T extends InvoiceRef>(invoices: T[]) {
  const byIncome = new Map<string, T>();
  const legacyByAppointment = new Map<string, T>();
  for (const inv of invoices) {
    if (inv.income_id) byIncome.set(inv.income_id, inv);
    else if (inv.appointment_id && !legacyByAppointment.has(inv.appointment_id)) legacyByAppointment.set(inv.appointment_id, inv);
  }
  return { byIncome, legacyByAppointment };
}

export function invoiceForPayment<T extends InvoiceRef>(index: ReturnType<typeof indexInvoices<T>>, income: { id: string; appointment_id?: string | null }): T | null {
  return index.byIncome.get(income.id) ?? (income.appointment_id ? index.legacyByAppointment.get(income.appointment_id) ?? null : null);
}

export const invoiceIssueCopy: Record<AppLanguage, { title: (n: number) => string; body: string; retry: string; done: (n: number) => string; issued: string; generate: string; generated: (num: string) => string }> = {
  uk: { title: n => `Не вдалося створити рахунок для оплат: ${n}`, body: "Оплати збережено. Спробуйте створити рахунки ще раз.", retry: "Створити ще раз", done: n => `Створено рахунків: ${n}`, issued: "виставлено", generate: "Створити рахунок", generated: num => `Створено рахунок ${num}` },
  en: { title: n => `Invoices could not be created for ${n} payment(s)`, body: "The payments are saved. Try creating the invoices again.", retry: "Try again", done: n => `Invoices created: ${n}`, issued: "issued", generate: "Generate invoice", generated: num => `Invoice created ${num}` },
  ru: { title: n => `Не удалось создать счёт для оплат: ${n}`, body: "Оплаты сохранены. Попробуйте создать счета ещё раз.", retry: "Создать ещё раз", done: n => `Создано счетов: ${n}`, issued: "выставлен", generate: "Создать счёт", generated: num => `Создан счёт ${num}` },
  pl: { title: n => `Nie udało się utworzyć faktur dla płatności: ${n}`, body: "Płatności są zapisane. Spróbuj ponownie utworzyć faktury.", retry: "Spróbuj ponownie", done: n => `Utworzono faktur: ${n}`, issued: "wystawiona", generate: "Wystaw fakturę", generated: num => `Wystawiono fakturę ${num}` },
  de: { title: n => `Für ${n} Zahlung(en) konnte keine Rechnung erstellt werden`, body: "Die Zahlungen sind gespeichert. Erstellen Sie die Rechnungen erneut.", retry: "Erneut versuchen", done: n => `Rechnungen erstellt: ${n}`, issued: "ausgestellt", generate: "Rechnung erstellen", generated: num => `Rechnung erstellt ${num}` },
  fr: { title: n => `Factures non créées pour ${n} paiement(s)`, body: "Les paiements sont enregistrés. Réessayez de créer les factures.", retry: "Réessayer", done: n => `Factures créées : ${n}`, issued: "émise le", generate: "Générer la facture", generated: num => `Facture créée ${num}` },
};

/** Only an actual received payment without any invoice coverage may get a manually generated invoice. */
export function canGeneratePaymentInvoice(income: { status?: string | null; amount?: number | string | null; source?: string | null; payment_source?: string | null } | null | undefined, hasInvoice: boolean): boolean {
  if (!income || hasInvoice) return false;
  return income.status === "confirmed" && Number(income.amount) > 0 && income.source !== "prepayment_withdrawal" && income.payment_source !== "prepaid_balance";
}
