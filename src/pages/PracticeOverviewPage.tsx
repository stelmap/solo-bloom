import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { FinanceSubnav } from "@/components/finance/FinanceSubnav";
import { FinUxMonthHeader } from "@/components/finance/FinUxMonthHeader";
import { Coverage, DrillDialog, Kpi, MoneyProvider, catName, finCard, meetingRows, type Drill } from "@/components/finance/FinUxViews";
import { PublicPageCard } from "@/components/finance/PublicPageCard";
import { ClientSourcesShareBlock } from "@/components/sources/SourceAnalytics";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/hooks/useData";
import { useFinUxMonth } from "@/hooks/useFinUxMonth";
import { armGrowth } from "@/lib/growthSignals";
import { cn } from "@/lib/utils";

/**
 * Practice Overview (FIN-UX-01): one month, as of a date. Coverage of the month's expenses by
 * money actually received, received / paid / difference, one row for completed meetings still
 * unpaid, a received-vs-paid trend, where new clients come from and the public page.
 */
export default function PracticeOverviewPage() {
  const navigate = useNavigate();
  const m = useFinUxMonth();
  const { t, money, figures: f } = m;
  const [drill, setDrill] = useState<Drill | null>(null);
  useEffect(() => { import("@/lib/analytics").then(({ track }) => track("finances_opened")); }, []);
  // ENG-01: ask for achievements to be evaluated here; praise is hidden when the owner switched it off.
  useEffect(() => { armGrowth(); }, []);
  const { data: profile } = useProfile();
  const calm = (profile as any)?.onboarding_state?.growth?.off === true;

  const dm = (d: string) => `${d.slice(8)}.${d.slice(5, 7)}`;
  const trend = m.trend.map((x) => ({ name: m.shortMonth(x.month), [t("received")]: x.received, [t("paid")]: x.paid }));

  return (
    <AppLayout>
      <MoneyProvider value={money}>
        <div className="space-y-4">
          <FinanceSubnav />
          <FinUxMonthHeader title={t("overview")} m={m} t={t} />
          {m.error ? (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{t("loadError")}</p>
          ) : m.isLoading ? (
            <div className="grid gap-4 lg:grid-cols-3" data-testid="fin-loading"><Skeleton className="h-44 rounded-2xl lg:col-span-2" /><Skeleton className="h-44 rounded-2xl" /></div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                <Coverage f={f} t={t} calm={calm} onAddExpenses={() => navigate("/finances/expenses")} />
                {m.input.paidWithoutDate > 0 && <p className="text-xs text-muted-foreground" data-testid="paid-no-date">{t("paidNoDate", m.input.paidWithoutDate)}</p>}
                <div className="grid gap-4 sm:grid-cols-3">
                  <Kpi testId="kpi-received" label={t("received")} value={money(f.received)} how={t("hReceived")} howLabel={t("how")}
                    onOpen={() => setDrill({ title: t("received"), rows: f.rows.receipts.map((r) => ({ label: `${dm(r.date)} · ${r.label ?? ""}`, value: money(r.kind === "refund" ? -r.amount : r.amount) })), total: money(f.received) })} />
                  <Kpi testId="kpi-paid" label={t("paidExp")} value={money(f.paidExpenses)} how={t("hPaid")} howLabel={t("how")}
                    onOpen={() => setDrill({ title: t("paidExp"), rows: f.rows.paid.map((e) => ({ label: `${dm(e.date)} · ${catName(t, e.category)}`, value: money(e.amount) })), total: money(f.paidExpenses) })} />
                  <Kpi testId="kpi-diff" label={t("diff")} value={money(f.difference, true)} note={t("diffNote")} how={t("hDiff")} howLabel={t("how")} tone={f.difference >= 0 ? "good" : "bad"} />
                </div>
                <section className={cn(finCard, "flex flex-wrap items-center justify-between gap-3")} data-testid="unpaid-row">
                  {f.pending.amount > 0 ? (
                    <>
                      <div><p className="text-sm text-muted-foreground">{t("unpaidRow")}</p><p className="text-lg font-semibold">{f.pending.meetings.length} · {money(f.pending.amount)}</p></div>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={() => setDrill({ title: t("unpaidRow"), rows: meetingRows(f.pending.meetings, money), total: money(f.pending.amount) })}>{t("view")}</Button>
                        <Button size="sm" onClick={() => navigate("/payments?filter=unpaid")}>{t("toPayments")}</Button>
                      </div>
                    </>
                  ) : <p className="flex items-center gap-1.5 text-sm font-medium text-success"><Check className="h-4 w-4" />{t("unpaidNone")}</p>}
                  {f.cancellationCharges.amount > 0 && (
                    <p className="w-full border-t border-border pt-2 text-sm text-muted-foreground" data-testid="fee-row">{t("feeRow")}: <span className="font-medium text-foreground">{f.cancellationCharges.meetings.length} · {money(f.cancellationCharges.amount)}</span></p>
                  )}
                </section>
                <section className={finCard} data-testid="trend">
                  <h2 className="mb-3 text-base font-semibold">{t("trend")}</h2>
                  <div className="h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={trend} margin={{ top: 4, right: 4, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                        <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                        <Tooltip formatter={(v: number) => money(v)} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey={t("received")} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                        <Bar dataKey={t("paid")} fill="hsl(var(--foreground) / 0.75)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>
              <div className="space-y-4">
                <ClientSourcesShareBlock />
                <PublicPageCard month={m.month} monthLabel={m.monthLabel} t={t} />
              </div>
            </div>
          )}
        </div>
        <DrillDialog drill={drill} onClose={() => setDrill(null)} t={t} />
      </MoneyProvider>
    </AppLayout>
  );
}
