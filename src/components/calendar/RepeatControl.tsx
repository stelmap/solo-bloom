import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-time-picker";
import { useLanguage } from "@/i18n/LanguageContext";
import { repeatText } from "@/i18n/repeatText";
import { cn } from "@/lib/utils";

const DAY_KEYS = ["day.mon", "day.tue", "day.wed", "day.thu", "day.fri", "day.sat", "day.sun"] as const;

interface RepeatControlProps {
  on: boolean;
  onToggle: () => void;
  interval: number;
  onInterval: (weeks: number) => void;
  /** 1 = Monday … 7 = Sunday */
  days: number[];
  onToggleDay: (day: number) => void;
  endDate: string;
  onEndDate: (date: string) => void;
}

/** The "repeat meeting" switch and its settings, shared by the Create and Edit meeting forms. */
export function RepeatControl({ on, onToggle, interval, onInterval, days, onToggleDay, endDate, onEndDate }: RepeatControlProps) {
  const { t, lang } = useLanguage();
  const L = repeatText(lang);
  return (
    <div className="border-t border-border pt-2 space-y-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={L.repeatLabel}
        onClick={onToggle}
        className="w-full flex items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
      >
        <span className="font-semibold text-sm text-foreground">{L.repeatLabel}</span>
        <span className="ml-auto text-xs text-muted-foreground truncate">
          {on ? (() => {
            const freqLabel = interval === 1 ? t("recurring.weekly")
              : interval === 2 ? t("recurring.biweekly")
              : t("recurring.custom", { n: String(interval) });
            const dayLabels = days.map(d => t(DAY_KEYS[d - 1] as any)).join(", ");
            return `${freqLabel}${dayLabels ? ` · ${dayLabels}` : ""}`;
          })() : L.doesNotRepeat}
        </span>
        <span aria-hidden="true" className={cn(
          "relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors",
          on ? "bg-primary" : "bg-muted-foreground/30"
        )}>
          <span className={cn(
            "inline-block h-4 w-4 rounded-full bg-background shadow transition-transform mt-0.5",
            on ? "translate-x-[18px]" : "translate-x-0.5"
          )} />
        </span>
      </button>
      {on && (
        <div className="rounded-xl bg-muted/40 border border-border p-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1 min-w-0">
              <Label className="block text-xs font-medium text-muted-foreground truncate">{t("recurring.intervalWeeks")}</Label>
              <Select value={interval.toString()} onValueChange={v => onInterval(parseInt(v))}>
                <SelectTrigger className="rounded-xl bg-background h-10 w-full min-w-0"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">{t("recurring.weekly")}</SelectItem>
                  <SelectItem value="2">{t("recurring.biweekly")}</SelectItem>
                  <SelectItem value="3">{t("recurring.custom", { n: "3" })}</SelectItem>
                  <SelectItem value="4">{t("recurring.custom", { n: "4" })}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 min-w-0">
              <Label className="block text-xs font-medium text-muted-foreground truncate">{L.repeatUntil}</Label>
              <DatePicker date={endDate} onDateChange={onEndDate} placeholder={t("recurring.ongoing")} className="space-y-0" />
            </div>
          </div>
          <div className="space-y-1.5 min-w-0">
            <Label id="recur-days-label" className="block text-xs font-medium text-muted-foreground truncate">{t("recurring.daysOfWeek")}</Label>
            <div role="group" aria-labelledby="recur-days-label" className="flex flex-wrap gap-1.5">
              {DAY_KEYS.map((key, i) => {
                const active = days.includes(i + 1);
                const dayName = t(key as any);
                return (
                  <button key={i} type="button" onClick={() => onToggleDay(i + 1)}
                    aria-pressed={active}
                    aria-label={dayName}
                    className={cn("h-9 min-w-[42px] px-2 rounded-lg text-xs font-medium leading-none transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active ? "bg-primary-soft text-primary border-primary-border" : "bg-background border-border text-foreground hover:border-muted-foreground/60"
                    )}>
                    {dayName.slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground leading-snug">{L.repeatHint}</p>
        </div>
      )}
    </div>
  );
}
