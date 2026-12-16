/**
 * ENG-01 preview states. Fictional figures only: this file imports no data hook and no backend
 * client, so it cannot read or write practice data. Preview hosts and localhost only.
 */
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Sparkles, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Coverage, finCard, type T } from "@/components/finance/FinUxViews";
import { achievementTitle, AchievementsDialog, AchievementsList, CelebrationDialog } from "@/components/growth/AchievementsPanel";
import { FX_LANGS, fx, type FxLang } from "@/i18n/finUxText";
import { gx, monthLabel } from "@/i18n/growthText";
import { monthFigures, type MonthFigures } from "@/lib/finUx";
import { catalog, greetingAchievement, type GrowthFacts } from "@/lib/growth";
import NotFound from "@/pages/NotFound";
import { isMockupHost } from "../finux/mockupHost";

const MONTH = "2026-12"; const TODAY = "2026-12-16";
/** €600 of entered expenses; `received` is the only thing that changes between the cards. */
export function demoFigures(received: number | null): MonthFigures {
  return monthFigures({
    month: MONTH, asOf: TODAY, currency: "EUR",
    receipts: received ? [{ id: "r", date: "2026-12-10", amount: received, currency: "EUR", kind: "receipt" }] : [],
    expenses: received === null ? [] : [{ id: "e1", date: "2026-12-01", amount: 450, currency: "EUR", paid: true, category: "rent" }, { id: "e2", date: "2026-12-20", amount: 150, currency: "EUR", paid: false, category: "training" }],
    meetings: [{ id: "m", date: "2026-12-15", currency: "EUR", price: 120, paid: 0, status: "completed", kind: "individual", label: "Client A" }],
  });
}
export const DEMO_FACTS: GrowthFacts = {
  today: TODAY, firstPaymentDate: "2026-03-04",
  clientDates: Array.from({ length: 14 }, (_, i) => `2026-${String(3 + Math.floor(i / 2)).padStart(2, "0")}-1${i % 2}`),
  meetingDates: Array.from({ length: 137 }, (_, i) => `2026-${String(3 + Math.floor(i / 15)).padStart(2, "0")}-${String(1 + (i % 15)).padStart(2, "0")}`),
  firstGroupDate: "2026-09-12",
  months: [
    { month: "2026-07", received: 900, covered: false, complete: true }, { month: "2026-08", received: 1100, covered: false, complete: true },
    { month: "2026-09", received: 1300, covered: true, complete: true }, { month: "2026-10", received: 1250, covered: true, complete: true },
    { month: "2026-11", received: 1700, covered: true, complete: true }, { month: "2026-12", received: 600, covered: true, complete: false },
  ],
  published: true, publishedOn: "2026-10-02", visitors: null, firstVisitDay: null, profileNewClients: 0, onlineBookers: 4, goalMonths: null,
};
const EMPTY_FACTS: GrowthFacts = { today: TODAY, firstPaymentDate: null, clientDates: [], meetingDates: [], firstGroupDate: null, months: [{ month: MONTH, received: 0, covered: false, complete: false }], published: false, publishedOn: null, visitors: null, firstVisitDay: null, profileNewClients: null, onlineBookers: null, goalMonths: null };
const STATES: Array<[string, number | null]> = [["0", 0], ["50", 300], ["90", 540], ["100", 600], ["125", 750], ["200", 1200], ["empty", null]];

export default function GrowthMockups() {
  const [sp, setSp] = useSearchParams();
  const [dialog, setDialog] = useState(false);
  const [major, setMajor] = useState(false);
  const [on, setOn] = useState(true);
  if (!isMockupHost(window.location.hostname)) return <NotFound />;
  const lang = ((FX_LANGS as readonly string[]).includes(sp.get("lang") ?? "") ? sp.get("lang") : "uk") as FxLang;
  const t: T = (k, ...a) => fx(lang, k, ...a);
  const items = catalog(DEMO_FACTS); const none = catalog(EMPTY_FACTS);
  const greet = greetingAchievement(items, { v: 1, base: "2026-06-01", got: { "break_even:2026-12": TODAY } }, TODAY);
  return (
    <div className="min-h-screen bg-background p-4 sm:p-6" data-testid="growth-mockups">
      <div className="mx-auto max-w-3xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-bold">ENG-01 · preview states · fictional data</h1>
          <select aria-label="Language" className="rounded-md border border-border bg-card px-2 py-1 text-sm" value={lang} data-testid="mock-lang"
            onChange={(e) => setSp((p) => { const n = new URLSearchParams(p); n.set("lang", e.target.value); return n; }, { replace: true })}>{FX_LANGS.map((l) => <option key={l}>{l}</option>)}</select>
        </header>
        {STATES.map(([name, received]) => <div key={name} data-testid={`state-${name}`}><Coverage f={demoFigures(received)} t={t} /></div>)}
        <section className={finCard} data-testid="mock-greeting">
          <p className="text-xl font-bold">Добрий день, Олено! <span aria-hidden="true">👋</span></p>
          <p className="mt-1 text-base text-foreground/80">{greet?.kind === "covered" ? gx(lang, "gCovered") : ""}</p>
          <p className="mt-1 text-base text-foreground/80">{gx(lang, "gRecent", achievementTitle(lang, items.find((a) => a.id === "clients_10")!))}</p>
        </section>
        <section className={finCard} data-testid="mock-history"><h2 className="mb-3 flex items-center gap-2 text-base font-semibold"><Trophy className="h-5 w-5 text-primary" aria-hidden="true" />{gx(lang, "title")}</h2><AchievementsList lang={lang} items={items} /></section>
        <section className={finCard} data-testid="mock-history-empty"><h2 className="mb-3 text-base font-semibold">{gx(lang, "title")}</h2><AchievementsList lang={lang} items={none} /></section>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" data-testid="mock-toast" onClick={() => toast(gx(lang, "mPayment"), { icon: <Sparkles className="h-4 w-4 text-primary" />, duration: 60000 })}>Micro toast</Button>
          <Button variant="outline" data-testid="mock-notice" onClick={() => toast(gx(lang, "newOne"), { description: achievementTitle(lang, items.find((a) => a.id === "meetings_100")!), icon: <Trophy className="h-4 w-4 text-primary" />, duration: 60000, action: { label: gx(lang, "view"), onClick: () => setDialog(true) } })}>Achievement notice</Button>
          <Button data-testid="mock-major" onClick={() => setMajor(true)}>Major celebration</Button>
          <Button variant="outline" data-testid="mock-dialog" onClick={() => setDialog(true)}>{gx(lang, "title")}</Button>
        </div>
      </div>
      <AchievementsDialog open={dialog} onClose={() => setDialog(false)} lang={lang} items={items} on={on} onToggle={setOn} />
      <CelebrationDialog open={major} onClose={() => setMajor(false)} lang={lang} title={gx(lang, "cCoveredTitle")} body={gx(lang, "cCoveredBody", monthLabel(lang, MONTH))} />
    </div>
  );
}
