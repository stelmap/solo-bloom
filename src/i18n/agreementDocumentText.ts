/** Labels printed inside an agreement document (preview, signed copy, PDF), in the document's own language. */
export interface AgreementDocumentText {
  acknowledgements: string; signature: string; signedAt: string; client: string; therapist: string;
  language: string; documentId: string; version: string; evidenceHash: string;
  sessionFormats: string; service: string; duration: string; price: string; min: string;
  cycleLine: (n: string) => string; cycleIndefiniteLine: string; frequencyLine: (v: string) => string;
}

const TEXT: Record<"uk" | "pl", AgreementDocumentText> = {
  uk: {
    acknowledgements: "Підтвердження клієнта", signature: "Підписано", signedAt: "Дата підписання", client: "Клієнт",
    therapist: "Спеціаліст", language: "Мова документа", documentId: "ID документа", version: "Версія",
    evidenceHash: "Хеш підтвердження", sessionFormats: "Формати зустрічей", service: "Послуга",
    duration: "Тривалість (хв)", price: "Вартість", min: "хв",
    cycleLine: (n) => `Домовлена кількість зустрічей: ${n}.`, cycleIndefiniteLine: "Тривалість роботи: безтерміново.",
    frequencyLine: (v) => `Регулярність: ${v}.`,
  },
  pl: {
    acknowledgements: "Potwierdzenia klienta", signature: "Podpisano przez", signedAt: "Data podpisania", client: "Klient",
    therapist: "Specjalista", language: "Język dokumentu", documentId: "ID dokumentu", version: "Wersja",
    evidenceHash: "Skrót potwierdzenia", sessionFormats: "Formy spotkań", service: "Usługa",
    duration: "Czas trwania (min)", price: "Cena", min: "min",
    cycleLine: (n) => `Ustalona liczba spotkań: ${n}.`, cycleIndefiniteLine: "Czas trwania współpracy: bezterminowo.",
    frequencyLine: (v) => `Częstotliwość: ${v}.`,
  },
};

/** Document-language labels, or null when the document has no saved language (legacy: the caller's own labels apply). */
export function agreementDocumentText(documentLanguage?: string | null): AgreementDocumentText | null {
  return documentLanguage === "uk" || documentLanguage === "pl" ? TEXT[documentLanguage] : null;
}
