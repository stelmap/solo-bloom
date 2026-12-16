import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDaysOff, useProfile, useWorkingSchedule } from "@/hooks/useData";
import { useFinUxMonth, useFinUxYear } from "@/hooks/useFinUxMonth";
import { useLanguage } from "@/i18n/LanguageContext";
import { calculateCapacity } from "@/lib/capacity";
import { costYear, occupancyCurve } from "@/lib/finYear";
import { FinUxMonthHeader } from "./FinUxMonthHeader";
import { Costs, MoneyProvider } from "./FinUxViews";
import { CostYearCharts, YearForecast, type YearLabels } from "./FinYearViews";

/** Standard expense categories use the app's own translations; a custom name is shown exactly as entered. */
function useCategoryLabel() {
  const { t } = useLanguage();
  return (c: string) => { const key = `category.${c}`; const v = t(key); return v && v !== key ? v : c; };
}
const Failed = ({ text }: { text: string }) => <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{text}</p>;
const Loading = () => <Skeleton className="mx-auto h-64 w-full rounded-xl" data-testid="fin-loading" />;

/**
 * Year forecast: the annual chart and the twelve month cards, both from one year model.
 * Past months are actual, the current month is actual plus forecast, future months are forecast.
 */
export function ForecastYearSection({ year, onYear }: { year: number; onYear: (y: number) => void }) {
  const y = useFinUxYear(year);
  const cat = useCategoryLabel();
  const labels: YearLabels = { short: y.shortMonth, long: y.longMonth, cat };
  return (
    <MoneyProvider value={y.money}>
      <div className="space-y-4" data-testid="finux-section">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{y.t("yTitle")}</h1>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-9 w-9" aria-label={y.t("yPrev")} onClick={() => onYear(year - 1)} data-testid="year-prev"><ChevronLeft className="h-4 w-4" /></Button>
            <span className="min-w-[56px] text-center text-lg font-bold tabular-nums" data-testid="year-label">{year}</span>
            <Button variant="outline" size="icon" className="h-9 w-9" aria-label={y.t("yNext")} onClick={() => onYear(year + 1)} data-testid="year-next"><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
        {y.error ? <Failed text={y.t("loadError")} /> : y.isLoading ? <Loading /> : <YearForecast model={y.model} t={y.t} labels={labels} hasTaxRules={y.rules.length > 0} />}
      </div>
    </MoneyProvider>
  );
}

/** Costs: the selected month on top, then the year charts for that month's year — one page, one source. */
export function CostsSection() {
  const { t: appT } = useLanguage();
  const m = useFinUxMonth();
  const year = Number(m.month.slice(0, 4));
  const y = useFinUxYear(year);
  const cat = useCategoryLabel();
  const { data: schedule = [] } = useWorkingSchedule(); const { data: daysOff = [] } = useDaysOff(); const { data: profile } = useProfile();
  const capacity = calculateCapacity(schedule as any[], daysOff as any[], (profile as any)?.default_session_duration || 60, new Date()).totalMonthlyCapacity;
  const cy = costYear(y.input, y.model);
  const labels: YearLabels = { short: y.shortMonth, long: y.longMonth, cat };
  const failed = m.error || y.error; const loading = m.isLoading || y.isLoading;
  return (
    <MoneyProvider value={m.money}>
      <div className="space-y-4" data-testid="finux-section">
        <FinUxMonthHeader title={m.t("cTitle")} m={m} t={m.t} />
        {failed ? <Failed text={m.t("loadError")} /> : loading ? <Loading /> : (
          <>
            <Costs f={m.figures} t={m.t} groupMeetings={m.input.groupMeetings} catLabel={cat} />
            {m.input.paidWithoutDate > 0 && <p className="text-xs text-muted-foreground" data-testid="paid-no-date">{m.t("paidNoDate", m.input.paidWithoutDate)}</p>}
            <CostYearCharts cy={cy} year={year} capacity={Math.round(capacity)} t={m.t} labels={labels}
              curve={cy.variablePerMeeting === null && cy.fixedPerMonth === 0 ? [] : occupancyCurve(cy.fixedPerMonth, cy.variablePerMeeting ?? 0, capacity)}
              text={{ dynamics: appT("ce.costDynamics"), occupancy: appT("ce.cpsVsOccupancy"), pressure: appT("ce.costPressure"), lowest: appT("ce.lowestCostMonth"), highest: appT("ce.highestCostMonth"), range: appT("ce.cpsRange"), level: (p) => appT(`ce.pressure.${p}`) }} />
          </>
        )}
      </div>
    </MoneyProvider>
  );
}
