/** Labels of the "repeat" control shared by the Create and Edit meeting forms. */
export interface RepeatText { doesNotRepeat: string; repeatHint: string; repeatUntil: string; repeatLabel: string }

export const REPEAT_TEXT: Record<"en" | "uk" | "ru" | "fr" | "pl" | "de", RepeatText> = {
  en: { doesNotRepeat: "Does not repeat", repeatHint: "Leave empty to repeat without an end date.", repeatUntil: "Repeat until", repeatLabel: "Repeat appointment" },
  uk: { doesNotRepeat: "Не повторюється", repeatHint: "Залиште порожнім, щоб повторювати без дати завершення.", repeatUntil: "Повторювати до", repeatLabel: "Повторювати сесію" },
  ru: { doesNotRepeat: "Не повторяется", repeatHint: "Оставьте пустым, чтобы повторять без даты окончания.", repeatUntil: "Повторять до", repeatLabel: "Повторять сессию" },
  fr: { doesNotRepeat: "Ne se répète pas", repeatHint: "Laissez vide pour répéter sans date de fin.", repeatUntil: "Répéter jusqu'au", repeatLabel: "Répéter le rendez-vous" },
  pl: { doesNotRepeat: "Nie powtarza się", repeatHint: "Pozostaw puste, aby powtarzać bez daty zakończenia.", repeatUntil: "Powtarzaj do", repeatLabel: "Powtarzaj wizytę" },
  de: { doesNotRepeat: "Wiederholt sich nicht", repeatHint: "Leer lassen, um ohne Enddatum zu wiederholen.", repeatUntil: "Wiederholen bis", repeatLabel: "Termin wiederholen" },
};

export function repeatText(lang: string): RepeatText {
  return REPEAT_TEXT[lang as keyof typeof REPEAT_TEXT] ?? REPEAT_TEXT.en;
}
