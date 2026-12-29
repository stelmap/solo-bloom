/** Appointment card: payments recorded for a meeting that is not closed, with remove / detach. */
export interface SessionReceiptText {
  listTitle: string; allocatedHere: string; invoice: string;
  remove: string; detach: string;
  /** {amount}, {date} */
  removeConfirm: string;
  /** {amount} of this meeting, {total} of the payment, {date} */
  detachConfirm: string;
  /** {n} */
  invoiceStays: string;
  removed: string; detached: string; failed: string;
}

export const SESSION_RECEIPT_TEXT: Record<"en" | "uk" | "ru" | "pl" | "fr" | "de", SessionReceiptText> = {
  en: {
    listTitle: "Recorded payments", allocatedHere: "for this meeting: {amount}", invoice: "Invoice {n}",
    remove: "Delete payment", detach: "Detach payment",
    removeConfirm: "Delete the payment of {amount} dated {date}? It will no longer count as income. You can then record the correct payment.",
    detachConfirm: "Detach {amount} from this meeting? The payment of {total} dated {date} itself stays, with its other meetings; the detached amount returns to the client's prepayment.",
    invoiceStays: "Invoice {n} stays in the invoice register unchanged.",
    removed: "Payment deleted", detached: "Payment detached from this meeting", failed: "Could not remove the payment. Nothing was changed.",
  },
  uk: {
    listTitle: "Записані оплати", allocatedHere: "на цю сесію: {amount}", invoice: "Рахунок {n}",
    remove: "Видалити оплату", detach: "Відв'язати оплату",
    removeConfirm: "Видалити оплату {amount} від {date}? Вона більше не враховуватиметься в доходах. Після цього можна записати правильну оплату.",
    detachConfirm: "Відв'язати {amount} від цієї сесії? Сама оплата {total} від {date} залишається разом з іншими сесіями; відв'язана сума повертається в передплату клієнта.",
    invoiceStays: "Рахунок {n} залишається в реєстрі рахунків без змін.",
    removed: "Оплату видалено", detached: "Оплату відв'язано від цієї сесії", failed: "Не вдалося прибрати оплату. Нічого не змінено.",
  },
  ru: {
    listTitle: "Записанные оплаты", allocatedHere: "на эту сессию: {amount}", invoice: "Счёт {n}",
    remove: "Удалить оплату", detach: "Отвязать оплату",
    removeConfirm: "Удалить оплату {amount} от {date}? Она больше не будет учитываться в доходах. После этого можно записать правильную оплату.",
    detachConfirm: "Отвязать {amount} от этой сессии? Сама оплата {total} от {date} остаётся вместе с другими сессиями; отвязанная сумма возвращается в предоплату клиента.",
    invoiceStays: "Счёт {n} остаётся в реестре счетов без изменений.",
    removed: "Оплата удалена", detached: "Оплата отвязана от этой сессии", failed: "Не удалось убрать оплату. Ничего не изменено.",
  },
  pl: {
    listTitle: "Zapisane płatności", allocatedHere: "na tę sesję: {amount}", invoice: "Faktura {n}",
    remove: "Usuń płatność", detach: "Odłącz płatność",
    removeConfirm: "Usunąć płatność {amount} z dnia {date}? Nie będzie już liczona w przychodach. Potem można zapisać poprawną płatność.",
    detachConfirm: "Odłączyć {amount} od tej sesji? Sama płatność {total} z dnia {date} pozostaje wraz z innymi sesjami; odłączona kwota wraca do przedpłaty klienta.",
    invoiceStays: "Faktura {n} pozostaje w rejestrze faktur bez zmian.",
    removed: "Płatność usunięta", detached: "Płatność odłączona od tej sesji", failed: "Nie udało się usunąć płatności. Nic nie zmieniono.",
  },
  fr: {
    listTitle: "Paiements enregistrés", allocatedHere: "pour cette séance : {amount}", invoice: "Facture {n}",
    remove: "Supprimer le paiement", detach: "Détacher le paiement",
    removeConfirm: "Supprimer le paiement de {amount} du {date} ? Il ne comptera plus dans les revenus. Vous pourrez ensuite enregistrer le bon paiement.",
    detachConfirm: "Détacher {amount} de cette séance ? Le paiement de {total} du {date} reste, avec ses autres séances ; le montant détaché revient à l’acompte du client.",
    invoiceStays: "La facture {n} reste inchangée dans le registre des factures.",
    removed: "Paiement supprimé", detached: "Paiement détaché de cette séance", failed: "Impossible de retirer le paiement. Rien n’a été modifié.",
  },
  de: {
    listTitle: "Erfasste Zahlungen", allocatedHere: "für diese Sitzung: {amount}", invoice: "Rechnung {n}",
    remove: "Zahlung löschen", detach: "Zahlung trennen",
    removeConfirm: "Zahlung über {amount} vom {date} löschen? Sie zählt dann nicht mehr zu den Einnahmen. Danach können Sie die richtige Zahlung erfassen.",
    detachConfirm: "{amount} von dieser Sitzung trennen? Die Zahlung über {total} vom {date} selbst bleibt mit ihren anderen Sitzungen bestehen; der getrennte Betrag geht zurück in die Vorauszahlung des Klienten.",
    invoiceStays: "Rechnung {n} bleibt unverändert im Rechnungsregister.",
    removed: "Zahlung gelöscht", detached: "Zahlung von dieser Sitzung getrennt", failed: "Die Zahlung konnte nicht entfernt werden. Es wurde nichts geändert.",
  },
};

export function sessionReceiptText(lang: string): SessionReceiptText {
  return SESSION_RECEIPT_TEXT[lang as keyof typeof SESSION_RECEIPT_TEXT] ?? SESSION_RECEIPT_TEXT.en;
}
