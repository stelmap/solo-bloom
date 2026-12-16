/**
 * FIN-UX-01 presentational sections shared by the real finance pages and the
 * preview mockups. No data hook and no backend client here: every figure
 * arrives as a MonthFigures value computed by src/lib/finUx.ts.
 */
import { createContext, useContext } from "react";
import { Check, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { MonthFigures } from "@/lib/finUx";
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

export function Coverage({ f, t, onAddExpenses }: { f: MonthFigures; t: T; onAddExpenses?: () => void }) {
  const money = useMoney();
  const c = f.coverage;
  if (c.state === "missing" || c.state === "no_expenses") {
    return (
      <section className={card} data-testid="coverage" data-state={c.state}>
        <h2 className="text-base font-semibold">{t("covTitle")}</h2>
        <p className="mt-3 text-lg font-semibold">{t(c.state === "missing" ? "covMissing" : "covNoExp")}</p>
        {c.state === "missing" && <p className="mt-1 text-sm text-muted-foreground">{t("covMissingHint")}</p>}
        <p className="mt-2 text-sm text-muted-foreground">{t("received")}: <span className="font-medium text-foreground">{money(f.received)}</span></p>
        {c.state === "missing" && <Button size="sm" className="mt-3" data-testid="add-expenses" onClick={onAddExpenses}>{t("addExpenses")}</Button>}
      </section>
    );
  }
  const done = c.state === "covered";
  return (
    <section className={card} data-testid="coverage" data-state={c.state}>
      <div className="flex items-center gap-1.5"><h2 className="text-base font-semibold">{t("covTitle")}</h2><How text={t("hCov")} label={t("how")} /></div>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-lg font-semibold sm:text-xl">{t("covLine", money(f.received), money(f.totalExpenses))}</p>
        <p className={cn("text-2xl font-bold", done ? "text-success" : "text-foreground")} data-testid="coverage-pct">{c.pct}%</p>
      </div>
      <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.pct ?? 0} aria-label={t("covTitle")}>
        <div className={cn("h-full rounded-full", done ? "bg-success" : "bg-primary")} style={{ width: `${c.pct}%` }} />
      </div>
      {done ? (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-success"><Check className="h-4 w-4" />{t("covDone")}</p>
      ) : (
        <ul className="mt-3 space-y-1 text-sm">
          <li className="font-medium">{t("covLeft", money(c.remaining ?? 0))}</li>
          {c.pending > 0 && <li className="text-muted-foreground">{t("covPending", money(c.pending), f.pending.meetings.length)}</li>}
          {c.pending > 0 && <li className="text-muted-foreground">{t("covAfter", money(c.remainingAfterPending ?? 0))}</li>}
        </ul>
      )}
    </section>
  );
}

/* ── 2 · Forecast ────────────────────────────────────────────────── */
export function Forecast({ f, t, open, taxes }: { f: MonthFigures; t: T; open: (d: Drill) => void; taxes: number | null }) {
  const money = useMoney();
  const after = taxes === null ? null : Math.round((f.forecast - taxes) * 100) / 100;
  const lines: Array<{ k: string; label: string; value: number; sign: "+" | "−" | ""; hint?: string; drill?: Drill }> = [
    { k: "actual", label: t("fActual"), value: f.difference, sign: "", hint: `${t("received")} ${money(f.received)} − ${t("paidExp").toLowerCase()} ${money(f.paidExpenses)}` },
    { k: "pending", label: t("fPending"), value: f.pending.amount, sign: "+", drill: { title: t("fPending"), rows: meetingRows(f.pending.meetings, money), total: money(f.pending.amount) } },
    { k: "future", label: t("fFuture"), value: f.expectedFuture.amount, sign: "+", hint: f.expectedFuture.amount === 0 ? t("fNoFuture") : undefined, drill: { title: t("fFuture"), rows: meetingRows(f.expectedFuture.meetings, money), total: money(f.expectedFuture.amount) } },
    { k: "unpaid", label: t("fUnpaid"), value: f.unpaidExpenses, sign: "−", drill: { title: t("fUnpaid"), rows: f.rows.unpaid.map((e) => ({ label: `${e.date.slice(8)}.${e.date.slice(5, 7)} · ${catName(t, e.category)}`, value: money(e.amount) })), total: money(f.unpaidExpenses) } },
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <section className={card} data-testid="forecast">
        <h2 className="text-base font-semibold">{t("fTitle")}</h2>
        <ul className="mt-3 divide-y divide-border">
          {lines.map((l) => (
            <li key={l.k} className="flex items-center justify-between gap-3 py-3" data-testid={`f-${l.k}`}>
              <div className="min-w-0"><p className="text-sm font-medium">{l.label}</p>{l.hint && <p className="text-xs text-muted-foreground">{l.hint}</p>}</div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-base font-semibold tabular-nums">{l.sign ? `${l.sign} ${money(l.value)}` : money(l.value, true)}</span>
                {l.drill && l.drill.rows.length > 0 && <Button variant="ghost" size="sm" className="h-7 px-2 text-primary" onClick={() => open(l.drill!)}>{t("details")}</Button>}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-1 flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-4 py-3">
          <p className="font-semibold">{t("fResult")}</p>
          <p className={cn("text-2xl font-bold tabular-nums", f.forecast >= 0 ? "text-success" : "text-destructive")} data-testid="forecast-result">{money(f.forecast, true)}</p>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{t("fPrepay")}</p>
      </section>
      <section className={card} data-testid="taxes">
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-sm font-medium">{t("fTaxes")}</p><p className="text-xs text-muted-foreground">{taxes === null ? t("fTaxNone") : t("fTaxNote")}</p></div>
          <p className="text-base font-semibold tabular-nums" data-testid="tax-amount">{taxes === null ? "—" : `− ${money(taxes)}`}</p>
        </div>
        {after !== null && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-muted/60 px-4 py-3">
            <p className="font-semibold">{t("fAfter")}</p>
            <p className={cn("text-2xl font-bold tabular-nums", after >= 0 ? "text-success" : "text-destructive")} data-testid="forecast-after-tax">{money(after, true)}</p>
          </div>
        )}
      </section>
    </div>
  );
}

/* ── 3 · Costs ───────────────────────────────────────────────────── */
export function Costs({ f, t, groupMeetings }: { f: MonthFigures; t: T; groupMeetings?: number }) {
  const money = useMoney();
  const max = Math.max(1, ...f.categories.map((c) => c.paid + c.unpaid));
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Kpi testId="c-paid" label={t("paid")} value={money(f.paidExpenses)} how={t("hPaid")} howLabel={t("how")} />
        <Kpi testId="c-unpaid" label={t("unpaid")} value={money(f.unpaidExpenses)} howLabel={t("how")} />
      </div>
      <section className={card} data-testid="c-avg">
        <p className="text-sm text-muted-foreground">{t("cAvg")}</p>
        {f.costPerMeeting === null ? <p className="mt-1 text-lg font-semibold">{t("cNoMeet")}</p> : (
          <>
            <p className="mt-1 text-2xl font-bold">{money(f.costPerMeeting)}</p>
            <p className="text-sm text-muted-foreground">{t("cFormula", money(f.paidExpenses), f.completedMeetings)}</p>
            <p className="mt-2 text-xs text-muted-foreground" data-testid="c-group">{groupMeetings === undefined ? t("cGroup", f.groupAttendances) : t("cGroupPlain", groupMeetings)}</p>
          </>
        )}
      </section>
      <section className={card} data-testid="c-cats">
        <h2 className="text-base font-semibold">{t("cCats")}</h2>
        {f.categories.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("covMissing")}</p> : (
          <ul className="mt-3 space-y-3">
            {f.categories.map((c) => (
              <li key={c.category} className="text-sm">
                <div className="flex justify-between gap-2"><span className="font-medium">{catName(t, c.category)}</span>
                  <span className="tabular-nums">{money(c.paid + c.unpaid)} <span className="text-muted-foreground">· {c.paid > 0 && c.unpaid > 0 ? `${t("paid")} ${money(c.paid)} · ${t("unpaid")} ${money(c.unpaid)}` : c.paid > 0 ? t("paid") : t("unpaid")}</span></span></div>
                <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-muted">
                  <div className="bg-foreground/75" style={{ width: `${(c.paid / max) * 100}%` }} />
                  <div className="bg-primary/50" style={{ width: `${(c.unpaid / max) * 100}%` }} />
                </div>
              </li>
            ))}
            <li className="flex justify-between border-t border-border pt-3 text-sm font-semibold"><span>{t("total")}</span><span className="tabular-nums">{money(f.totalExpenses)}</span></li>
          </ul>
        )}
      </section>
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
