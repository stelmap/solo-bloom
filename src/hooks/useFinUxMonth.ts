import { useMemo, useState } from "react";
import { useAllExpenses, useAllIncome, useAppointments, useExpectedPayments, useProfile, useTaxSettings } from "@/hooks/useData";
import { useCurrency } from "@/hooks/useCurrency";
import { useLanguage } from "@/i18n/LanguageContext";
import { practiceClock } from "@/lib/calendarClock";
import { monthFigures } from "@/lib/finUx";
import { buildMonthInput, trendMonths } from "@/lib/finUxAdapter";
import { yearModel, type TaxRule } from "@/lib/finYear";
import { fx, FX_LANGS, type FxLang } from "@/i18n/finUxText";
import { makeMoney, type T } from "@/components/finance/FinUxViews";

const LOCALE: Record<FxLang, string> = { uk: "uk-UA", en: "en-GB", ru: "ru-RU", pl: "pl-PL", fr: "fr-FR", de: "de-DE" };
const shift = (month: string, by: number) => {
  const [y, m] = month.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const lastDay = (month: string) => { const [y, m] = month.split("-").map(Number); return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };

/** The rows every finance screen calculates from, with the shared wording and money format. */
function useFinUxData() {
  const { lang: appLang } = useLanguage();
  const lang = ((FX_LANGS as readonly string[]).includes(appLang) ? appLang : "en") as FxLang;
  const { symbol } = useCurrency();
  const { data: profile } = useProfile();
  const incomeQ = useAllIncome(); const expensesQ = useAllExpenses(); const apptsQ = useAppointments(); const debtsQ = useExpectedPayments();
  const today = practiceClock((profile as any)?.timezone).dateKey;
  const isLoading = incomeQ.isLoading || expensesQ.isLoading || apptsQ.isLoading || debtsQ.isLoading;
  const error = incomeQ.error || expensesQ.error || apptsQ.error || debtsQ.error;
  const rows = useMemo(() => ({
    currency: "practice",
    income: (incomeQ.data ?? []) as any[], expenses: (expensesQ.data ?? []) as any[],
    appointments: (apptsQ.data ?? []) as any[], debts: (debtsQ.data ?? []) as any[],
  }), [incomeQ.data, expensesQ.data, apptsQ.data, debtsQ.data]);
  const t: T = (k, ...a) => fx(lang, k, ...a);
  const money = useMemo(() => makeMoney(symbol, LOCALE[lang]), [symbol, lang]);
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString(LOCALE[lang], { timeZone: "UTC", ...o });
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return {
    lang, locale: LOCALE[lang], t, money, today, rows, isLoading, error, fmt,
    shortMonth: (m: string) => fmt(`${m}-15`, { month: "short" }),
    longMonth: (m: string) => cap(fmt(`${m}-15`, { month: "long" })),
    monthYear: (m: string) => cap(fmt(`${m}-15`, { month: "long", year: "numeric" })),
  };
}

/**
 * One month of FIN-UX-01 figures from the data the finance pages already load.
 * The current month is "as of today" on the practice clock; an earlier month is its full month.
 */
export function useFinUxMonth() {
  const d = useFinUxData();
  const currentMonth = d.today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const asOf = month === currentMonth ? d.today : lastDay(month);
  const built = useMemo(() => {
    const args = { ...d.rows, asOf };
    const input = buildMonthInput({ ...args, month });
    return { input, figures: monthFigures(input), trend: trendMonths(args, month, 6) };
  }, [month, asOf, d.rows]);
  return {
    lang: d.lang, locale: d.locale, t: d.t, money: d.money, month, asOf, isCurrent: month === currentMonth,
    monthLabel: d.monthYear(month),
    asOfLabel: d.fmt(asOf, { day: "numeric", month: "long", year: "numeric" }),
    shortMonth: d.shortMonth,
    prev: () => setMonth((m) => shift(m, -1)),
    next: () => setMonth((m) => (m >= currentMonth ? m : shift(m, 1))),
    isLoading: d.isLoading, error: d.error, ...built,
  };
}

/** The year model behind the annual chart, the month cards and the year charts on the costs page. */
export function useFinUxYear(year: number) {
  const d = useFinUxData();
  const taxQ = useTaxSettings();
  const rules = useMemo<TaxRule[]>(() => ((taxQ.data ?? []) as any[]).filter((x) => x.is_active).map((x) => ({
    id: String(x.id), name: String(x.tax_name ?? ""), type: x.tax_type === "percentage" ? "percentage" : "fixed",
    rate: Number(x.tax_rate) || 0, fixed: Number(x.fixed_amount) || 0,
    frequency: x.frequency === "quarterly" ? "quarterly" : "monthly",
    on: x.calculate_on === "profit" ? "profit" : "income", start: x.start_calculation_date ?? null,
  })), [taxQ.data]);
  const built = useMemo(() => {
    const input = buildMonthInput({ ...d.rows, asOf: d.today, month: d.today.slice(0, 7) });
    return { input, model: yearModel(input, { year, today: d.today, rules }) };
  }, [d.rows, d.today, year, rules]);
  return { ...d, rules, isLoading: d.isLoading || taxQ.isLoading, error: d.error || taxQ.error, ...built };
}
