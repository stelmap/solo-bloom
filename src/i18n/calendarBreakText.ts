/** Calendar Settings: break between sessions, and the minute / hour units of both duration fields. */
export interface CalendarBreakText { label: string; min: string; hour: string; zeroHint: string; invalid: string }

export const CALENDAR_BREAK_TEXT: Record<"en" | "uk" | "ru" | "fr" | "pl" | "de", CalendarBreakText> = {
  uk: { label: "Перерва між сесіями", min: "хв", hour: "год", zeroHint: "0 — без перерви", invalid: "Вкажіть цілу кількість хвилин від 0 до {max}." },
  en: { label: "Break between sessions", min: "min", hour: "h", zeroHint: "0 = no break", invalid: "Enter a whole number of minutes from 0 to {max}." },
  ru: { label: "Перерыв между сессиями", min: "мин", hour: "ч", zeroHint: "0 — без перерыва", invalid: "Укажите целое число минут от 0 до {max}." },
  pl: { label: "Przerwa między sesjami", min: "min", hour: "godz.", zeroHint: "0 — bez przerwy", invalid: "Podaj całkowitą liczbę minut od 0 do {max}." },
  fr: { label: "Pause entre les séances", min: "min", hour: "h", zeroHint: "0 = pas de pause", invalid: "Indiquez un nombre entier de minutes entre 0 et {max}." },
  de: { label: "Pause zwischen Sitzungen", min: "Min.", hour: "Std.", zeroHint: "0 = keine Pause", invalid: "Geben Sie eine ganze Minutenzahl von 0 bis {max} ein." },
};

export function calendarBreakText(lang: string): CalendarBreakText {
  return CALENDAR_BREAK_TEXT[lang as keyof typeof CALENDAR_BREAK_TEXT] ?? CALENDAR_BREAK_TEXT.en;
}

/** "10 хв", "1 год": whole hours are shown in hours, everything else in minutes. */
export function breakChipLabel(minutes: number, text: CalendarBreakText): string {
  return minutes > 0 && minutes % 60 === 0 ? `${minutes / 60} ${text.hour}` : `${minutes} ${text.min}`;
}
