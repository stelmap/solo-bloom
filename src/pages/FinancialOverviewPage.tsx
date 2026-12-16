import { fx as fxRaw, FX_LANGS as FX_LANGS_ALL, type FxKey as FxKeyT } from "@/i18n/finUxText";
import { AcquisitionEfficiencyBlock } from "@/components/sources/SourceAnalytics";
import { useState, useMemo, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useAllIncome, useAllExpenses, useAppointments, useTaxSettings, useExpectedPayments, useProfile } from "@/hooks/useData";
import { useLanguage } from "@/i18n/LanguageContext";
import { useCurrency } from "@/hooks/useCurrency";
import { format, startOfMonth, endOfMonth, eachMonthOfInterval } from "date-fns";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Line, ComposedChart, ReferenceLine } from "recharts";
import { MonthlyDetailsModal } from "@/components/MonthlyDetailsModal";
import { getDateLocale } from "@/lib/dateLocale";
import { FinanceSubnav } from "@/components/finance/FinanceSubnav";
import { useSetOnboardingState } from "@/hooks/useOnboardingJourney";

interface MonthData {
  month: number;
  label: string;
  shortLabel: string;
  income: number;
  confirmedIncome: number;
  expectedIncome: number;
  expenses: number;
  taxes: number;
  net: number;
  sessions: number;
  isFuture: boolean;
  incomeItems: any[];
  expenseItems: any[];
}

export default function FinancialOverviewPage() {
  useEffect(() => { import("@/lib/analytics").then(({ track }) => track("finances_opened")); }, []);
  const { markViewed } = useSetOnboardingState();
  useEffect(() => { markViewed("finance"); }, [markViewed]);
  const { t, lang } = useLanguage();
  const fxLang = ((FX_LANGS_ALL as readonly string[]).includes(lang) ? lang : "en") as any;
  const fxText = (k: FxKeyT) => fxRaw(fxLang, k);
  const dateLocale = useMemo(() => getDateLocale(lang), [lang]);
  const capitalize = (v: string) => (v ? v.charAt(0).toLocaleUpperCase(lang) + v.slice(1) : v);
  const { symbol: cs } = useCurrency();
  const [year, setYear] = useState(new Date().getFullYear());
  const [drillMonth, setDrillMonth] = useState<MonthData | null>(null);

  const { data: allIncome = [] } = useAllIncome();
  const { data: allExpenses = [] } = useAllExpenses();
  
  const { data: allAppointments = [] } = useAppointments();
  const { data: taxSettings = [] } = useTaxSettings();
  const { data: expectedPayments = [] } = useExpectedPayments();
  const { data: profile } = useProfile();
  const incomeDateField: "date" | "session_date" =
    (profile as any)?.income_recognition_method === "session_date" ? "session_date" : "date";
  const incomeDateOf = (i: any) => i[incomeDateField] || i.date;

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const activeTaxes = (taxSettings as any[]).filter((ts: any) => ts.is_active);

  // Map "yyyy-Qn" -> total income for that quarter (actual past quarters).
  const quarterIncomeMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of allIncome as any[]) {
      const d = incomeDateOf(i);
      if (!d) continue;
      const dt = new Date(d);
      const q = Math.floor(dt.getMonth() / 3) + 1;
      const key = `${dt.getFullYear()}-Q${q}`;
      map.set(key, (map.get(key) || 0) + Number(i.amount));
    }
    return map;
  }, [allIncome, incomeDateField]);

  /**
   * Whether a tax rule applies to the given month/quarter.
   * Monthly: (year, month) must be on or after the start month.
   * Quarterly: the accrued quarter (the quarter being taxed) must be on or after the start quarter.
   */
  const taxAppliesIn = (tax: any, monthIdx: number, monthYear: number, accruedQuarterKey: string | null) => {
    const startStr: string | undefined = tax.start_calculation_date;
    if (!startStr) return true;
    const m = startStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return true;
    const sy = +m[1], smonth = +m[2] - 1;
    if (tax.frequency === "quarterly") {
      if (!accruedQuarterKey) return false;
      const qm = accruedQuarterKey.match(/^(\d{4})-Q(\d)$/);
      if (!qm) return true;
      const qy = +qm[1], qn = +qm[2];
      const sq = Math.floor(smonth / 3) + 1;
      return qy > sy || (qy === sy && qn >= sq);
    }
    return monthYear > sy || (monthYear === sy && monthIdx >= smonth);
  };


  /**
   * Compute taxes recognized in a given month.
   * - Monthly tax: accrued in the same month against that month's income.
   * - Quarterly tax: accrued only in the month AFTER the quarter ends
   *   (Jan→Q4 prev year, Apr→Q1, Jul→Q2, Oct→Q3). Other months: 0.
   */
  const calcTaxes = (
    monthIncome: number,
    monthIdx: number,
    monthYear: number,
    quarterIncomeOverride?: Map<string, number>,
  ) => {
    let total = 0;
    const isAccrualMonth = monthIdx % 3 === 0; // 0=Jan,3=Apr,6=Jul,9=Oct
    let accruedQuarterKey: string | null = null;
    if (isAccrualMonth) {
      // The quarter that ended just before this month
      const prevQuarterMonthIdx = monthIdx - 1; // -1 for Jan -> Dec prev year
      if (prevQuarterMonthIdx < 0) {
        accruedQuarterKey = `${monthYear - 1}-Q4`;
      } else {
        const q = Math.floor(prevQuarterMonthIdx / 3) + 1;
        accruedQuarterKey = `${monthYear}-Q${q}`;
      }
    }
    const qMap = quarterIncomeOverride ?? quarterIncomeMap;

    for (const tax of activeTaxes) {
      if (!taxAppliesIn(tax, monthIdx, monthYear, accruedQuarterKey)) continue;
      if (tax.frequency === "quarterly") {
        if (!accruedQuarterKey) continue;
        if (tax.tax_type === "percentage") {
          const qIncome = qMap.get(accruedQuarterKey) || 0;
          total += qIncome * (Number(tax.tax_rate) / 100);
        } else {
          total += Number(tax.fixed_amount);
        }
      } else {
        if (tax.tax_type === "percentage") {
          total += monthIncome * (Number(tax.tax_rate) / 100);
        } else {
          total += Number(tax.fixed_amount);
        }
      }
    }
    return Math.round(total * 100) / 100;
  };

  const monthsData = useMemo<MonthData[]>(() => {
    const months = eachMonthOfInterval({
      start: new Date(year, 0, 1),
      end: new Date(year, 11, 31),
    });

    // Instances are real rows now; bucket per month directly.
    // Any expense with category "Tax" is a tax, never a generic expense.
    // System-generated rows (tax_setting_id) are already covered by calcTaxes,
    // so only manually entered Tax rows are added on top (no double counting).
    const isTax = (e: any) => e.category === "Tax" || !!e.tax_setting_id;
    const manualTaxFor = (mKey: string) => (allExpenses as any[])
      .filter(e => !e.is_template && e.instance_status !== "cancelled" && e.date?.startsWith(mKey) && e.category === "Tax" && !e.tax_setting_id)
      .reduce((s, e) => s + Number(e.amount), 0);
    const expensesByMonth = (allExpenses as any[])
      .filter(e => !e.is_template && e.instance_status !== "cancelled" && !isTax(e));
    const getRecurringForMonth = (monthKey: string) =>
      expensesByMonth.filter(e => e.date?.startsWith(monthKey) && e.template_id)
        .reduce((s, e) => s + Number(e.amount), 0);
    const recurringItemsForMonth = (monthKey: string) => expensesByMonth
      .filter(e => e.date?.startsWith(monthKey) && e.template_id)
      .map((e: any) => ({
        description: e.description || e.category,
        amount: Number(e.amount),
        date: e.date,
        category: e.category,
        isRecurring: true,
      }));

    type Pre = {
      idx: number; isFuture: boolean; monthDate: Date; mStart: Date; mEnd: Date; mKey: string;
      income: number; confirmedIncome: number; expectedIncome: number;
      expenses: number; sessions: number;
      incomeItems: any[]; expenseItems: any[];
    };
    const pre: Pre[] = months.map((monthDate, idx) => {
      const isFuture = year > currentYear || (year === currentYear && idx > currentMonth);
      const mStart = startOfMonth(monthDate);
      const mEnd = endOfMonth(monthDate);
      const mKey = format(monthDate, "yyyy-MM");

      if (isFuture) {
        const futureApts = (allAppointments as any[]).filter(a => {
          const d = new Date(a.scheduled_at);
          return d >= mStart && d <= mEnd && a.status !== "cancelled" && a.status !== "no-show";
        });
        const confirmedApts = futureApts.filter(a => a.status === "completed" && (a.payment_status === "paid_now" || a.payment_status === "paid_in_advance" || a.payment_status === "paid_from_prepayment"));
        const expectedApts = futureApts.filter(a => !confirmedApts.includes(a));
        const confirmedIncome = confirmedApts.reduce((s, a) => s + Number(a.price), 0);
        const expectedIncome = expectedApts.reduce((s, a) => s + Number(a.price), 0);
        const predictedIncome = confirmedIncome + expectedIncome;
        const predictedExpenses = getRecurringForMonth(mKey);

        return {
          idx, isFuture, monthDate, mStart, mEnd, mKey,
          income: predictedIncome, confirmedIncome, expectedIncome,
          expenses: predictedExpenses, sessions: futureApts.length,
          incomeItems: [
            ...confirmedApts.map(a => ({
              description: `${(a.clients as any)?.name || "Client"} — ${(a.services as any)?.name || "Service"}`,
              amount: Number(a.price), date: format(new Date(a.scheduled_at), "MMM d", { locale: dateLocale }),
              type: "confirmed" as const,
            })),
            ...expectedApts.map(a => ({
              description: `${(a.clients as any)?.name || "Client"} — ${(a.services as any)?.name || "Service"}`,
              amount: Number(a.price), date: format(new Date(a.scheduled_at), "MMM d", { locale: dateLocale }),
              type: "expected" as const,
            })),
          ],
          expenseItems: recurringItemsForMonth(mKey),
        };
      }

      const monthIncome = (allIncome as any[]).filter(i => (incomeDateOf(i) as string)?.startsWith(mKey));
      // Past/current months: include one-off expenses dated this month + recurring templates that apply to this month.
      const oneOffMonthExpenses = (allExpenses as any[]).filter(e => !e.is_template && !e.template_id && e.instance_status !== "cancelled" && e.date?.startsWith(mKey) && !isTax(e));
      const recurringMonthTotal = getRecurringForMonth(mKey);
      const totalIncome = monthIncome.reduce((s, i) => s + Number(i.amount), 0);
      const monthExpected = (expectedPayments as any[]).filter(ep => {
        const apt = ep.appointments as any;
        if (!apt?.scheduled_at) return false;
        return apt.scheduled_at.startsWith(mKey) && ep.status === "pending";
      });
      const expectedIncomeTotal = monthExpected.reduce((s, ep) => s + Number(ep.amount), 0);
      const totalExpenses = oneOffMonthExpenses.reduce((s, e) => s + Number(e.amount), 0) + recurringMonthTotal;
      const monthSessions = (allAppointments as any[]).filter(a => {
        const d = new Date(a.scheduled_at);
        return d >= mStart && d <= mEnd && a.status === "completed";
      }).length;
      return {
        idx, isFuture, monthDate, mStart, mEnd, mKey,
        income: totalIncome, confirmedIncome: totalIncome, expectedIncome: expectedIncomeTotal,
        expenses: totalExpenses, sessions: monthSessions,
        incomeItems: monthIncome.map((i: any) => ({
          description: i.description || (i.appointments?.clients?.name ? `${i.appointments.clients.name} — ${i.appointments.services?.name}` : "Manual"),
          amount: Number(i.amount), date: format(new Date(incomeDateOf(i)), "MMM d", { locale: dateLocale }),
          type: "confirmed" as const,
        })),
        expenseItems: [
          ...oneOffMonthExpenses.map((e: any) => ({
            description: e.description || e.category, amount: Number(e.amount),
            date: format(new Date(e.date), "MMM d", { locale: dateLocale }), category: e.category, isRecurring: false,
          })),
          ...recurringItemsForMonth(mKey),
        ],
      };
    });

    // Forecast-aware quarterly income map (actual + predicted future months in this year)
    const fcQuarterMap = new Map(quarterIncomeMap);
    for (const p of pre) {
      if (!p.isFuture) continue;
      const q = Math.floor(p.idx / 3) + 1;
      const key = `${year}-Q${q}`;
      fcQuarterMap.set(key, (fcQuarterMap.get(key) || 0) + p.income);
    }

    return pre.map(p => {
      const monthTaxes = calcTaxes(p.income, p.idx, year, fcQuarterMap) + manualTaxFor(p.mKey);
      return {
        month: p.idx,
        label: capitalize(format(p.monthDate, "LLLL", { locale: dateLocale })),
        shortLabel: capitalize(format(p.monthDate, "LLL", { locale: dateLocale })),
        income: p.income,
        confirmedIncome: p.confirmedIncome,
        expectedIncome: p.expectedIncome,
        expenses: p.expenses,
        taxes: monthTaxes,
        net: p.income - monthTaxes - p.expenses,
        sessions: p.sessions,
        isFuture: p.isFuture,
        incomeItems: p.incomeItems,
        expenseItems: p.expenseItems,
      };
    });
  }, [year, allIncome, allExpenses, allAppointments, activeTaxes, expectedPayments, currentMonth, currentYear, incomeDateField, dateLocale, lang]);

  const fmt = (n: number) => `${cs}${Math.abs(n).toLocaleString("en", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  const signed = (n: number) => `${n < 0 ? "-" : ""}${fmt(n)}`;

  // Tax breakdown lines for the currently drilled month
  const drillTaxLines = useMemo(() => {
    if (!drillMonth || activeTaxes.length === 0 || drillMonth.taxes <= 0) return [];
    const monthIdx = drillMonth.month;
    const isAccrualMonth = monthIdx % 3 === 0;
    let accruedQuarterKey: string | null = null;
    let qLabel = "";
    if (isAccrualMonth) {
      const prev = monthIdx - 1;
      if (prev < 0) {
        accruedQuarterKey = `${year - 1}-Q4`;
        qLabel = `Q4 ${year - 1}`;
      } else {
        const q = Math.floor(prev / 3) + 1;
        accruedQuarterKey = `${year}-Q${q}`;
        qLabel = `Q${q}`;
      }
    }
    const qMap = new Map<string, number>();
    for (const m of monthsData) {
      const q = Math.floor(m.month / 3) + 1;
      const key = `${year}-Q${q}`;
      qMap.set(key, (qMap.get(key) || 0) + m.income);
    }
    const lines: { id: string; label: string; amount: number; isForecast?: boolean }[] = [];
    for (const tax of activeTaxes as any[]) {
      if (!taxAppliesIn(tax, monthIdx, year, accruedQuarterKey)) continue;
      let amount = 0;
      let label = tax.tax_name;
      if (tax.frequency === "quarterly") {
        if (!accruedQuarterKey) continue;
        if (tax.tax_type === "percentage") {
          const qIncome = qMap.get(accruedQuarterKey) || 0;
          amount = qIncome * (Number(tax.tax_rate) / 100);
        } else {
          amount = Number(tax.fixed_amount);
        }
        label = `${tax.tax_name} — ${qLabel}`;
      } else {
        if (tax.tax_type === "percentage") {
          amount = drillMonth.income * (Number(tax.tax_rate) / 100);
        } else {
          amount = Number(tax.fixed_amount);
        }
      }
      amount = Math.round(amount * 100) / 100;
      if (amount === 0) continue;
      lines.push({ id: tax.id, label, amount, isForecast: drillMonth.isFuture });
    }
    return lines;
  }, [drillMonth, activeTaxes, monthsData, year]);

  // The annual chart and the twelve cards read the same monthsData rows (existing calculation, unchanged).
  const lastActualLabel = [...monthsData].reverse().find(m => !m.isFuture)?.shortLabel ?? null;
  const hasFuture = monthsData.some(m => m.isFuture);
  const overviewData = monthsData.map(m => ({ name: m.shortLabel, income: m.income, outflow: m.expenses + m.taxes, net: m.net }));
  const total = (f: (m: MonthData) => number) => monthsData.reduce((s, m) => s + f(m), 0);
  const isCurrent = (m: MonthData) => year === currentYear && m.month === currentMonth;
  const panel = "rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-sm";
  const tag = (future: boolean) => (
    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", future ? "border border-dashed border-primary/60 text-primary" : "bg-foreground/10 text-foreground")}>
      {fxText(future ? "tagForecast" : "tagActual")}
    </span>
  );

  return (
    <AppLayout>
      <div className="space-y-4" data-testid="year-forecast">
        <FinanceSubnav />

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{fxText("yTitle")}</h1>
            <p className="text-sm text-muted-foreground">{fxText("yLegend")}</p>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-9 w-9" aria-label={fxText("yPrev")} onClick={() => setYear(y => y - 1)} data-testid="year-prev"><ChevronLeft className="h-4 w-4" /></Button>
            <span className="min-w-[56px] text-center text-lg font-bold tabular-nums" data-testid="year-label">{year}</span>
            <Button variant="outline" size="icon" className="h-9 w-9" aria-label={fxText("yNext")} onClick={() => setYear(y => y + 1)} data-testid="year-next"><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>

        {/* Annual overview chart (retained) */}
        <section className={panel} data-testid="y-chart">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">{t("financial.yearlyChart")}</h2>
            <div className="flex gap-1.5">{tag(false)}{tag(true)}</div>
          </div>
          <div className="mt-2 h-64 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={overviewData} margin={{ top: 10, right: 6, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis axisLine={false} tickLine={false} width={64} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                  tickFormatter={v => `${v < 0 ? "-" : ""}${cs}${Math.abs(Number(v)).toLocaleString("en")}`} />
                <Tooltip
                  contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "12px" }}
                  labelStyle={{ color: "hsl(var(--foreground))" }}
                  formatter={(value: number, name: string) => [`${value < 0 ? "-" : ""}${cs}${Math.abs(value).toFixed(0)}`, name]}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                {hasFuture && lastActualLabel && <ReferenceLine x={lastActualLabel} stroke="hsl(var(--border))" strokeWidth={1} />}
                <Bar dataKey="income" name={t("fo.legendIncome")} fill="hsl(var(--success))" radius={[4, 4, 0, 0]} barSize={16} isAnimationActive={false} />
                <Bar dataKey="outflow" name={t("fo.legendExpenses")} fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} barSize={16} isAnimationActive={false} />
                <Line type="monotone" dataKey="net" name={t("fo.legendNet")} stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 3, fill: "hsl(var(--card))", strokeWidth: 2 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{fxText("yChartHelp")}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border pt-3 text-sm sm:grid-cols-5" data-testid="y-total">
            <div className="col-span-2 self-center font-semibold sm:col-span-1">{fxRaw(fxLang, "yTotal", year)}</div>
            <div><dt className="text-xs text-muted-foreground">{fxText("yIncome")}</dt><dd className="font-semibold tabular-nums" data-testid="yt-income">{fmt(total(m => m.income))}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{fxText("yExpenses")}</dt><dd className="font-semibold tabular-nums" data-testid="yt-expenses">{fmt(total(m => m.expenses))}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{fxText("fTaxesEst")}</dt><dd className="font-semibold tabular-nums" data-testid="yt-taxes">{fmt(total(m => m.taxes))}</dd></div>
            <div><dt className="text-xs text-muted-foreground">{fxText("yNet")}</dt><dd className="font-semibold tabular-nums" data-testid="yt-net">{signed(total(m => m.net))}</dd></div>
          </dl>
        </section>

        {/* Twelve month cards (replace the annual table): 4 on desktop, 2 on tablet, 1 on mobile */}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="y-cards">
          {monthsData.map(m => (
            <li key={m.month} className={cn(panel, "flex flex-col", isCurrent(m) && "border-primary/60 ring-1 ring-primary/30")} data-testid="ym-card" data-month={m.month + 1} data-kind={m.isFuture ? "future" : isCurrent(m) ? "current" : "past"}>
              <div className="flex items-center justify-between gap-2"><h3 className="truncate text-sm font-semibold text-foreground">{m.label}</h3>{tag(m.isFuture)}</div>
              <dl className="mt-2.5 space-y-1.5 text-sm">
                <div className="flex items-baseline justify-between gap-2"><dt className="text-muted-foreground">{fxText("yIncome")}</dt><dd className="tabular-nums" data-field="income">{fmt(m.income)}</dd></div>
                <div className="flex items-baseline justify-between gap-2"><dt className="text-muted-foreground">{fxText("yExpenses")}</dt><dd className="tabular-nums" data-field="expenses">{fmt(m.expenses)}</dd></div>
                <div className="flex items-baseline justify-between gap-2"><dt className="text-muted-foreground">{fxText("fTaxesEst")}</dt><dd className="tabular-nums" data-field="taxes">{fmt(m.taxes)}</dd></div>
                <div className="flex items-baseline justify-between gap-2 border-t border-border pt-1.5 font-semibold">
                  <dt>{fxText("yNet")}</dt><dd className={cn("tabular-nums", m.net > 0 && "text-success", m.net < 0 && "text-destructive")} data-field="net">{signed(m.net)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground"><dt>{fxText("yMeetings")}</dt><dd className="tabular-nums" data-field="meetings">{m.sessions}</dd></div>
                {!m.isFuture && m.expectedIncome > 0 && (
                  <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground" data-field="expected"><dt>{fxText("yExpectedExtra")}</dt><dd className="tabular-nums">{fmt(m.expectedIncome)}</dd></div>
                )}
              </dl>
              <Button variant="ghost" size="sm" className="mt-auto h-7 self-start px-1.5 pt-2 text-xs text-primary" onClick={() => setDrillMonth(m)}>{fxText("details")}</Button>
            </li>
          ))}
        </ul>

        <section className={panel} data-testid="y-how">
          <h2 className="text-sm font-semibold text-foreground">{fxText("how")}</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted-foreground">
            {(["aIncome", "aExp", "aTax", "aGroup", "aLimits"] as const).map(k => <li key={k}>{fxText(k)}</li>)}
          </ul>
        </section>

        <AcquisitionEfficiencyBlock />
      </div>

      <MonthlyDetailsModal
        open={!!drillMonth}
        onOpenChange={o => !o && setDrillMonth(null)}
        data={drillMonth}
        year={year}
        taxLines={drillTaxLines}
        fmt={fmt}
        t={t}
      />
    </AppLayout>
  );
}
