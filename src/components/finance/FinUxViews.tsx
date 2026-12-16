/**
 * FIN-UX-01 presentational sections shared by the real finance pages and the
 * preview mockups. No data hook and no backend client here: every figure
 * arrives as a MonthFigures value computed by src/lib/finUx.ts.
 */
import { createContext, useContext } from "react";
import { Flag, Info, Sparkles, Sprout, Star, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { MonthFigures } from "@/lib/finUx";
import { breakEvenView, type BreakEvenView } from "@/lib/growth";
import { fxHas, type FxKey } from "@/i18n/finUxText";

export type T = (k: FxKey, ...a: Array<string | number>) => string;
export type Money = (n: number, sign?: boolean) => string;
export interface Drill { title: string; rows: Array<{ label: string; value: string }>; total?: string }

export const makeMoney = (symbol: string, locale = "en-GB"): Money => (n, sign = false) =>
  `${n < 0 ? "−" : sign && n > 0 ? "+" : ""}${symbol}${Math.abs(n).toLocaleString(locale, { maximumFractionDigits: 2 })}`;
export const defaultMoney = makeMoney("€");
const MoneyContext = createContext<Money>(defaultMoney);
export const MoneyProvider = MoneyContext.Provider;
export const useMoney = () => useContext(MoneyContext);
export const finCard = "rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-sm";
const card = finCard;

export function How({ text, label }: { text: string; label: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={label} className="rounded-full p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Info className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 text-sm"><p className="mb-1 font-medium">{label}</p><p className="text-muted-foreground">{text}</p></PopoverContent>
    </Popover>
  );
}

export function Kpi({ label, value, note, how, howLabel, onOpen, tone, testId }: { label: string; value: string; note?: string; how?: string; howLabel: string; onOpen?: () => void; tone?: "good" | "bad"; testId?: string }) {
  return (
    <div className={cn(card, "flex flex-col gap-1")} data-testid={testId}>
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground">{label}{how && <How text={how} label={howLabel} />}</div>
      <button type="button" disabled={!onOpen} onClick={onOpen} className={cn("w-fit text-left text-2xl font-bold tracking-tight", tone === "good" && "text-success", tone === "bad" && "text-destructive", onOpen && "hover:underline")}>{value}</button>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

export const meetingRows = (ms: MonthFigures["pending"]["meetings"], money: Money) => ms.map((m) => ({ label: `${m.date.slice(8)}.${m.date.slice(5, 7)} · ${m.label ?? ""}`, value: money(m.price - m.paid) }));
export const catName = (t: T, c: string) => (fxHas(`cat_${c}`) ? t(`cat_${c}` as FxKey) : c);

/* ── Break-even card (ENG-01): display only, figures come from MonthFigures unchanged ── */
const STEP_ICONS: Record<number, typeof Trophy> = { 25: Sprout, 50: Flag, 75: Star, 100: Trophy, 150: Sparkles };
const ARC = "M 20 104 A 80 80 0 0 1 180 104";

/** Semicircular progress: only money actually received fills it, and it stops at 100 even when the figure is higher. */
function Gauge({ v, t }: { v: BreakEvenView; t: T }) {
  const empty = v.pct === null;
  return (
    <div className="w-full shrink-0 rounded-2xl bg-secondary p-4 text-secondary-foreground sm:w-60" data-testid="cov-gauge">
      <div className="relative mx-auto w-full max-w-[220px]" role={empty ? "img" : "progressbar"} aria-label={t("covTitle")}
        aria-valuemin={empty ? undefined : 0} aria-valuemax={empty ? undefined : 100} aria-valuenow={empty ? undefined : v.arc} aria-valuetext={empty ? undefined : t("beArc", v.pct ?? 0)}>
        <svg viewBox="0 0 200 116" className="block w-full" aria-hidden="true">
          <defs><linearGradient id="cov-arc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="hsl(var(--primary-border))" /><stop offset="1" stopColor="hsl(var(--primary))" /></linearGradient></defs>
          <path d={ARC} fill="none" strokeWidth="16" strokeLinecap="round" stroke={`hsl(var(--secondary-foreground) / ${empty ? 0.07 : 0.14})`} />
          {!empty && v.arc > 0 && <path d={ARC} fill="none" strokeWidth="16" strokeLinecap="round" stroke="url(#cov-arc)" pathLength={100} strokeDasharray={`${v.arc} 100`} className="transition-[stroke-dasharray] duration-700 motion-reduce:transition-none" />}
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center">
          {v.covered && <Trophy className="mb-0.5 h-5 w-5 text-primary" aria-hidden="true" data-testid="cov-trophy" />}
          {empty ? <span className="text-3xl font-semibold opacity-60">—</span>
            : <span className="text-3xl font-bold leading-none tabular-nums sm:text-4xl" data-testid="coverage-pct">{v.pct}%</span>}
        </div>
      </div>
      {!empty && <p className="mt-1.5 text-center text-xs opacity-80">{t("beOf")}</p>}
      {!empty && (
        <ul className="mt-3 flex items-start justify-between gap-1" aria-label={t("beSteps")} data-testid="cov-steps">
          {v.milestones.map((m) => { const Icon = STEP_ICONS[m.at]; return (
            <li key={m.at} className="flex flex-col items-center gap-1" data-reached={m.reached}>
              <span className={cn("flex h-7 w-7 items-center justify-center rounded-full", m.reached ? "bg-primary text-primary-foreground" : "bg-secondary-foreground/10 text-secondary-foreground/50")}><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>
              <span className={cn("text-[11px] tabular-nums", m.reached ? "font-semibold" : "opacity-60")} aria-hidden="true">{m.at}%</span>
              <span className="sr-only">{t(m.reached ? "beStepOn" : "beStepOff", m.at)}</span>
            </li>
          ); })}
        </ul>
      )}
    </div>
  );
}

/** `calm` hides the praise line (the owner switched celebrations off); figures stay. */
export function Coverage({ f, t, onAddExpenses, calm }: { f: MonthFigures; t: T; onAddExpenses?: () => void; calm?: boolean }) {
  const money = useMoney();
  const c = f.coverage;
  const v = breakEvenView(f);
  const Fig = ({ label, value, strong, tone, testId }: { label: string; value: string; strong?: boolean; tone?: "good"; testId?: string }) => (
    <div className="min-w-0" data-testid={testId}>
      <dt className="text-xs leading-snug text-muted-foreground">{label}</dt>
      <dd className={cn("tabular-nums", strong ? "text-lg font-bold" : "text-base font-semibold", tone === "good" && "text-success")}>{value}</dd>
    </div>
  );
  if (v.state !== "progress") {
    const missing = v.state === "missing";
    return (
      <section className={card} data-testid="coverage" data-state={c.state}>
        <h2 className="text-base font-semibold">{t("covTitle")}</h2>
        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <Gauge v={v} t={t} />
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold">{t(missing ? "covMissing" : "covNoExp")}</p>
            {missing && <p className="mt-0.5 text-sm text-muted-foreground">{t("covMissingHint")}</p>}
            <dl className="mt-2"><Fig label={t("received")} value={money(f.received)} /></dl>
            {missing && <Button size="sm" className="mt-3" data-testid="add-expenses" onClick={onAddExpenses}>{t("addExpenses")}</Button>}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={card} data-testid="coverage" data-state={c.state}>
      <div className="flex items-center gap-1.5"><h2 className="text-base font-semibold">{t("covTitle")}</h2><How text={t("hCov")} label={t("how")} /></div>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <Gauge v={v} t={t} />
        <div className="min-w-0 flex-1">
          {!calm && v.praise && <p className="text-base font-semibold leading-snug" data-testid="cov-praise" data-praise={v.praise}>{t(v.praise)}</p>}
          <p className={cn("text-sm", calm ? "font-medium sm:text-base" : "mt-1 text-muted-foreground")} data-testid="coverage-line">{t("covLine", money(f.received), money(f.totalExpenses))}</p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
            <Fig label={t("received")} value={money(f.received)} testId="cov-received" />
            <Fig label={t("covExp")} value={money(f.totalExpenses)} testId="cov-expenses" />
            {v.covered ? <Fig strong tone={(v.surplus ?? 0) > 0 ? "good" : undefined} label={t("beSurplus")} value={money(v.surplus ?? 0, true)} testId="cov-surplus" />
              : <Fig strong label={t("covLeftShort")} value={money(v.remaining ?? 0)} testId="cov-left" />}
            {v.pending > 0 && <Fig label={t("covPendShort", f.pending.meetings.length)} value={money(v.pending)} testId="cov-pending" />}
            {!v.covered && v.pending > 0 && <div className="col-span-2 border-t border-border pt-2.5"><Fig label={t("covAfterShort")} value={money(v.remainingAfterPending ?? 0)} testId="cov-after" /></div>}
          </dl>
        </div>
      </div>
    </section>
  );
}

/* ── Compact pieces for the forecast and costs screens (FIN-UX-02) ── */
const pctOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const STRIPES = "repeating-linear-gradient(135deg, hsl(var(--primary) / 0.55) 0 6px, hsl(var(--primary) / 0.22) 6px 12px)";
const panel = "rounded-xl border border-border bg-card p-3.5 sm:p-4 shadow-sm";

function Tag({ kind, t }: { kind: "actual" | "forecast"; t: T }) {
  return (
    <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", kind === "actual" ? "bg-foreground/10 text-foreground" : "border border-dashed border-primary/60 text-primary")} data-kind={kind}>
      {t(kind === "actual" ? "tagActual" : "tagForecast")}
    </span>
  );
}

function Stat({ label, value, sub, tag, t, tone, testId, valueTestId }: { label: string; value: string; sub?: string; tag?: "actual" | "forecast"; t: T; tone?: "good" | "bad"; testId?: string; valueTestId?: string }) {
  return (
    <div className={cn(panel, "min-w-0")} data-testid={testId}>
      <div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-muted-foreground">{label}</p>{tag && <Tag kind={tag} t={t} />}</div>
      <p className={cn("mt-1 text-xl font-bold tabular-nums tracking-tight sm:text-2xl", tone === "good" && "text-success", tone === "bad" && "text-destructive")} data-testid={valueTestId}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

/* ── 2 · Forecast ────────────────────────────────────────────────── */
export function Forecast({ f, t, open, taxes, catLabel }: { f: MonthFigures; t: T; open: (d: Drill) => void; taxes: number | null; catLabel?: (c: string) => string }) {
  const money = useMoney();
  const cat = catLabel ?? ((c: string) => catName(t, c));
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const gross = r2(f.received + f.pending.amount + f.expectedFuture.amount);
  const after = taxes === null ? null : r2(f.forecast - taxes);
  const tone = (n: number) => (n >= 0 ? "good" as const : "bad" as const);
  const parts: Array<{ k: string; label: string; value: number; kind: "actual" | "forecast"; bar: string; style?: React.CSSProperties; drill?: Drill }> = [
    { k: "received", label: t("received"), value: f.received, kind: "actual", bar: "bg-foreground/85",
      drill: { title: t("received"), rows: f.rows.receipts.map((x) => ({ label: `${x.date.slice(8)}.${x.date.slice(5, 7)} · ${x.label ?? ""}`, value: money(x.kind === "refund" ? -x.amount : x.amount) })), total: money(f.received) } },
    { k: "pending", label: t("fPending"), value: f.pending.amount, kind: "forecast", bar: "bg-primary",
      drill: { title: t("fPending"), rows: meetingRows(f.pending.meetings, money), total: money(f.pending.amount) } },
    { k: "future", label: t("fFuture"), value: f.expectedFuture.amount, kind: "forecast", bar: "", style: { backgroundImage: STRIPES },
      drill: { title: t("fFuture"), rows: meetingRows(f.expectedFuture.meetings, money), total: money(f.expectedFuture.amount) } },
  ];
  const unpaidDrill: Drill = { title: t("fUnpaid"), rows: f.rows.unpaid.map((e) => ({ label: `${e.date.slice(8)}.${e.date.slice(5, 7)} · ${cat(e.category)}`, value: money(e.amount) })), total: money(f.unpaidExpenses) };
  const paidDrill: Drill = { title: t("paidExp"), rows: f.rows.paid.map((e) => ({ label: `${e.date.slice(8)}.${e.date.slice(5, 7)} · ${cat(e.category)}`, value: money(e.amount) })), total: money(f.paidExpenses) };
  const Row = ({ sign, label, hint, value, strong, testId, valueTestId, action }: { sign: "" | "−" | "="; label: string; hint?: string; value: string; strong?: boolean; testId?: string; valueTestId?: string; action?: React.ReactNode }) => (
    <li className={cn("flex items-center justify-between gap-3 py-2", strong && "rounded-lg bg-muted/60 px-3 font-semibold")} data-testid={testId}>
      <div className="flex min-w-0 items-baseline gap-2"><span className="w-3 shrink-0 text-center text-muted-foreground" aria-hidden>{sign}</span>
        <div className="min-w-0"><p className="text-sm">{label}</p>{hint && <p className="text-xs font-normal text-muted-foreground">{hint}</p>}</div></div>
      <div className="flex shrink-0 items-center gap-1"><span className="text-sm tabular-nums sm:text-base" data-testid={valueTestId}>{value}</span>{action}</div>
    </li>
  );
  const detail = (d: Drill) => d.rows.length > 0 && <Button variant="ghost" size="sm" className="h-6 px-1.5 text-xs text-primary" onClick={() => open(d)}>{t("details")}</Button>;
  return (
    <div className="space-y-3" data-testid="forecast">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat testId="f-actual" t={t} tag="actual" label={t("fActualKpi")} value={money(f.difference, true)} tone={tone(f.difference)} sub={t("fActualSub", money(f.received), money(f.paidExpenses))} />
        <Stat testId="f-before" valueTestId="forecast-result" t={t} tag="forecast" label={t("fResult")} value={money(f.forecast, true)} tone={tone(f.forecast)} />
        {after !== null
          ? <Stat testId="f-after" valueTestId="forecast-after-tax" t={t} tag="forecast" label={t("fAfter")} value={money(after, true)} tone={tone(after)} sub={`${t("fTaxesEst")}: ${money(taxes ?? 0)}`} />
          : <Stat testId="f-after" t={t} label={t("fAfter")} value="—" sub={t("fTaxNone")} />}
      </div>
      <div className="grid gap-3 lg:grid-cols-5">
        <section className={cn(panel, "lg:col-span-3")} data-testid="f-composition">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="text-sm font-semibold">{t("fComp")}</h2>
            <p className="text-sm text-muted-foreground">{t("fGross")}: <span className="font-semibold text-foreground tabular-nums" data-testid="f-gross">{money(gross)}</span></p>
          </div>
          <div className="mt-3 flex h-4 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={parts.map((p) => `${p.label} ${money(p.value)}`).join(", ")} data-testid="f-stack">
            {gross > 0 && parts.map((p) => p.value > 0 && <div key={p.k} className={cn("h-full border-r border-card last:border-r-0", p.bar)} style={{ width: `${(p.value / gross) * 100}%`, ...p.style }} data-part={p.k} />)}
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-3">
            {parts.map((p) => (
              <li key={p.k} className="min-w-0 rounded-lg border border-border/70 p-2.5" data-testid={`f-${p.k}`}>
                <div className="flex items-center gap-1.5"><span className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", p.bar)} style={p.style} aria-hidden /><Tag kind={p.kind} t={t} /></div>
                <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{p.label}</p>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2"><span className="text-base font-semibold tabular-nums">{money(p.value)}</span><span className="text-xs text-muted-foreground tabular-nums">{pctOf(p.value, gross)}%</span></div>
                {p.k === "future" && p.value === 0 ? <p className="text-xs text-muted-foreground">{t("fNoFuture")}</p> : p.drill && detail(p.drill)}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">{t("fPrepay")}</p>
        </section>
        <section className={cn(panel, "lg:col-span-2")} data-testid="f-recon">
          <h2 className="text-sm font-semibold">{t("fRecon")}</h2>
          <ul className="mt-2">
            <Row sign="" label={t("fGross")} value={money(gross)} />
            <Row sign="−" testId="f-unpaid" label={t("fAllExp")} hint={t("fExpSplit", money(f.paidExpenses), money(f.unpaidExpenses))} value={money(f.totalExpenses)} action={detail(f.unpaidExpenses > 0 ? unpaidDrill : paidDrill)} />
            <Row sign="=" strong label={t("fBefore")} value={money(f.forecast, true)} />
            <Row sign="−" testId="taxes" label={t("fTaxesEst")} hint={taxes === null ? t("fTaxNone") : t("fTaxNote")} value={taxes === null ? "—" : money(taxes)} valueTestId="tax-amount" />
            {after !== null && <Row sign="=" strong label={t("fAfterShort")} value={money(after, true)} />}
          </ul>
        </section>
      </div>
    </div>
  );
}

/* ── 3 · Costs ───────────────────────────────────────────────────── */
const CAT_COLORS = ["hsl(var(--foreground) / 0.85)", "hsl(var(--primary))", "hsl(var(--foreground) / 0.5)", "hsl(var(--primary) / 0.55)", "hsl(var(--muted-foreground) / 0.7)", "hsl(var(--primary) / 0.28)", "hsl(var(--foreground) / 0.25)"];

export function Costs({ f, t, groupMeetings, catLabel }: { f: MonthFigures; t: T; groupMeetings?: number; catLabel?: (c: string) => string }) {
  const money = useMoney();
  const cat = catLabel ?? ((c: string) => catName(t, c));
  const total = f.totalExpenses;
  const cats = f.categories.map((c, i) => ({ ...c, sum: Math.round((c.paid + c.unpaid) * 100) / 100, color: CAT_COLORS[Math.min(i, CAT_COLORS.length - 1)] }));
  let acc = 0;
  const stops = cats.map((c) => { const from = acc; acc += total > 0 ? (c.sum / total) * 100 : 0; return `${c.color} ${from}% ${acc}%`; }).join(", ");
  const paidPct = pctOf(f.paidExpenses, total);
  return (
    <div className="space-y-3" data-testid="costs">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat testId="c-total" t={t} label={t("cTotal")} value={money(total)} />
        <Stat testId="c-paid" t={t} label={t("paid")} value={money(f.paidExpenses)} />
        <Stat testId="c-unpaid" t={t} label={t("unpaid")} value={money(f.unpaidExpenses)} />
      </div>
      {total > 0 && (
        <div className={cn(panel, "py-3")} data-testid="c-progress">
          <div className="flex items-baseline justify-between gap-3 text-sm"><span>{t("cProgress", money(f.paidExpenses), money(total))}</span><span className="font-semibold tabular-nums">{paidPct}%</span></div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={paidPct} aria-label={t("paid")}><div className="h-full rounded-full bg-foreground/85" style={{ width: `${paidPct}%` }} /></div>
        </div>
      )}
      <div className="grid gap-3 lg:grid-cols-5">
        <section className={cn(panel, "lg:col-span-3")} data-testid="c-cats">
          <h2 className="text-sm font-semibold">{t("cCats")}</h2>
          {cats.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("covMissing")}</p> : (
            <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <div className="relative h-32 w-32 shrink-0 rounded-full" style={{ background: `conic-gradient(${stops})` }} role="img" aria-label={cats.map((c) => `${cat(c.category)} ${pctOf(c.sum, total)}%`).join(", ")} data-testid="c-donut">
                <div className="absolute inset-[22%] flex flex-col items-center justify-center rounded-full bg-card text-center"><span className="text-[10px] uppercase tracking-wide text-muted-foreground">{t("total")}</span><span className="text-sm font-bold tabular-nums">{money(total)}</span></div>
              </div>
              <ul className="w-full min-w-0 flex-1 space-y-2.5">
                {cats.map((c) => (
                  <li key={c.category} className="text-sm" data-testid="c-cat">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 font-medium"><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: c.color }} aria-hidden /><span className="truncate">{cat(c.category)}</span></span>
                      <span className="shrink-0 tabular-nums">{money(c.sum)} <span className="font-semibold">· {pctOf(c.sum, total)}%</span></span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${total > 0 ? (c.sum / total) * 100 : 0}%`, background: c.color }} /></div>
                    {c.unpaid > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{c.paid > 0 ? `${t("paid")} ${money(c.paid)} · ${t("unpaid")} ${money(c.unpaid)}` : t("unpaid")}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <div className="space-y-3 lg:col-span-2">
          <section className={panel} data-testid="c-avg">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">{t("cAvg")}<How text={t("hPaid")} label={t("how")} /></div>
            {f.costPerMeeting === null ? <p className="mt-1 text-base font-semibold">{t("cNoMeet")}</p> : (
              <>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-2"><span className="text-2xl font-bold tabular-nums">{money(f.costPerMeeting)}</span><span className="text-sm text-muted-foreground">= {t("cFormula", money(f.paidExpenses), f.completedMeetings)}</span></p>
                <p className="mt-1.5 text-xs text-muted-foreground" data-testid="c-group">{groupMeetings === undefined ? t("cGroup", f.groupAttendances) : t("cGroupPlain", groupMeetings)}</p>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}


/** Plain-language legend under a chart: what each axis and line is, how to read it, and its limits. */
export function ChartHelp({ title, rows }: { title: string; rows: Array<[string, string]> }) {
  return (
    <div className="rounded-lg bg-muted/50 p-3" data-testid="chart-help">
      <p className="text-xs font-semibold text-foreground">{title}</p>
      <dl className="mt-1.5 space-y-1.5 text-xs leading-relaxed">
        {rows.map(([k, v]) => <div key={k}><dt className="inline font-medium text-foreground">{k}: </dt><dd className="inline text-muted-foreground">{v}</dd></div>)}
      </dl>
    </div>
  );
}

export function DrillDialog({ drill, onClose, t }: { drill: Drill | null; onClose: () => void; t: T }) {
  return (
    <Dialog open={!!drill} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto" data-testid="drill">
        <DialogHeader><DialogTitle>{drill?.title}</DialogTitle></DialogHeader>
        <ul className="divide-y divide-border text-sm">
          {drill?.rows.map((r, i) => <li key={i} className="flex justify-between gap-3 py-2"><span className="min-w-0 break-words">{r.label}</span><span className="tabular-nums whitespace-nowrap">{r.value}</span></li>)}
          {drill?.total && <li className="flex justify-between gap-3 py-2 font-semibold"><span>{t("total")}</span><span className="tabular-nums">{drill.total}</span></li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
