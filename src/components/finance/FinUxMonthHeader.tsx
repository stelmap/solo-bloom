import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { T } from "./FinUxViews";

/** Title with month switcher and the "as of" date shared by the three finance screens. */
export function FinUxMonthHeader({ title, m, t }: { title: string; t: T; m: { monthLabel: string; asOfLabel: string; isCurrent: boolean; prev: () => void; next: () => void } }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground" data-testid="fin-period">{m.monthLabel} · {t("asOf", m.asOfLabel)}</p>
      </div>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" className="h-9 w-9" aria-label={t("monthPrev")} onClick={m.prev} data-testid="fin-prev"><ChevronLeft className="h-4 w-4" /></Button>
        <Button variant="outline" size="icon" className="h-9 w-9" aria-label={t("monthNext")} onClick={m.next} disabled={m.isCurrent} data-testid="fin-next"><ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}
