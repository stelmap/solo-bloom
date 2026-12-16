import { Skeleton } from "@/components/ui/skeleton";
import { useFinUxMonth } from "@/hooks/useFinUxMonth";
import { useLanguage } from "@/i18n/LanguageContext";
import { FinUxMonthHeader } from "./FinUxMonthHeader";
import { Costs, MoneyProvider } from "./FinUxViews";

/** Standard expense categories use the app's own translations; a custom name is shown exactly as entered. */
function useCategoryLabel() {
  const { t } = useLanguage();
  return (c: string) => { const key = `category.${c}`; const v = t(key); return v && v !== key ? v : c; };
}

function Shell({ m, title, children }: { m: ReturnType<typeof useFinUxMonth>; title: string; children: React.ReactNode }) {
  return (
    <MoneyProvider value={m.money}>
      <div className="space-y-4" data-testid="finux-section">
        <FinUxMonthHeader title={title} m={m} t={m.t} />
        {m.error ? <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{m.t("loadError")}</p>
          : m.isLoading ? <Skeleton className="mx-auto h-64 w-full rounded-xl" data-testid="fin-loading" /> : children}
        {!m.error && !m.isLoading && m.input.paidWithoutDate > 0 && <p className="text-xs text-muted-foreground" data-testid="paid-no-date">{m.t("paidNoDate", m.input.paidWithoutDate)}</p>}
      </div>
    </MoneyProvider>
  );
}

/** Paid and unpaid costs, categories and the average paid cost per completed meeting. */
export function CostsSection() {
  const m = useFinUxMonth();
  const catLabel = useCategoryLabel();
  return <Shell m={m} title={m.t("cTitle")}><Costs f={m.figures} t={m.t} groupMeetings={m.input.groupMeetings} catLabel={catLabel} /></Shell>;
}
