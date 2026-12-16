import { Link } from "react-router-dom";
import { ChevronRight, ExternalLink } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicPageMonth } from "@/hooks/usePublicPageMonth";
import { cn } from "@/lib/utils";
import { finCard, type T } from "./FinUxViews";

/**
 * "My public page" on Practice Overview: publication state, measured visits (or a clear
 * "not measured" — never zero) and the requests that came through the booking link in the month.
 */
export function PublicPageCard({ month, monthLabel, t }: { month: string; monthLabel: string; t: T }) {
  const q = usePublicPageMonth(month);
  const d = q.data;
  const Row = ({ label, value, sub, testId }: { label: string; value: string | number; sub?: string; testId?: string }) => (
    <div className="flex items-baseline justify-between gap-3 py-1" data-testid={testId}>
      <dt className="min-w-0 text-muted-foreground">{label}{sub && <span className="block text-xs">{sub}</span>}</dt>
      <dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
    </div>
  );
  return (
    <section className={finCard} data-testid="public-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t("pTitle")}</h2>
        {d && <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", d.published ? "bg-success/10 text-success" : "bg-muted text-muted-foreground")} data-testid="pub-state">{t(d.published ? "published" : "notPublished")}</span>}
      </div>
      {q.isLoading ? <Skeleton className="mt-3 h-24 w-full rounded-lg" /> : q.error || !d ? <p role="alert" className="mt-3 text-sm text-destructive">{t("pbError")}</p> : (
        <>
          {d.published && d.slug && <a href={`/therapist/${d.slug}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">{t("openPage")}<ExternalLink className="h-3.5 w-3.5" /></a>}
          {d.visits === null ? <p className="mt-3 rounded-lg bg-muted/50 p-2.5 text-xs leading-relaxed text-muted-foreground" data-testid="pub-not-measured">{t("pubNoTracking")}</p> : (
            <dl className="mt-3 text-sm" data-testid="pub-visits">
              <Row testId="pv-visitors" label={t("pvVisitors")} value={d.visits.visitorsExact ? d.visits.visitors : `≥ ${d.visits.visitors}`} />
              <Row label={t("pvViews")} value={d.visits.views} />
              <Row label={t("pvClicks")} value={d.visits.clicks} />
              {d.visits.firstDay && <p className="pt-1 text-xs text-muted-foreground">{t("pvSince", d.visits.firstDay.split("-").reverse().join("."))}</p>}
            </dl>
          )}
          <h3 className="mt-4 border-t border-border pt-3 text-sm font-semibold">{t("pbRequests")} · {monthLabel}</h3>
          {d.all.requests === 0 ? <p className="mt-1.5 text-sm text-muted-foreground" data-testid="pb-none">{t("pbNone")}</p> : (
            <dl className="mt-1 text-sm" data-testid="pb-figures">
              <Row testId="pb-requests" label={t("pbRequests")} value={d.all.requests} />
              <Row testId="pb-confirmed" label={t("pbConfirmed")} value={d.all.confirmedMeetings} />
              <Row testId="pb-clients" label={t("pbClients")} sub={t("pbNewOld", d.all.newClients, d.all.existingClients)} value={d.all.confirmedClients} />
              {d.all.waiting > 0 && <Row testId="pb-waiting" label={t("pbWaiting")} value={d.all.waiting} />}
              {d.all.cancelled > 0 && <Row testId="pb-cancelled" label={t("pbCancelled")} value={d.all.cancelled} />}
              {d.byOrigin && <Row testId="pb-profile" label={t("pbProfile")} value={d.byOrigin.profile.requests} />}
              {d.byOrigin && <Row testId="pb-direct" label={t("pbDirect")} value={d.byOrigin.direct.requests} />}
            </dl>
          )}
        </>
      )}
      <Link to="/settings/practice" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">{t("pubManage")}<ChevronRight className="h-4 w-4" /></Link>
    </section>
  );
}
