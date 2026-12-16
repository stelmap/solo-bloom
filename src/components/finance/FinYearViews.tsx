/**
 * FIN-UX-03 presentational year views: the annual chart with twelve month cards (forecast page)
 * and the year charts with their plain-language explanations (costs page). No data hook here:
 * every figure arrives from src/lib/finYear.ts, so the chart and the cards cannot disagree.
 */
import { useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { CostYear, YearModel, YearMonth } from "@/lib/finYear";
import { Tag, meetingRows, panel, useMoney, type T } from "./FinUxViews";

export interface YearLabels { short: (m: string) => string; long: (m: string) => string; cat: (c: string) => string }
const TAG = { past: "actual", current: "mixed", future: "forecast" } as const;
const tick = { fontSize: 11, fill: "hsl(var(--muted-foreground))" };
const tip = { background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 12 };
const dm = (d: string) => `${d.slice(8)}.${d.slice(5, 7)}`;

function ChartHelp({ title, rows }: { title: string; rows: Array<[string, string]> }) {
  return (
    <div className="rounded-lg bg-muted/50 p-3" data-testid="chart-help">
      <p className="text-xs font-semibold text-foreground">{title}</p>
      <dl className="mt-1.5 space-y-1.5 text-xs leading-relaxed">
        {rows.map(([k, v]) => <div key={k}><dt className="inline font-medium text-foreground">{k}: </dt><dd className="inline text-muted-foreground">{v}</dd></div>)}
      </dl>
    </div>
  );
}

/* ── Forecast: annual chart + twelve month cards ─────────────────── */
export function YearForecast({ model, t, labels, hasTaxRules }: { model: YearModel; t: T; labels: YearLabels; hasTaxRules: boolean }) {
  const money = useMoney();
  const [open, setOpen] = useState<YearMonth | null>(null);
  const data = model.months.map((m) => ({
    name: labels.short(m.month), actual: m.income.received, expected: Math.round((m.income.pending + m.income.scheduled) * 100) / 100,
    out: Math.round((m.expenses.total + m.taxes.accrued) * 100) / 100, net: m.net,
  }));
  const tax = (m: YearMonth) => (!hasTaxRules && m.taxes.accrued === 0 ? "—" : money(m.taxes.accrued));
  const partly = model.months.reduce((s, m) => ({ count: s.count + m.partlyPaid.count, amount: s.amount + m.partlyPaid.amount }), { count: 0, amount: 0 });
  const names = (ms: string[]) => ms.map(labels.short).join(", ");
  return (
    <div className="space-y-3" data-testid="year-forecast">
      <section className={panel} data-testid="y-chart">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">{t("yLegend")}</p>
          <div className="flex gap-1.5"><Tag kind="actual" t={t} /><Tag kind="mixed" t={t} /><Tag kind="forecast" t={t} /></div>
        </div>
        <div className="mt-2 h-64 sm:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="name" tick={tick} axisLine={false} tickLine={false} />
              <YAxis tick={tick} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => money(Number(v))} />
              <Tooltip contentStyle={tip} formatter={(v: number, n: string) => [money(Number(v)), n]} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              <Bar dataKey="actual" stackId="income" name={t("yIncomeActual")} fill="hsl(var(--foreground) / 0.85)" barSize={16} isAnimationActive={false} />
              <Bar dataKey="expected" stackId="income" name={t("yIncomeForecast")} fill="hsl(var(--primary) / 0.45)" radius={[4, 4, 0, 0]} barSize={16} isAnimationActive={false} />
              <Bar dataKey="out" name={t("yOut")} fill="hsl(var(--muted-foreground) / 0.45)" radius={[4, 4, 0, 0]} barSize={16} isAnimationActive={false} />
              <Line type="monotone" dataKey="net" name={t("yNet")} stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 3, fill: "hsl(var(--card))", strokeWidth: 2 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("yChartHelp")}</p>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border pt-3 text-sm sm:grid-cols-5" data-testid="y-total">
          <div className="col-span-2 self-center font-semibold sm:col-span-1">{t("yTotal", model.year)}</div>
          {([["yIncome", money(model.totals.income), "yt-income"], ["yExpenses", money(model.totals.expenses), "yt-expenses"], ["fTaxesEst", money(model.totals.taxes), "yt-taxes"], ["yNet", money(model.totals.net, true), "yt-net"]] as const).map(([k, v, id]) => (
            <div key={k}><dt className="text-xs text-muted-foreground">{t(k)}</dt><dd className="font-semibold tabular-nums" data-testid={id}>{v}</dd></div>
          ))}
        </dl>
      </section>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="y-cards">
        {model.months.map((m) => (
          <li key={m.month} className={cn(panel, "flex flex-col", m.kind === "current" && "border-primary/60 ring-1 ring-primary/30")} data-testid="ym-card" data-month={m.month} data-kind={m.kind}>
            <div className="flex items-center justify-between gap-2"><h3 className="truncate text-sm font-semibold">{labels.long(m.month)}</h3><Tag kind={TAG[m.kind]} t={t} /></div>
            <dl className="mt-2.5 space-y-1.5 text-sm">
              {([["yIncome", money(m.income.total), "income"], ["yExpenses", money(m.expenses.total), "expenses"], ["fTaxesEst", tax(m), "taxes"]] as const).map(([k, v, id]) => (
                <div key={k} className="flex items-baseline justify-between gap-2"><dt className="text-muted-foreground">{t(k)}</dt><dd className="tabular-nums" data-field={id}>{v}</dd></div>
              ))}
              <div className="flex items-baseline justify-between gap-2 border-t border-border pt-1.5 font-semibold">
                <dt>{t("yNet")}</dt><dd className={cn("tabular-nums", m.net > 0 && "text-success", m.net < 0 && "text-destructive")} data-field="net">{money(m.net, true)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground"><dt>{t("yMeetings")}</dt><dd className="tabular-nums" data-field="meetings">{m.meetings.total}</dd></div>
            </dl>
            <Button variant="ghost" size="sm" className="mt-2 h-7 self-start px-1.5 text-xs text-primary" onClick={() => setOpen(m)}>{t("details")}</Button>
          </li>
        ))}
      </ul>

      <section className={panel} data-testid="y-how">
        <h2 className="text-sm font-semibold">{t("how")}</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted-foreground">
          <li>{t("aIncome")}</li>
          <li data-testid="y-avg">{model.average.used.length > 0 ? t("aExp", names(model.average.used)) : t("aExpNone")}{model.average.used.length > 0 && model.average.missing.length > 0 && ` ${t("aExpMissing", names(model.average.missing))}`}</li>
          <li>{t("aTax")}</li>
          <li>{t("aGroup")}</li>
          <li>{t("aDebts")}</li>
          {partly.count > 0 && <li data-testid="y-partly">{t("dPartly", partly.count, money(partly.amount))}</li>}
        </ul>
      </section>

      <MonthDetails m={open} onClose={() => setOpen(null)} t={t} labels={labels} avgWindow={names(model.average.used)} />
    </div>
  );
}

function MonthDetails({ m, onClose, t, labels, avgWindow }: { m: YearMonth | null; onClose: () => void; t: T; labels: YearLabels; avgWindow: string }) {
  const money = useMoney();
  const Line_ = ({ label, value, hint, rows }: { label: string; value: string; hint?: string; rows?: Array<{ label: string; value: string }> }) => {
    const head = <span className="flex flex-1 items-baseline justify-between gap-3"><span>{label}</span><span className="tabular-nums">{value}</span></span>;
    return (
      <li className="py-1.5 text-sm">
        {rows && rows.length > 0 ? (
          <details>
            <summary className="flex cursor-pointer items-baseline gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{head}</summary>
            <ul className="mt-1 space-y-0.5 border-l border-border pl-3 text-xs text-muted-foreground">{rows.map((r, i) => <li key={i} className="flex justify-between gap-3"><span className="min-w-0 break-words">{r.label}</span><span className="tabular-nums whitespace-nowrap">{r.value}</span></li>)}</ul>
          </details>
        ) : <div className="flex">{head}</div>}
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </li>
    );
  };
  const Block = ({ title, total, children, testId }: { title: string; total: string; children: React.ReactNode; testId: string }) => (
    <section data-testid={testId}>
      <div className="flex items-baseline justify-between gap-3 border-b border-border pb-1 text-sm font-semibold"><h3>{title}</h3><span className="tabular-nums">{total}</span></div>
      <ul>{children}</ul>
    </section>
  );
  const exp = (rows: YearMonth["f"]["rows"]["paid"]) => rows.map((e) => ({ label: `${dm(e.date)} · ${labels.cat(e.category)}`, value: money(e.amount) }));
  return (
    <Dialog open={!!m} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto" data-testid="ym-details">
        {m && (
          <>
            <DialogHeader><DialogTitle className="flex items-center gap-2">{labels.long(m.month)} {m.month.slice(0, 4)} <Tag kind={TAG[m.kind]} t={t} /></DialogTitle></DialogHeader>
            <div className="space-y-4">
              <Block title={t("yIncome")} total={money(m.income.total)} testId="d-income">
                <Line_ label={t("received")} value={money(m.income.received)} rows={m.f.rows.receipts.map((r) => ({ label: `${dm(r.date)} · ${r.label ?? ""}`, value: money(r.kind === "refund" ? -r.amount : r.amount) }))} />
                {m.kind !== "past" && <Line_ label={t("fPending")} value={money(m.income.pending)} rows={meetingRows(m.f.pending.meetings, money)} />}
                {m.kind !== "past" && <Line_ label={t("fFuture")} value={money(m.income.scheduled)} rows={meetingRows(m.f.expectedFuture.meetings, money)} />}
              </Block>
              <Block title={t("yExpenses")} total={money(m.expenses.total)} testId="d-expenses">
                <Line_ label={t("paidExp")} value={money(m.expenses.paid)} rows={exp(m.f.rows.paid)} />
                {m.kind !== "past" && <Line_ label={t("dPlanned")} value={money(m.expenses.planned)} rows={exp(m.f.rows.unpaid)} />}
                {m.kind !== "past" && m.expenses.averaged > 0 && <Line_ label={t("dAvg")} value={money(m.expenses.averaged)} hint={t("dAvgHint", avgWindow)} rows={m.expenses.averagedRows.map((r) => ({ label: labels.cat(r.category), value: money(r.amount) }))} />}
              </Block>
              <Block title={t("fTaxesEst")} total={money(m.taxes.accrued)} testId="d-taxes">
                {m.taxes.lines.map((l) => <Line_ key={l.id} label={l.name} value={money(l.amount)} />)}
                {m.taxes.manual > 0 && <Line_ label={t("dTaxManual")} value={money(m.taxes.manual)} />}
                {m.taxes.lines.length === 0 && m.taxes.manual === 0 && <li className="py-1.5 text-xs text-muted-foreground">{t("fTaxNone")}</li>}
                {m.taxes.due.map((d) => <li key={d.id} className="py-1 text-xs text-muted-foreground" data-testid="d-due">{t("dTaxDue", money(d.amount), `${d.name}, ${d.period.replace("-", " ")}`)}</li>)}
              </Block>
              <div className="flex items-baseline justify-between gap-3 rounded-lg bg-muted/60 px-3 py-2 text-sm font-semibold" data-testid="d-net"><span>{t("yNet")}</span><span className={cn("tabular-nums", m.net > 0 && "text-success", m.net < 0 && "text-destructive")}>{money(m.net, true)}</span></div>
              <p className="text-sm text-muted-foreground" data-testid="d-meetings">{t("yMeetings")}: {[m.kind !== "future" && t("dCompleted", m.meetings.completed), m.kind !== "past" && t("dScheduled", m.meetings.scheduled)].filter(Boolean).join(" · ")}</p>
              {(m.stillUnpaid > 0 || m.expenses.unpaidPast > 0 || m.partlyPaid.count > 0) && (
                <ul className="space-y-1 text-xs text-muted-foreground" data-testid="d-notes">
                  {m.stillUnpaid > 0 && <li>{t("dStillUnpaid", money(m.stillUnpaid))}</li>}
                  {m.expenses.unpaidPast > 0 && <li>{t("dUnpaidPast", money(m.expenses.unpaidPast))}</li>}
                  {m.partlyPaid.count > 0 && <li>{t("dPartly", m.partlyPaid.count, money(m.partlyPaid.amount))}</li>}
                </ul>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ── Costs: year charts with explanations ────────────────────────── */
export interface CostChartText { dynamics: string; occupancy: string; pressure: string; lowest: string; highest: string; range: string; level: (p: NonNullable<CostYear["pressure"]>) => string }

export function CostYearCharts({ cy, year, curve, capacity, t, labels, text }: {
  cy: CostYear; year: number; curve: Array<{ occupancy: number; cost: number }>; capacity: number; t: T; labels: YearLabels; text: CostChartText;
}) {
  const money = useMoney();
  const dyn = cy.rows.map((r) => ({ name: labels.short(r.month), all: r.all, per: r.perMeeting }));
  const withCost = cy.rows.filter((r) => r.elapsed && r.all > 0);
  const lowest = withCost.length ? withCost.reduce((a, b) => (b.all < a.all ? b : a)) : null;
  const highest = withCost.length ? withCost.reduce((a, b) => (b.all > a.all ? b : a)) : null;
  const per = cy.rows.map((r) => r.perMeeting).filter((x): x is number => x !== null);
  const hasCosts = cy.rows.some((r) => r.all > 0);
  const Fact = ({ label, sub, value }: { label: string; sub?: string; value: string }) => (
    <div className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 text-muted-foreground">{label}{sub && <span className="text-foreground"> · {sub}</span>}</span><span className="shrink-0 font-semibold tabular-nums">{value}</span></div>
  );
  return (
    <div className="space-y-3" data-testid="cost-year">
      <h2 className="pt-1 text-base font-semibold">{t("cyTitle", year)}</h2>
      <div className="grid gap-3 lg:grid-cols-3">
        <section className={cn(panel, "lg:col-span-2")} data-testid="cy-dynamics">
          <h3 className="text-sm font-semibold">{text.dynamics}</h3>
          {!hasCosts ? <p className="mt-3 text-sm text-muted-foreground">{t("covMissing")}</p> : (
            <>
              <div className="mt-2 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={dyn} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="name" tick={tick} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left" width={52} tick={tick} axisLine={false} tickLine={false} tickFormatter={(v) => money(Number(v))} />
                    <YAxis yAxisId="right" width={48} orientation="right" tick={tick} axisLine={false} tickLine={false} tickFormatter={(v) => money(Number(v))} />
                    <Tooltip contentStyle={tip} formatter={(v: number, n: string) => [money(Number(v)), n]} />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Bar yAxisId="left" dataKey="all" name={t("cyAll")} fill="hsl(var(--foreground) / 0.8)" radius={[4, 4, 0, 0]} barSize={18} isAnimationActive={false} />
                    <Line yAxisId="right" type="monotone" dataKey="per" name={t("cyPer")} stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5" data-testid="cy-facts">
                  <Fact label={text.lowest} sub={lowest ? labels.long(lowest.month) : undefined} value={lowest ? money(lowest.all) : "—"} />
                  <Fact label={text.highest} sub={highest ? labels.long(highest.month) : undefined} value={highest ? money(highest.all) : "—"} />
                  <Fact label={text.range} value={per.length ? `${money(Math.min(...per))} – ${money(Math.max(...per))}` : "—"} />
                </div>
                <ChartHelp title={t("hTitle")} rows={[[t("hAxisX"), t("dynX", year)], [t("hAxisL"), t("dynL")], [t("hAxisR"), t("dynR")], [t("hRead"), t("dynRead")], [t("hLimit"), t("dynLimit")]]} />
              </div>
            </>
          )}
        </section>

        <section className={cn(panel, "flex flex-col")} data-testid="cy-pressure">
          <h3 className="text-sm font-semibold">{text.pressure}</h3>
          {cy.costShare === null || cy.pressure === null ? <p className="mt-3 text-sm text-muted-foreground">{t("prNone")}</p> : (
            <div className="mt-1 flex flex-col items-center gap-1">
              <Gauge value={Math.min(cy.costShare, 100)} />
              <p className={cn("text-xl font-bold", cy.pressure === "low" || cy.pressure === "moderate" ? "text-primary" : "text-destructive")} data-testid="cy-level">{text.level(cy.pressure)}</p>
              <p className="text-center text-sm" data-testid="cy-share">{t("prLine", money(cy.costs), Math.round(cy.costShare), money(cy.received))}</p>
            </div>
          )}
          <div className="mt-3"><ChartHelp title={t("hTitle")} rows={[[t("hRead"), t("prRead")], [t("hLimit"), t("prLimit")]]} /></div>
        </section>
      </div>

      <section className={panel} data-testid="cy-occupancy">
        <h3 className="text-sm font-semibold">{text.occupancy}</h3>
        {curve.length === 0 || !hasCosts ? <p className="mt-3 text-sm text-muted-foreground">{t("occNone")}</p> : (
          <div className="mt-2 grid gap-3 lg:grid-cols-2">
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={curve.map((c) => ({ name: `${c.occupancy}%`, cost: c.cost }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="name" tick={tick} axisLine={false} tickLine={false} />
                  <YAxis width={52} tick={tick} axisLine={false} tickLine={false} tickFormatter={(v) => money(Number(v))} />
                  <Tooltip contentStyle={tip} formatter={(v: number, n: string) => [money(Number(v)), n]} />
                  <Line type="monotone" dataKey="cost" name={t("occY")} stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <ChartHelp title={t("hTitle")} rows={[
              [t("hAxisX"), t("occX", capacity)], [t("hAxisY"), t("occY")],
              [t("hLine"), t("occLine", money(cy.fixedPerMonth), money(cy.variablePerMeeting ?? 0))],
              [t("hRead"), t("occRead")], [t("hLimit"), t("occLimit", cy.elapsedMonths)],
            ]} />
          </div>
        )}
      </section>
    </div>
  );
}

/** Semi-circular gauge, 0–100: share of received money that costs take. */
function Gauge({ value }: { value: number }) {
  const angle = -90 + (Math.max(0, Math.min(100, value)) / 100) * 180;
  const r = 70, cx = 100, cy = 90;
  const p = (pct: number) => { const a = (-180 + (pct / 100) * 180) * (Math.PI / 180); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const arc = (from: number, to: number, color: string) => { const [x1, y1] = p(from); const [x2, y2] = p(to); return <path d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`} stroke={color} strokeWidth={14} fill="none" />; };
  return (
    <svg viewBox="0 0 200 110" className="w-[190px] max-w-full" aria-hidden>
      {arc(0, 39, "hsl(var(--success))")}{arc(40, 59, "hsl(var(--warning))")}{arc(60, 79, "hsl(var(--primary))")}{arc(80, 100, "hsl(var(--destructive))")}
      <g transform={`rotate(${angle} ${cx} ${cy})`}><line x1={cx} y1={cy} x2={cx} y2={cy - r + 8} stroke="hsl(var(--foreground))" strokeWidth={3} strokeLinecap="round" /></g>
      <circle cx={cx} cy={cy} r={5} fill="hsl(var(--foreground))" />
    </svg>
  );
}
