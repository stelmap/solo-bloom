/**
 * FIN-UX-01 clickable mockups. Fictional data only: this file imports no data
 * hook and no backend client, so it cannot read or write practice data.
 * Reachable only on preview hosts and localhost (see isMockupHost).
 */
import { useMemo, useState, type ReactNode } from "react";
import { NavLink, useParams, useSearchParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check, ChevronDown, ChevronRight, ExternalLink, Info, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import NotFound from "@/pages/NotFound";
import { funnelRates, monthFigures, rate, sourceDistribution, type MonthFigures } from "@/lib/finUx";
import { DEMO_AS_OF, DEMO_MONTH, DEMO_NEW_CLIENTS, DEMO_SOURCES, DEMO_TREND, PUBLIC_STATES, SCENARIOS, demoMonth, demoPublic, type PublicDemo, type PublicState, type Scenario } from "./demoData";
import { FX_LANGS, fx, fxHas, type FxKey, type FxLang } from "./copy";
import { isMockupHost } from "./mockupHost";

const SCREENS = [
  ["overview", "1 · /finances"], ["forecast", "2 · /finances/overview"], ["costs", "3 · /finances/cost-efficiency"],
  ["client-edit", "4 · Client edit"], ["client-new", "4 · Client create"], ["public-page", "6 · Public page analytics"],
] as const;
const LOCALE: Record<FxLang, string> = { uk: "uk-UA", en: "en-GB", ru: "ru-RU", pl: "pl-PL", fr: "fr-FR", de: "de-DE" };

const money = (n: number, sign = false) => `${n < 0 ? "−" : sign && n > 0 ? "+" : ""}€${Math.abs(n).toLocaleString("en-GB", { maximumFractionDigits: 2 })}`;
const card = "rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-sm";

type T = (k: FxKey, ...a: Array<string | number>) => string;
interface Drill { title: string; rows: Array<{ label: string; value: string }>; total?: string }

function How({ text, label }: { text: string; label: string }) {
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

function Kpi({ label, value, note, how, howLabel, onOpen, tone, testId }: { label: string; value: string; note?: string; how?: string; howLabel: string; onOpen?: () => void; tone?: "good" | "bad"; testId?: string }) {
  return (
    <div className={cn(card, "flex flex-col gap-1")} data-testid={testId}>
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground">{label}{how && <How text={how} label={howLabel} />}</div>
      <button type="button" disabled={!onOpen} onClick={onOpen} className={cn("w-fit text-left text-2xl font-bold tracking-tight", tone === "good" && "text-success", tone === "bad" && "text-destructive", onOpen && "hover:underline")}>{value}</button>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

const meetingRows = (ms: MonthFigures["pending"]["meetings"]) => ms.map((m) => ({ label: `${m.date.slice(8)}.${m.date.slice(5, 7)} · ${m.label ?? ""}`, value: money(m.price - m.paid) }));
const catName = (t: T, c: string) => (fxHas(`cat_${c}`) ? t(`cat_${c}` as FxKey) : c);

/* ── 1 · Practice Overview ───────────────────────────────────────── */
function Coverage({ f, t }: { f: MonthFigures; t: T }) {
  const c = f.coverage;
  if (c.state === "missing" || c.state === "no_expenses") {
    return (
      <section className={card} data-testid="coverage" data-state={c.state}>
        <h2 className="text-base font-semibold">{t("covTitle")}</h2>
        <p className="mt-3 text-lg font-semibold">{t(c.state === "missing" ? "covMissing" : "covNoExp")}</p>
        {c.state === "missing" && <p className="mt-1 text-sm text-muted-foreground">{t("covMissingHint")}</p>}
        <p className="mt-2 text-sm text-muted-foreground">{t("received")}: <span className="font-medium text-foreground">{money(f.received)}</span></p>
        {c.state === "missing" && <Button size="sm" className="mt-3">{t("addExpenses")}</Button>}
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

function SourcesCard({ t, clients, link }: { t: T; clients: typeof DEMO_NEW_CLIENTS; link: string }) {
  const d = sourceDistribution(clients, `${DEMO_MONTH}-01`, `${DEMO_MONTH}-31`);
  return (
    <section className={card} data-testid="sources-card">
      <h2 className="text-base font-semibold">{t("srcTitle")}</h2>
      {d.total === 0 ? <p className="mt-3 text-sm text-muted-foreground">{t("srcNone")}</p> : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">{t("srcCount", d.total)}</p>
          <ul className="mt-3 space-y-2">
            {d.rows.map((r) => (
              <li key={r.sourceId ?? "none"} className="text-sm">
                <div className="flex justify-between gap-2"><span className={cn(!r.sourceId && "text-muted-foreground")}>{r.sourceId ? sourceName(t, r.sourceId) : t("unspecified")}</span><span className="tabular-nums">{r.count} · {r.pct}%</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-muted"><div className={cn("h-full rounded-full", r.sourceId ? "bg-primary" : "bg-muted-foreground/40")} style={{ width: `${r.pct}%` }} /></div>
              </li>
            ))}
          </ul>
        </>
      )}
      <NavLink to={link} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">{t("allSources")}<ChevronRight className="h-4 w-4" /></NavLink>
    </section>
  );
}

function PublicCard({ t, p, link }: { t: T; p: PublicDemo; link: string }) {
  const v = (n: number | null) => (n === null ? "—" : String(n));
  return (
    <section className={card} data-testid="public-card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t("pTitle")}</h2>
        <Badge variant={p.published ? "default" : "secondary"}>{t(p.published ? "published" : "notPublished")}</Badge>
      </div>
      {!p.published ? <p className="mt-3 text-sm text-muted-foreground">{t("emUnpub")}</p> : (
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-muted-foreground">{t("visitors")}</dt><dd className="text-xl font-bold">{v(p.page.visitors)}</dd></div>
          <div><dt className="text-muted-foreground">{t("views")}</dt><dd className="text-xl font-bold">{v(p.page.pageViews)}</dd></div>
          <div className="col-span-2"><dt className="text-muted-foreground">{t("booked")}</dt>
            <dd><span className="text-xl font-bold">{v(p.page.confirmedClients)}</span>{p.page.confirmedClients !== null && <span className="ml-2 text-muted-foreground">{t("newVsOld", p.page.newClients ?? 0, p.page.existingClients ?? 0)}</span>}</dd></div>
        </dl>
      )}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
        {p.published && <span className="inline-flex items-center gap-1 text-primary">{t("openPage")}<ExternalLink className="h-3.5 w-3.5" /></span>}
        <NavLink to={link} className="inline-flex items-center gap-1 text-primary hover:underline">{t("detailed")}<ChevronRight className="h-4 w-4" /></NavLink>
      </div>
    </section>
  );
}

function Overview({ f, t, lang, open, qs }: { f: MonthFigures; t: T; lang: FxLang; open: (d: Drill) => void; qs: string }) {
  const trend = DEMO_TREND.map((x) => ({ name: new Date(`${x.m}-15`).toLocaleDateString(LOCALE[lang], { month: "short" }), [t("received")]: x.m === DEMO_MONTH ? f.received : x.received, [t("paid")]: x.m === DEMO_MONTH ? f.paidExpenses : x.paid }));
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Coverage f={f} t={t} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi testId="kpi-received" label={t("received")} value={money(f.received)} how={t("hReceived")} howLabel={t("how")} onOpen={() => open({ title: t("received"), rows: f.rows.receipts.map((r) => ({ label: `${r.date.slice(8)}.${r.date.slice(5, 7)} · ${r.label ?? ""}`, value: money(r.kind === "refund" ? -r.amount : r.amount) })), total: money(f.received) })} />
          <Kpi testId="kpi-paid" label={t("paidExp")} value={money(f.paidExpenses)} how={t("hPaid")} howLabel={t("how")} onOpen={() => open({ title: t("paidExp"), rows: f.rows.paid.map((e) => ({ label: catName(t, e.category), value: money(e.amount) })), total: money(f.paidExpenses) })} />
          <Kpi testId="kpi-diff" label={t("diff")} value={money(f.difference, true)} note={t("diffNote")} how={t("hDiff")} howLabel={t("how")} tone={f.difference >= 0 ? "good" : "bad"} />
        </div>
        <section className={cn(card, "flex flex-wrap items-center justify-between gap-3")} data-testid="unpaid-row">
          {f.pending.amount > 0 ? (
            <>
              <div><p className="text-sm text-muted-foreground">{t("unpaidRow")}</p><p className="text-lg font-semibold">{f.pending.meetings.length} · {money(f.pending.amount)}</p></div>
              <Button variant="outline" size="sm" onClick={() => open({ title: t("unpaidRow"), rows: meetingRows(f.pending.meetings), total: money(f.pending.amount) })}>{t("view")}</Button>
            </>
          ) : <p className="flex items-center gap-1.5 text-sm font-medium text-success"><Check className="h-4 w-4" />{t("unpaidNone")}</p>}
        </section>
        <section className={card}>
          <h2 className="mb-3 text-base font-semibold">{t("trend")}</h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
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
        <SourcesCard t={t} clients={DEMO_NEW_CLIENTS} link={`/mockups/fin-ux-01/client-edit${qs}`} />
        <PublicCard t={t} p={demoPublic("data")} link={`/mockups/fin-ux-01/public-page${qs}`} />
      </div>
    </div>
  );
}

/* ── 2 · Forecast ────────────────────────────────────────────────── */
function Forecast({ f, t, open }: { f: MonthFigures; t: T; open: (d: Drill) => void }) {
  const lines: Array<{ k: string; label: string; value: number; sign: "+" | "−" | ""; hint?: string; drill?: Drill }> = [
    { k: "actual", label: t("fActual"), value: f.difference, sign: "", hint: `${t("received")} ${money(f.received)} − ${t("paidExp").toLowerCase()} ${money(f.paidExpenses)}` },
    { k: "pending", label: t("fPending"), value: f.pending.amount, sign: "+", drill: { title: t("fPending"), rows: meetingRows(f.pending.meetings), total: money(f.pending.amount) } },
    { k: "future", label: t("fFuture"), value: f.expectedFuture.amount, sign: "+", hint: f.expectedFuture.amount === 0 ? t("fNoFuture") : undefined, drill: { title: t("fFuture"), rows: meetingRows(f.expectedFuture.meetings), total: money(f.expectedFuture.amount) } },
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
      <section className={cn(card, "flex items-start justify-between gap-3")} data-testid="taxes">
        <div><p className="text-sm font-medium">{t("fTaxes")}</p><p className="text-xs text-muted-foreground">{t("fTaxNote")}</p></div>
        <p className="text-base font-semibold tabular-nums">{money(21)}</p>
      </section>
    </div>
  );
}

/* ── 3 · Costs ───────────────────────────────────────────────────── */
function Costs({ f, t }: { f: MonthFigures; t: T }) {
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
            <p className="mt-2 text-xs text-muted-foreground">{t("cGroup", f.groupAttendances)}</p>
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

/* ── 4 · Client form ─────────────────────────────────────────────── */
interface Src { id: string; name: string; type: string; custom?: boolean }
const BRAND: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", telegram: "Telegram", whatsapp: "WhatsApp", viber: "Viber", tiktok: "TikTok", soloBizz: "Solo .Bizz" };
const sourceLabel = (t: T, key: string) => BRAND[key] ?? (fxHas(`s_${key}`) ? t(`s_${key}` as FxKey) : key);
const sourceName = (t: T, id: string) => { const s = DEMO_SOURCES.find((x) => x.id === id); return s ? sourceLabel(t, s.key) : id; };
const CAMPAIGNS: Record<string, string[]> = { "s-instagram": ["Reels · 12.2026"] };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function ClientForm({ t, mode }: { t: T; mode: "edit" | "new" }) {
  const edit = mode === "edit";
  const initial = edit ? { source: "s-instagram" as string | null, campaign: "Reels · 12.2026" as string | null, ref: "" } : { source: null, campaign: null, ref: "" };
  const [form, setForm] = useState({ name: edit ? "Олена Демо" : "", phone: edit ? "+380 00 000 00 00" : "", email: edit ? "olena@example.com" : "", country: edit ? "Україна" : "", lang: edit ? "uk" : "", invites: edit });
  const [custom, setCustom] = useState<Src[]>([]);
  const [source, setSource] = useState<string | null>(initial.source);
  const [campaign, setCampaign] = useState<string | null>(initial.campaign);
  const [ref, setRef] = useState(initial.ref);
  const [pickOpen, setPickOpen] = useState(false);
  const [q, setQ] = useState("");
  const [payer, setPayer] = useState(false);
  const [flex, setFlex] = useState(edit);
  const [specialOpen, setSpecialOpen] = useState(false);
  const [errors, setErrors] = useState<{ name?: boolean; email?: boolean }>({});
  const [saved, setSaved] = useState(false);

  const all: Src[] = useMemo(() => [...DEMO_SOURCES.map((s) => ({ id: s.id, name: sourceLabel(t, s.key), type: s.type })), ...custom], [custom, t]);
  const current = all.find((s) => s.id === source);
  const exact = all.some((s) => s.name.trim().toLowerCase() === q.trim().toLowerCase());
  const lost = edit && source !== initial.source ? [initial.campaign && `${t("campaign").toLowerCase()} «${initial.campaign}»`].filter(Boolean).join(", ") : "";
  const choose = (id: string | null) => { setSource(id); setCampaign(id === initial.source ? initial.campaign : null); if (all.find((s) => s.id === id)?.type !== "referral") setRef(""); setPickOpen(false); setQ(""); setSaved(false); };
  const addCustom = () => { const name = q.trim().slice(0, 80); if (!name) return; const s: Src = { id: `custom-${Date.now()}`, name, type: "other", custom: true }; setCustom((c) => [...c, s]); setSource(s.id); setCampaign(null); setRef(""); setPickOpen(false); setQ(""); };
  const save = () => { const e = { name: !form.name.trim(), email: !!form.email && !EMAIL_RE.test(form.email) }; setErrors(e); setSaved(!e.name && !e.email); };
  const summary = [payer && t("payerShort"), flex && t("flexShort")].filter(Boolean).join(" · ") || t("none");
  const block = "space-y-3 rounded-xl border border-border p-3 sm:p-4";

  return (
    <div className="mx-auto max-w-xl space-y-3">
      {edit && (
        <section className={cn(card, "flex flex-wrap items-center justify-between gap-2")} data-testid="client-view">
          <div><p className="text-lg font-semibold">{form.name}</p><p className="text-sm text-muted-foreground">{form.phone} · {form.email}</p></div>
          <Badge variant="secondary" data-testid="client-view-source">{t("source")}: {current?.name ?? t("unspecified")}</Badge>
        </section>
      )}
      <section className={cn(card, "space-y-3")} data-testid="client-form">
        <h2 className="text-lg font-semibold">{t(edit ? "cliEdit" : "cliNew")}</h2>

        <fieldset className={block}>
          <legend className="px-1 text-sm font-semibold">{t("contacts")}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="fx-name">{t("name")} *</Label><Input id="fx-name" value={form.name} aria-invalid={errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />{errors.name && <p role="alert" className="text-xs text-destructive">{t("nameReq")}</p>}</div>
            <div className="space-y-1.5"><Label htmlFor="fx-phone">{t("phone")}</Label><Input id="fx-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="fx-email">Email</Label><Input id="fx-email" type="email" value={form.email} aria-invalid={errors.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />{errors.email && <p role="alert" className="text-xs text-destructive">{t("emailBad")}</p>}</div>
          </div>
        </fieldset>

        <fieldset className={block}>
          <legend className="px-1 text-sm font-semibold">{t("comm")}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="fx-country">{t("country")}</Label><Input id="fx-country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>{t("language")} *</Label>
              <Select value={form.lang} onValueChange={(v) => setForm({ ...form, lang: v })}><SelectTrigger aria-label={t("language")}><SelectValue placeholder="—" /></SelectTrigger>
                <SelectContent>{[["uk", "Українська"], ["en", "English"], ["ru", "Русский"], ["pl", "Polski"], ["fr", "Français"]].map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <div className="flex items-center justify-between gap-3"><Label htmlFor="fx-inv">{t("invites")}</Label><Switch id="fx-inv" checked={form.invites} onCheckedChange={(v) => setForm({ ...form, invites: v })} /></div>
        </fieldset>

        <fieldset className={block}>
          <legend className="px-1 text-sm font-semibold">{t("heard")} <span className="font-normal text-muted-foreground">· {t("optional")}</span></legend>
          <Popover open={pickOpen} onOpenChange={setPickOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" role="combobox" aria-expanded={pickOpen} aria-label={t("heard")} className="w-full justify-between font-normal" data-testid="source-trigger">
                <span className={cn(!current && "text-muted-foreground")}>{current?.name ?? t("pick")}</span><ChevronDown className="h-4 w-4 opacity-60" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
              <Command>
                <CommandInput placeholder={t("search")} value={q} onValueChange={setQ} />
                <CommandList className="max-h-80">
                  <CommandEmpty className="p-0" />
                  <CommandGroup>
                    {all.map((s) => (
                      <CommandItem key={s.id} value={s.name} onSelect={() => choose(s.id)}>
                        <Check className={cn("mr-2 h-4 w-4", s.id === source ? "opacity-100" : "opacity-0")} />{s.name}
                        {s.custom && <span className="ml-auto text-xs text-muted-foreground">{t("customTag")}</span>}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                  {q.trim() && !exact && (
                    <CommandGroup forceMount>
                      <CommandItem forceMount value={`__add__${q}`} onSelect={addCustom} data-testid="source-add"><Plus className="mr-2 h-4 w-4 text-primary" />{t("addCustom", q.trim())}</CommandItem>
                    </CommandGroup>
                  )}
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          {source && <button type="button" className="text-xs text-muted-foreground underline" onClick={() => choose(null)}>{t("clear")}</button>}
          {current?.type === "referral" && (
            <div className="space-y-1.5" data-testid="referral"><Label htmlFor="fx-ref">{t("whoRef")} <span className="font-normal text-muted-foreground">· {t("optional")}</span></Label><Input id="fx-ref" value={ref} maxLength={200} placeholder={t("whoRefPh")} onChange={(e) => setRef(e.target.value)} /></div>
          )}
          {source && CAMPAIGNS[source] && (
            <div className="space-y-1.5" data-testid="campaign"><Label className="text-xs text-muted-foreground">{t("campaign")}</Label>
              <Select value={campaign ?? "__none__"} onValueChange={(v) => setCampaign(v === "__none__" ? null : v)}><SelectTrigger className="h-8 text-sm" aria-label={t("campaign")}><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none__">{t("noCampaign")}</SelectItem>{CAMPAIGNS[source].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
          )}
          {lost && (
            <p role="status" className="rounded-lg bg-primary/10 p-2 text-xs text-foreground" data-testid="source-changed">{t("changed", lost)}{" "}
              <button type="button" className="font-medium underline" onClick={() => choose(initial.source)}>{t("undo")}</button></p>
          )}
        </fieldset>

        <Collapsible open={specialOpen} onOpenChange={setSpecialOpen} className="rounded-xl border border-border">
          <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 p-3 text-left text-sm sm:px-4" data-testid="special-trigger">
            <span><span className="font-semibold">{t("special")}</span><span className="ml-2 text-muted-foreground" data-testid="special-summary">{summary}</span></span>
            <ChevronDown className={cn("h-4 w-4 transition-transform", specialOpen && "rotate-180")} />
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-3 border-t border-border p-3 sm:p-4">
            <div className="flex items-center justify-between gap-3"><Label htmlFor="fx-payer">{t("payer")}</Label><Switch id="fx-payer" checked={payer} onCheckedChange={setPayer} /></div>
            {payer && <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor="fx-co">{t("company")} *</Label><Input id="fx-co" /></div><div className="space-y-1.5"><Label htmlFor="fx-addr">{t("address")} *</Label><Input id="fx-addr" /></div></div>}
            <div className="flex items-center justify-between gap-3"><Label htmlFor="fx-flex">{t("flex")}</Label><Switch id="fx-flex" checked={flex} onCheckedChange={setFlex} /></div>
          </CollapsibleContent>
        </Collapsible>

        {saved && <p role="status" className="text-sm font-medium text-success" data-testid="saved">{t("savedMock")}</p>}
        <div className="flex justify-end gap-2"><Button variant="outline">{t("cancel")}</Button><Button onClick={save} data-testid="save">{t("save")}</Button></div>
      </section>
    </div>
  );
}

/* ── 6 · Public page analytics ───────────────────────────────────── */
function Funnel({ title, steps, t, testId }: { title: string; steps: Array<{ label: string; value: number | null; rate?: number | null }>; t: T; testId: string }) {
  const top = steps.find((s) => s.value !== null)?.value ?? 0;
  return (
    <section className={card} data-testid={testId}>
      <h2 className="text-base font-semibold">{title}</h2>
      <ol className="mt-3 space-y-3">
        {steps.map((s) => (
          <li key={s.label} className="text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <span>{s.label}</span>
              <span className="tabular-nums">{s.value === null ? <span className="text-muted-foreground">{t("notMeasured")}</span> : <span className="font-semibold">{s.value}</span>}
                {s.rate != null && <span className="ml-2 text-xs text-muted-foreground">{s.rate}%</span>}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-muted">{s.value !== null && top > 0 && <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (s.value / top) * 100)}%` }} />}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function PublicAnalytics({ t, state }: { t: T; state: PublicState }) {
  const p = demoPublic(state);
  const r = funnelRates(p.page);
  const empty: FxKey | null = state === "unpublished" ? "emUnpub" : state === "noVisitors" ? "emNoVis" : state === "noBookings" ? "emNoBook" : state === "unavailable" ? "emUnavail" : null;
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <section className={cn(card, "flex flex-wrap items-center justify-between gap-3")} data-testid="public-head">
        <div><h2 className="text-lg font-semibold">{t("pTitle")}</h2><p className="text-sm text-muted-foreground">solo-bizz.com/therapist/demo-specialist</p></div>
        <div className="flex items-center gap-2"><Badge variant={p.published ? "default" : "secondary"}>{t(p.published ? "published" : "notPublished")}</Badge>
          {p.published ? <Button variant="outline" size="sm">{t("openPage")}<ExternalLink className="ml-1.5 h-3.5 w-3.5" /></Button> : <Button size="sm">{t("publish")}</Button>}</div>
      </section>
      {empty && <p role="status" className="rounded-xl border border-border bg-muted/50 p-4 text-sm" data-testid="public-empty">{t(empty)}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {state !== "unpublished" && (
          <div className="space-y-4">
            <Funnel testId="funnel-page" t={t} title={t("viaPage")} steps={[
              { label: t("stVisit"), value: p.page.visitors }, { label: t("stClick"), value: p.page.bookingClicks, rate: r.clickRate },
              { label: t("stRequest"), value: p.page.requests, rate: r.requestRate }, { label: t("stConfirmed"), value: p.page.confirmedClients, rate: r.confirmRate },
              { label: t("stNew"), value: p.page.newClients },
            ]} />
            <section className={card} data-testid="public-extra">
              <dl className="space-y-2 text-sm">
                {([["views", p.page.pageViews], ["appts", p.page.appointments], ["pending", p.page.pending], ["cancelled", p.page.cancelled]] as const).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2"><dt className="text-muted-foreground">{t(k)}</dt><dd className="font-medium tabular-nums">{v === null ? t("notMeasured") : v}</dd></div>
                ))}
              </dl>
            </section>
          </div>
        )}
        <Funnel testId="funnel-direct" t={t} title={t("viaLink")} steps={[
          { label: t("stOpens"), value: p.direct.opens }, { label: t("stRequest"), value: p.direct.requests, rate: rate(p.direct.requests, p.direct.opens) },
          { label: t("stConfirmed"), value: p.direct.confirmedClients, rate: rate(p.direct.confirmedClients, p.direct.requests) }, { label: t("stNew"), value: p.direct.newClients },
        ]} />
      </div>
      <ul className="space-y-1 text-xs text-muted-foreground"><li>{t("sepNote")}</li><li>{t("exclNote")}</li><li>{t("notMeasuredNote")}</li></ul>
    </div>
  );
}

/* ── Shell ───────────────────────────────────────────────────────── */
export default function FinUxMockups() {
  const { screen = "overview" } = useParams();
  const [sp, setSp] = useSearchParams();
  const [drill, setDrill] = useState<Drill | null>(null);
  if (!isMockupHost(window.location.hostname)) return <NotFound />;

  const lang = (FX_LANGS as readonly string[]).includes(sp.get("lang") ?? "") ? (sp.get("lang") as FxLang) : "uk";
  const scenario = (SCENARIOS as string[]).includes(sp.get("s") ?? "") ? (sp.get("s") as Scenario) : "base";
  const pstate = (PUBLIC_STATES as string[]).includes(sp.get("p") ?? "") ? (sp.get("p") as PublicState) : "data";
  const set = (k: string, v: string) => setSp((prev) => { const n = new URLSearchParams(prev); n.set(k, v); return n; }, { replace: true });
  const t: T = (k, ...a) => fx(lang, k, ...a);
  const f = monthFigures(demoMonth(scenario));
  const qs = sp.toString() ? `?${sp.toString()}` : "";
  const finance = screen === "overview" || screen === "forecast" || screen === "costs";
  const title: Record<string, string> = { overview: t("overview"), forecast: t("fTitle"), costs: t("cTitle"), "client-edit": t("cliEdit"), "client-new": t("cliNew"), "public-page": t("pTitle") };
  if (!(screen in title)) return <NotFound />;
  const asOf = new Date(`${DEMO_AS_OF}T12:00:00`).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long", year: "numeric" });
  const month = new Date(`${DEMO_MONTH}-15T12:00:00`).toLocaleDateString(LOCALE[lang], { month: "long", year: "numeric" });
  const pick = "h-8 rounded-md border border-input bg-background px-2 text-xs";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-foreground text-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 text-xs sm:px-6">
          <span className="font-semibold">FIN-UX-01 mockup · fictional data · nothing is saved</span>
          <label className="ml-auto flex items-center gap-1">Language
            <select className={cn(pick, "text-foreground")} value={lang} onChange={(e) => set("lang", e.target.value)} data-testid="mock-lang">{FX_LANGS.map((l) => <option key={l}>{l}</option>)}</select></label>
          {finance && <label className="flex items-center gap-1">Scenario
            <select className={cn(pick, "text-foreground")} value={scenario} onChange={(e) => set("s", e.target.value)} data-testid="mock-scenario">{SCENARIOS.map((s) => <option key={s}>{s}</option>)}</select></label>}
          {screen === "public-page" && <label className="flex items-center gap-1">State
            <select className={cn(pick, "text-foreground")} value={pstate} onChange={(e) => set("p", e.target.value)} data-testid="mock-state">{PUBLIC_STATES.map((s) => <option key={s}>{s}</option>)}</select></label>}
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2 sm:px-6" aria-label="Mockup screens">
          {SCREENS.map(([id, label]) => (
            <NavLink key={id} to={`/mockups/fin-ux-01/${id}${qs}`} className={({ isActive }) => cn("whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium", isActive ? "bg-primary text-primary-foreground" : "bg-background/10 hover:bg-background/20")}>{label}</NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-5 sm:px-6">
        <div className="mb-4">
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{title[screen]}</h1>
          {finance && <p className="text-sm text-muted-foreground" data-testid="period">{month.charAt(0).toUpperCase() + month.slice(1)} · {t("asOf", asOf)}</p>}
        </div>
        {screen === "overview" && <Overview f={f} t={t} lang={lang} open={setDrill} qs={qs} />}
        {screen === "forecast" && <Forecast f={f} t={t} open={setDrill} />}
        {screen === "costs" && <Costs f={f} t={t} />}
        {screen === "client-edit" && <ClientForm key="edit" t={t} mode="edit" />}
        {screen === "client-new" && <ClientForm key="new" t={t} mode="new" />}
        {screen === "public-page" && <PublicAnalytics t={t} state={pstate} />}
      </main>
      <Dialog open={!!drill} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="max-w-md" data-testid="drill">
          <DialogHeader><DialogTitle>{drill?.title}</DialogTitle></DialogHeader>
          <ul className="divide-y divide-border text-sm">
            {drill?.rows.map((r, i) => <li key={i} className="flex justify-between gap-3 py-2"><span>{r.label}</span><span className="tabular-nums">{r.value}</span></li>)}
            {drill?.total && <li className="flex justify-between gap-3 py-2 font-semibold"><span>{t("total")}</span><span className="tabular-nums">{drill.total}</span></li>}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
