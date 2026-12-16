import { CostsSection } from "@/components/finance/FinUxPageSections";
import { ChartHelp } from "@/components/finance/FinUxViews";
import { fx as fxRaw, FX_LANGS as FX_LANGS_ALL, type FxKey as FxKeyT } from "@/i18n/finUxText";
import { useState, useMemo, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { useAllIncome, useAllExpenses, useAllAppointmentsLite, useWorkingSchedule, useDaysOff, useProfile } from "@/hooks/useData";
import { useLanguage } from "@/i18n/LanguageContext";
import { useCurrency } from "@/hooks/useCurrency";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { getDateLocale } from "@/lib/dateLocale";
import { calculateCapacity } from "@/lib/capacity";
import { FinanceSubnav } from "@/components/finance/FinanceSubnav";
import { ChevronLeft, ChevronRight, ArrowDownCircle, ArrowUpCircle, BarChart3 } from "lucide-react";
import { ResponsiveContainer, ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";

type Scope = "month" | "year";

const FIXED_HINTS = ["rent", "subscription", "software", "tool", "insurance", "admin", "оренда", "подписк", "підписк"];

export default function CostEfficiencyPage() {
  useEffect(() => { import("@/lib/analytics").then(({ track }) => track("finances_opened")); }, []);
  const { t, lang } = useLanguage();
  const fxLang = ((FX_LANGS_ALL as readonly string[]).includes(lang) ? lang : "en") as any;
  const fx = (k: FxKeyT, ...a: Array<string | number>) => fxRaw(fxLang, k, ...a);
  const dateLocale = useMemo(() => getDateLocale(lang), [lang]);
  const { symbol: cs } = useCurrency();
  const fmt = (n: number) => `${cs}${Math.round(n).toLocaleString()}`;

  const [year, setYear] = useState(new Date().getFullYear());
  const [scope, setScope] = useState<Scope>("year");
  const [selMonth, setSelMonth] = useState(new Date().getMonth());

  const { data: allExpenses = [] } = useAllExpenses();
  const { data: allIncome = [] } = useAllIncome();
  const { data: allAppointments = [] } = useAllAppointmentsLite();
  const { data: schedule = [] } = useWorkingSchedule();
  const { data: daysOff = [] } = useDaysOff();
  const { data: profile } = useProfile();

  const monthLabels = useMemo(
    () => Array.from({ length: 12 }, (_, i) => format(new Date(year, i, 1), "LLL", { locale: dateLocale })),
    [year, dateLocale],
  );
  const monthLongLabels = useMemo(
    () => Array.from({ length: 12 }, (_, i) => format(new Date(year, i, 1), "LLLL", { locale: dateLocale })),
    [year, dateLocale],
  );

  const isFixed = (e: any) =>
    Boolean(e.is_recurring || e.template_id || e.recurrence_type) ||
    FIXED_HINTS.some(h => String(e.category || "").toLowerCase().includes(h));

  const realExpenses = useMemo(
    () => (allExpenses as any[]).filter(e => !e.is_template && e.instance_status !== "cancelled"),
    [allExpenses],
  );

  const expensesOfYear = (y: number) => realExpenses.filter(e => new Date(e.date).getFullYear() === y);

  /** Per-month aggregation for the selected year. */
  const months = useMemo(() => {
    const rows = Array.from({ length: 12 }, (_, m) => ({
      month: m,
      label: monthLabels[m],
      longLabel: monthLongLabels[m],
      total: 0,
      fixed: 0,
      variable: 0,
      sessions: 0,
      pastSessions: 0,
      income: 0,
    }));
    for (const e of expensesOfYear(year)) {
      const m = new Date(e.date).getMonth();
      const amt = Number(e.amount || 0);
      rows[m].total += amt;
      if (isFixed(e)) rows[m].fixed += amt; else rows[m].variable += amt;
    }
    const now = new Date();
    for (const a of allAppointments as any[]) {
      const d = new Date(a.scheduled_at);
      if (d.getFullYear() !== year) continue;
      if (a.status === "cancelled") continue;
      rows[d.getMonth()].sessions += 1;
      if (d <= now) rows[d.getMonth()].pastSessions += 1;
    }
    for (const i of allIncome as any[]) {
      const d = new Date(i.session_date || i.date);
      if (d.getFullYear() !== year) continue;
      rows[d.getMonth()].income += Number(i.amount || 0);
    }
    return rows;
  }, [realExpenses, allAppointments, allIncome, year, monthLabels, monthLongLabels]);

  const scoped = scope === "year" ? months : [months[selMonth]];
  /**
   * Months to average over: for a year in progress only the elapsed months count,
   * otherwise a partial year understates monthly fixed costs.
   */
  const monthCount = useMemo(() => {
    if (scope === "month") return 1;
    const now = new Date();
    if (year > now.getFullYear()) return Math.max(months.filter(m => m.total > 0).length, 1);
    if (year === now.getFullYear()) return now.getMonth() + 1;
    return 12;
  }, [scope, year, months]);

  const totalExpenses = scoped.reduce((s, m) => s + m.total, 0);
  const fixedTotal = scoped.reduce((s, m) => s + m.fixed, 0);
  const variableTotal = scoped.reduce((s, m) => s + m.variable, 0);
  const sessions = scoped.reduce((s, m) => s + m.sessions, 0);
  // Cost-per-session metrics must only divide by sessions that already happened,
  // otherwise future bookings dilute costs that were incurred to date.
  const pastSessions = scoped.reduce((s, m) => s + m.pastSessions, 0);
  const income = scoped.reduce((s, m) => s + m.income, 0);

  const monthlyFixed = fixedTotal / monthCount;
  const variablePerSession = pastSessions > 0 ? variableTotal / pastSessions : 0;

  // Monthly capacity from working schedule
  const capacity = useMemo(() => {
    const res = calculateCapacity(
      schedule as any[],
      daysOff as any[],
      (profile as any)?.default_session_duration || 60,
      new Date(year, scope === "month" ? selMonth : new Date().getMonth(), 1),
    );
    return Math.max(res.totalMonthlyCapacity, 1);
  }, [schedule, daysOff, profile, year, scope, selMonth]);

  // Summary card
  const monthsWithCost = months.filter(m => m.total > 0);
  const lowest = monthsWithCost.length ? monthsWithCost.reduce((a, b) => (b.total < a.total ? b : a)) : null;
  const highest = monthsWithCost.length ? monthsWithCost.reduce((a, b) => (b.total > a.total ? b : a)) : null;
  const cpsValues = months.filter(m => m.pastSessions > 0).map(m => m.total / m.pastSessions);
  const cpsMin = cpsValues.length ? Math.min(...cpsValues) : 0;
  const cpsMax = cpsValues.length ? Math.max(...cpsValues) : 0;

  // Cost pressure = expenses share of revenue
  const costShare = income > 0 ? (totalExpenses / income) * 100 : 0;
  const pressure = costShare < 40 ? "low" : costShare < 60 ? "moderate" : costShare < 80 ? "high" : "critical";
  const pressureValue = Math.min(costShare, 100);

  const dynamicsData = months.map(m => ({
    name: m.label,
    total: Math.round(m.total),
    cps: m.pastSessions > 0 ? Math.round(m.total / m.pastSessions) : 0,
  }));

  // Cost per session vs occupancy
  const occupancyData = Array.from({ length: 10 }, (_, i) => {
    const occ = (i + 1) * 10;
    const sess = Math.max((capacity * occ) / 100, 1);
    return {
      name: `${occ}%`,
      cps: Math.round(monthlyFixed / sess + variablePerSession),
    };
  });

  const panel = "rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-sm";
  const help = fx("hTitle");

  return (
    <AppLayout>
      <div className="space-y-4">
        <FinanceSubnav />

        <CostsSection />

        {/* Period analysis: the retained charts, each with a plain-language explanation of its own formula */}
        <div className="flex flex-col gap-3 pt-2 lg:flex-row lg:items-center lg:justify-between" data-testid="cost-analysis-head">
          <h2 className="text-base font-semibold text-foreground">{t("ce.title")}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setYear(y => y - 1)}
                className="h-9 w-9 rounded-xl border border-border bg-card flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                aria-label={String(year - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xl font-bold text-foreground min-w-[64px] text-center">{year}</span>
              <button
                onClick={() => setYear(y => y + 1)}
                className="h-9 w-9 rounded-xl border border-border bg-card flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                aria-label={String(year + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="inline-flex rounded-full bg-muted p-1">
              {(["month", "year"] as const).map(v => (
                <button
                  key={v}
                  onClick={() => setScope(v)}
                  className={cn(
                    "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                    scope === v ? "bg-foreground text-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {v === "month" ? t("fo.viewMonth") : t("fo.viewYear")}
                </button>
              ))}
            </div>
            {scope === "month" && (
              <select
                value={selMonth}
                onChange={e => setSelMonth(Number(e.target.value))}
                className="h-9 rounded-xl border border-border bg-card px-2 text-sm text-foreground"
              >
                {months.map(m => (
                  <option key={m.month} value={m.month}>{m.longLabel}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <section className={cn(panel, "lg:col-span-2")} data-testid="cy-dynamics">
            <h3 className="mb-2 text-sm font-semibold text-foreground">{t("ce.costDynamics")}</h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={dynamicsData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${cs}${v}`} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${cs}${v}`} />
                    <Tooltip
                      contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 12 }}
                      formatter={(v: any, n: any) => [`${cs}${Number(v).toLocaleString()}`, n]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line yAxisId="left" type="monotone" dataKey="total" name={t("ce.legendTotalExpenses")} stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
                    <Line yAxisId="right" type="monotone" dataKey="cps" name={t("ce.legendCostPerSession")} stroke="hsl(var(--success))" strokeWidth={2} dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div className="space-y-3 self-start">
                <SummaryRow
                  icon={ArrowDownCircle}
                  tone="success"
                  label={t("ce.lowestCostMonth")}
                  sub={lowest?.longLabel ?? "—"}
                  value={lowest ? fmt(lowest.total) : "—"}
                  valueTone="text-success"
                />
                <SummaryRow
                  icon={ArrowUpCircle}
                  tone="destructive"
                  label={t("ce.highestCostMonth")}
                  sub={highest?.longLabel ?? "—"}
                  value={highest ? fmt(highest.total) : "—"}
                  valueTone="text-destructive"
                />
                <SummaryRow
                  icon={BarChart3}
                  tone="primary"
                  label={t("ce.cpsRange")}
                  value={cpsValues.length ? `${fmt(cpsMin)}–${fmt(cpsMax)}` : "—"}
                  valueTone="text-foreground"
                />
              </div>
              <ChartHelp title={help} rows={[[fx("hAxisX"), fx("dynX", year)], [fx("hAxisL"), fx("dynL")], [fx("hAxisR"), fx("dynR")], [fx("hRead"), fx("dynRead")], [fx("hLimit"), fx("dynLimit")]]} />
            </div>
          </section>

          <section className={cn(panel, "flex flex-col")} data-testid="cy-pressure">
            <h3 className="text-sm font-semibold text-foreground">{t("ce.costPressure")}</h3>
            {income > 0 ? (
              <div className="mt-1 flex flex-col items-center gap-1">
                <Gauge value={pressureValue} />
                <p className={cn("text-xl font-bold", pressure === "low" || pressure === "moderate" ? "text-primary" : "text-destructive")} data-testid="cy-level">{t(`ce.pressure.${pressure}`)}</p>
                <p className="text-center text-sm text-foreground" data-testid="cy-share">{fx("prLine", fmt(totalExpenses), Math.round(costShare), fmt(income))}</p>
              </div>
            ) : <p className="mt-3 text-sm text-muted-foreground" data-testid="cy-share">{fx("prNone")}</p>}
            <div className="mt-3"><ChartHelp title={help} rows={[[fx("hRead"), fx("prRead")], [fx("hLimit"), fx("prLimit")]]} /></div>
          </section>
        </div>

        <section className={panel} data-testid="cy-occupancy">
          <h3 className="mb-2 text-sm font-semibold text-foreground">{t("ce.cpsVsOccupancy")}</h3>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={occupancyData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${cs}${v}`} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line yAxisId="left" type="monotone" dataKey="cps" name={t("ce.legendCostPerSession")} stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <ChartHelp title={help} rows={[
              [fx("hAxisX"), fx("occX", Math.round(capacity))], [fx("hAxisY"), fx("occY")],
              [fx("hLine"), fx("occLine", fmt(monthlyFixed), fmt(variablePerSession))],
              [fx("hRead"), fx("occRead")], [fx("hLimit"), fx("occLimit", monthCount)],
            ]} />
          </div>
        </section>
      </div>
    </AppLayout>
  );
}

function SummaryRow({ icon: Icon, tone, label, sub, value, valueTone }: {
  icon: any; tone: "primary" | "success" | "destructive"; label: string; sub?: string; value: string; valueTone: string;
}) {
  const bg = tone === "success" ? "bg-success/10" : tone === "destructive" ? "bg-destructive/10" : "bg-primary/10";
  const fg = tone === "success" ? "text-success" : tone === "destructive" ? "text-destructive" : "text-primary";
  return (
    <div className="flex items-center gap-3">
      <span className={cn("h-9 w-9 shrink-0 rounded-full flex items-center justify-center", bg)}>
        <Icon className={cn("h-4 w-4", fg)} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground truncate">{label}</p>
        {sub && <p className="text-sm font-semibold text-foreground truncate">{sub}</p>}
      </div>
      <span className={cn("text-sm font-bold whitespace-nowrap", valueTone)}>{value}</span>
    </div>
  );
}

/** Semi-circular cost pressure gauge (0-100). */
function Gauge({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(100, value));
  const angle = -90 + (clamped / 100) * 180;
  const r = 70;
  const cx = 100;
  const cy = 90;

  const arc = (from: number, to: number, color: string) => {
    const p = (pct: number) => {
      const a = (-180 + (pct / 100) * 180) * (Math.PI / 180);
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const [x1, y1] = p(from);
    const [x2, y2] = p(to);
    return <path d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`} stroke={color} strokeWidth={14} fill="none" strokeLinecap="butt" />;
  };

  return (
    <svg viewBox="0 0 200 110" className="w-[220px] max-w-full">
      {arc(0, 39, "hsl(var(--success))")}
      {arc(40, 59, "hsl(var(--warning))")}
      {arc(60, 79, "hsl(var(--primary))")}
      {arc(80, 100, "hsl(var(--destructive))")}
      <g transform={`rotate(${angle} ${cx} ${cy})`}>
        <line x1={cx} y1={cy} x2={cx} y2={cy - r + 8} stroke="hsl(var(--foreground))" strokeWidth={3} strokeLinecap="round" />
      </g>
      <circle cx={cx} cy={cy} r={5} fill="hsl(var(--foreground))" />
    </svg>
  );
}
