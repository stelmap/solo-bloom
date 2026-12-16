import { useMemo, useState } from "react";
import { useAllExpenses, useAllIncome, useAppointments, useExpectedPayments, useProfile } from "@/hooks/useData";
import { useCurrency } from "@/hooks/useCurrency";
import { useLanguage } from "@/i18n/LanguageContext";
import { practiceClock } from "@/lib/calendarClock";
import { monthFigures } from "@/lib/finUx";
import { buildMonthInput, trendMonths } from "@/lib/finUxAdapter";
import { fx, FX_LANGS, type FxLang } from "@/i18n/finUxText";
import { makeMoney, type T } from "@/components/finance/FinUxViews";

const LOCALE: Record<FxLang, string> = { uk: "uk-UA", en: "en-GB", ru: "ru-RU", pl: "pl-PL", fr: "fr-FR", de: "de-DE" };
const shift = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const lastDay = (month: string) => { const [y, m] = month.split("-").map(Number); return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };

/**
 * One month of FIN-UX-01 figures from the data the finance pages already load.
 * The current month is "as of today" on the practice clock; an earlier month is its full month.
 */
export function useFinUxMonth() {
  const { lang: appLang } = useLanguage();
  const lang = ((FX_LANGS as readonly string[]).includes(appLang) ? appLang : "en") as FxLang;
  const { symbol } = useCurrency();
  const { data: profile } = useProfile();
  const incomeQ = useAllIncome(); const expensesQ = useAllExpenses(); const apptsQ = useAppointments(); const debtsQ = useExpectedPayments();
  const today = practiceClock((profile as any)?.timezone).dateKey;
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const asOf = month === currentMonth ? today : lastDay(month);

  const isLoading = incomeQ.isLoading || expensesQ.isLoading || apptsQ.isLoading || debtsQ.isLoading;
  const error = incomeQ.error || expensesQ.error || apptsQ.error || debtsQ.error;
  const built = useMemo(() => {
    const args = {
      asOf, currency: "practice",
      income: (incomeQ.data ?? []) as any[], expenses: (expensesQ.data ?? []) as any[],
      appointments: (apptsQ.data ?? []) as any[], debts: (debtsQ.data ?? []) as any[],
    };
    const input = buildMonthInput({ ...args, month });
    return { input, figures: monthFigures(input), trend: trendMonths(args, month, 6) };
  }, [month, asOf, incomeQ.data, expensesQ.data, apptsQ.data, debtsQ.data]);

  const t: T = (k, ...a) => fx(lang, k, ...a);
  const money = useMemo(() => makeMoney(symbol, LOCALE[lang]), [symbol, lang]);
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { timeZone: "UTC", ...o });
  const monthName = fmt(`${month}-15`, { month: "long", year: "numeric" });
  return {
    lang, locale: LOCALE[lang], t, money, month, asOf, isCurrent: month === currentMonth,
    monthLabel: monthName.charAt(0).toUpperCase() + monthName.slice(1),
    asOfLabel: fmt(asOf, { day: "numeric", month: "long", year: "numeric" }),
    shortMonth: (m: string) => fmt(`${m}-15`, { month: "short" }),
    prev: () => setMonth((m) => shift(m, -1)),
    next: () => setMonth((m) => (m >= currentMonth ? m : shift(m, 1))),
    isLoading, error, ...built,
  };
}
