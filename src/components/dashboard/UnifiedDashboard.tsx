import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useGuardianLinks } from "@/hooks/useGuardians";
import { childGuardianText, relationText } from "@/i18n/childGuardianText";
import { participantLabel, participantsOf } from "@/lib/familyParticipants";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight, BarChart3, Bell, CalendarDays, CalendarPlus, Check, ChevronDown, ChevronUp, Clock, Coins,
  ClipboardCheck, Inbox, Link2, Percent, Users, UsersRound, Wallet, CreditCard,
} from "lucide-react";
import { useParentMeetingsDue } from "@/hooks/useParentMeetingsDue";
import { parentWorkText } from "@/i18n/parentWorkText";
import { cn } from "@/lib/utils";
import { practiceClock, calendarDate } from "@/lib/calendarClock";
import { useLanguage } from "@/i18n/LanguageContext";
import { dashboardText, fill } from "@/i18n/dashboardText";
import { useCurrency } from "@/hooks/useCurrency";
import { useAppointments, useAllIncome, useProfile, useClients, useServices, useExpectedPayments } from "@/hooks/useData";
import { useBookingRequests } from "@/hooks/useBookingInbox";
import { usePendingGroupApplications } from "@/hooks/useGroups";
import { groupApplicationsPath, pendingApplicationRows, pendingApplicationsPath } from "@/lib/groupApplications";
import { usePrepaidSummaries } from "@/hooks/usePrepaidSessions";
import { unpaidPaymentRows, splitUnpaidRows } from "@/lib/unpaidPaymentRows";
import { usePracticeAccess } from "@/hooks/usePracticeAccess";
import { hasFeature } from "@/lib/planFeatures";
import { useBookingLink } from "@/hooks/usePracticeProfile";
import { bookingShareUrl } from "@/lib/therapistProfile";
import { toast } from "@/hooks/use-toast";
import { formatScheduledTime } from "@/lib/timeFormat";
import { Skeleton } from "@/components/ui/skeleton";
import { AchievementsButton, GrowthGreeting } from "@/components/growth/GrowthHeader";
import { autoWindowStart, firstName, greetingPart, incomeProgress, plannedMonthIncome, scheduleState, SCHEDULE_WINDOW, meetingLifecycle, todayRowKey, unpaidRowsForAccess } from "@/lib/dashboardSchedule";

type Props = { stats: any; onOpenWidget: (widget: string, path: string) => void };

const pad = (n: number) => n.toString().padStart(2, "0");
/** Wall-clock minutes of a stored appointment (stored as UTC wall clock). */
const aptMinutes = (iso: string) => { const d = new Date(iso); return d.getUTCHours() * 60 + d.getUTCMinutes(); };

function Card({ className, children, id }: { className?: string; children: ReactNode; id?: string }) {
  return <section id={id} className={cn("dashboard-card rounded-[18px] min-w-0", className)}>{children}</section>;
}

function SectionError({ text, retryLabel, retry }: { text: string; retryLabel: string; retry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
      <span>{text}</span>
      {retry && <button onClick={retry} className="font-semibold underline">{retryLabel}</button>}
    </div>
  );
}

export function UnifiedDashboard({ stats, onOpenWidget }: Props) {
  const { lang } = useLanguage();
  // CHILD-03: the people of a family meeting after the child's name (display only).
  const { data: guardianLinks = [] } = useGuardianLinks();
  const FT = childGuardianText(lang);
  const guardianLinksById = useMemo(() => new Map(guardianLinks.map((l) => [l.id, l])), [guardianLinks]);
  const D = dashboardText(lang);
  const { symbol: cs } = useCurrency();
  const money = (n: number) => `${cs}${Number(n || 0).toLocaleString(lang)}`;
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const appts = useAppointments();
  const allAppointments = (appts.data ?? []) as any[];
  const clientsQ = useClients();
  const allClients = (clientsQ.data ?? []) as any[];
  const { data: services = [] } = useServices();
  const { data: bookingLink } = useBookingLink();
  const requestsQ = useBookingRequests(null);
  const groupAppsQ = usePendingGroupApplications();
  const expectedQ = useExpectedPayments();
  const { summaries: prepaid } = usePrepaidSummaries();

  const use12h = (profile as any)?.time_format === "12h";
  const tz = (profile as any)?.timezone as string | undefined;
  const [clockInstant, setClockInstant] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setClockInstant(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const clock = practiceClock(tz, clockInstant);
  const todayKey = clock.dateKey;
  const nowMin = clock.minutes;
  const base = calendarDate(`${todayKey}T00:00:00Z`);
  const monthEnd = new Date(base.getFullYear(), base.getMonth() + 1, 0);
  const monthKey = `${base.getFullYear()}-${pad(base.getMonth() + 1)}`;

  const incomeQ = useAllIncome(`${monthKey}-01`, `${monthKey}-${pad(monthEnd.getDate())}`);

  const fmt = (opts: Intl.DateTimeFormatOptions, d: Date) => { try { return new Intl.DateTimeFormat(lang, opts).format(d); } catch { return d.toDateString(); } };
  const rangeLabel = `${fmt({ day: "numeric", month: "long" }, new Date(base.getFullYear(), base.getMonth(), 1))} – ${fmt({ day: "numeric", month: "long" }, monthEnd)}`;
  const todayLabel = fmt({ weekday: "short", day: "numeric", month: "long" }, base);
  const shortDate = (iso?: string | null) => iso ? fmt({ day: "numeric", month: "short", timeZone: "UTC" }, new Date(iso)) : "";

  const name = firstName((profile as any)?.full_name);
  const greeting = `${D[greetingPart(nowMin)]}${name ? `, ${name}` : ""}!`;

  // ---- Booking link (existing public URL) ----
  const bookingHandle = ((bookingLink as any)?.slug || (bookingLink as any)?.token || "") as string;
  const bookingUrl = bookingHandle ? bookingShareUrl(bookingHandle, lang) : "";
  const shareBookingLink = () => {
    if (!bookingUrl) { navigate("/settings/practice"); return; }
    navigator.clipboard?.writeText(bookingUrl).then(
      () => toast({ title: D.copied, description: bookingUrl }),
      () => navigate("/settings/practice"),
    );
  };

  // ---- Month KPIs (existing calculations) ----
  const monthApts = useMemo(() => allAppointments.filter((a) => String(a.scheduled_at).slice(0, 7) === monthKey), [allAppointments, monthKey]);
  const derived = useMemo(() => {
    let conducted = 0, planned = 0, hours = 0;
    const clientIds = new Set<string>();
    for (const a of monthApts) {
      if (a.client_id) clientIds.add(a.client_id);
      if (a.status === "cancelled") continue;
      if (a.status === "completed") { conducted++; hours += Number(a.duration_minutes ?? 60) / 60; } else planned++;
    }
    return { conducted, hours, clientCount: clientIds.size, totalSessions: conducted + planned };
  }, [monthApts]);
  const capacity = Number(stats?.maxMonthlyCapacity ?? 0);
  const occupancy = capacity > 0 ? `${Math.round((derived.totalSessions / capacity) * 100)}%` : "—";

  const income = useMemo(() => ((incomeQ.data ?? []) as any[]).reduce((s, r) => s + Number(r.amount ?? 0), 0), [incomeQ.data]);
  const expectedIncome = useMemo(() => plannedMonthIncome(monthApts, services as any[]), [monthApts, services]);
  const progress = incomeProgress(income, expectedIncome);

  // ---- Today's schedule ----
  const todaySessions = useMemo(() => {
    const map = new Map<string, any>();
    for (const a of allAppointments) {
      // Same lifecycle as Calendar: cancelled meetings stay visible with their own label.
      if (String(a.scheduled_at).slice(0, 10) !== todayKey) continue;
      const key = todayRowKey(a);
      if (!map.has(key)) map.set(key, a);
    }
    return Array.from(map.values())
      .map((a) => { const start = aptMinutes(a.scheduled_at); return { a, start, end: start + Number(a.duration_minutes ?? 60) }; })
      .sort((x, y) => x.start - y.start);
  }, [allAppointments, todayKey]);
  const autoStart = autoWindowStart(todaySessions, nowMin);
  const [manualStart, setManualStart] = useState<number | null>(null);
  const resumeTimer = useRef<number>();
  const setManual = (v: number) => {
    setManualStart(v);
    window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setManualStart(null), 60_000);
  };
  useEffect(() => () => window.clearTimeout(resumeTimer.current), []);
  useEffect(() => { setManualStart(null); }, [todayKey]);
  const maxStart = Math.max(0, todaySessions.length - SCHEDULE_WINDOW);
  const winStart = Math.min(manualStart ?? autoStart, maxStart);
  const visible = todaySessions.slice(winStart, winStart + SCHEDULE_WINDOW);
  const fmtMin = (m: number) => formatScheduledTime(`2000-01-01T${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}:00Z`, use12h);

  // ---- Needs attention ----
  const nowWall = clock.wallClockMs;
  const pendingRequests = useMemo(() => ((requestsQ.data ?? []) as any[])
    .filter((r) => r.status === "pending" || r.status === "needs_linking")
    .sort((a, b) => String(a.requested_slot_at).localeCompare(String(b.requested_slot_at))), [requestsQ.data]);

  const groupApps = useMemo(() => pendingApplicationRows((groupAppsQ.data ?? []) as any[]), [groupAppsQ.data]);
  const groupAppsAll = pendingApplicationsPath(groupApps);

  // One scope shared with Calendar and Payments → Unpaid (splitUnpaidRows): meetings whose
  // time has passed are due; meetings closed before their start are a separate labelled group.
  const unpaidSplit = useMemo(() => splitUnpaidRows(unpaidPaymentRows((expectedQ.data ?? []) as any[]), nowWall), [expectedQ.data, nowWall]);
  const unpaid = useMemo(() => unpaidSplit.due.map(({ debt, remaining }: any) => ({
    id: debt.id,
    name: debt.clients?.name ?? debt.appointments?.services?.name ?? "—",
    scheduled_at: debt.appointments?.scheduled_at ?? null,
    remaining: Number(remaining) || 0,
  })).sort((a, b) => String(b.scheduled_at ?? "").localeCompare(String(a.scheduled_at ?? ""))), [unpaidSplit]);
  const unpaidTotal = unpaidSplit.dueTotal;
  // Same effective entitlement that opens Finance; while it is loading the short list is used.
  const accessQ = usePracticeAccess();
  const hasFinance = hasFeature(accessQ.data as any, "finances");
  const unpaidView = unpaidRowsForAccess(unpaid, hasFinance);
  const UNPAID_PATH = "/payments?filter=unpaid";

  const noNext = useMemo(() => {
    // Stored times are practice wall clocks labelled UTC; compare with the practice clock.
    const nowIso = new Date(nowWall).toISOString();
    const future = new Set<string>();
    const last = new Map<string, string>();
    for (const a of allAppointments) {
      if (!a.client_id || a.status === "cancelled") continue;
      if (a.scheduled_at > nowIso) future.add(a.client_id);
      else if (!last.has(a.client_id) || last.get(a.client_id)! < a.scheduled_at) last.set(a.client_id, a.scheduled_at);
    }
    return allClients
      .filter((c) => (c.status ?? "active") === "active" && !future.has(c.id))
      .map((c) => ({ id: c.id, name: c.name, last: last.get(c.id) ?? null }))
      .sort((a, b) => String(b.last ?? "").localeCompare(String(a.last ?? "")));
  }, [allClients, allAppointments, nowWall]);

  const prepaidEnding = useMemo(() => {
    const out: { id: string; name: string; balance: number }[] = [];
    for (const c of allClients) {
      if (!c.prepaid_sessions_mode || (c.status ?? "active") !== "active") continue;
      const sm = prepaid.get(c.id);
      if (sm?.hasTopups && (sm.status === "low" || sm.status === "empty")) out.push({ id: c.id, name: c.name, balance: sm.balance });
    }
    return out.sort((a, b) => a.balance - b.balance);
  }, [allClients, prepaid]);

  const parentsDue = useParentMeetingsDue();
  const PW = parentWorkText(lang);
  type Row = { id: string; title: string; meta: string; amount?: string; onClick: () => void; action?: string };
  const categories = [
    {
      key: "pending", icon: Inbox, tone: "text-destructive bg-destructive/10", title: D.pending, count: pendingRequests.length, sub: D.pendingSub,
      viewAll: "/booking-inbox?status=open",
      rows: pendingRequests.map<Row>((r) => ({
        id: r.id, title: r.matched_client_name || [r.first_name, r.last_name].filter(Boolean).join(" "),
        meta: `${shortDate(r.requested_slot_at)}, ${formatScheduledTime(r.requested_slot_at, use12h)}`,
        onClick: () => onOpenWidget("pending_requests", "/booking-inbox?status=open"),
      })),
    },
    {
      key: "groupApps", icon: Users, tone: "text-destructive bg-destructive/10", title: D.groupApps, count: groupApps.length, sub: D.groupAppsSub,
      viewAll: groupAppsAll,
      rows: groupApps.map<Row>((r) => ({
        id: r.id, title: r.person, meta: [r.groupName, shortDate(r.submittedAt)].filter(Boolean).join(" · "),
        onClick: () => onOpenWidget("group_applications", groupApplicationsPath(r.groupId)),
      })),
    },
    {
      key: "unpaid", icon: Wallet, tone: "text-warning bg-warning/15", title: D.unpaid, count: unpaid.length,
      sub: fill(unpaidSplit.dueClients === 1 ? D.unpaidMetaOne : D.unpaidMeta, { amount: money(unpaidTotal), c: unpaidSplit.dueClients }), viewAll: UNPAID_PATH,
      note: unpaidSplit.early.length > 0 ? fill(D.unpaidEarly, { n: unpaidSplit.early.length, amount: money(unpaidSplit.earlyTotal) }) : undefined,
      limit: unpaidView.rows.length, canViewAll: unpaidView.canViewAll,
      footer: unpaidView.capped ? `${fill(D.shownOf, { a: unpaidView.rows.length, n: unpaidView.total })} · ${D.unpaidLocked}` : undefined,
      rows: unpaidView.rows.map<Row>((r) => ({ id: r.id, title: r.name, meta: shortDate(r.scheduled_at), amount: money(r.remaining), onClick: () => onOpenWidget("unpaid_sessions", UNPAID_PATH) })),
    },
    {
      // CHILD-07: one row per child with a due parent meeting. Every row is listed (the block scrolls), so none is hidden behind a link.
      key: "parentMeetings", icon: UsersRound, tone: "text-primary bg-primary/10", title: PW.attentionCategory, count: parentsDue.length, sub: PW.dueNow,
      viewAll: "/clients", limit: parentsDue.length,
      rows: parentsDue.map<Row>((d) => ({ id: d.id, title: d.name, meta: d.summary, action: d.needsBooking ? D.schedule : undefined, onClick: () => onOpenWidget("parent_meeting_due", d.path) })),
    },
    {
      key: "noNext", icon: Users, tone: "text-primary bg-primary/10", title: D.noNext, count: noNext.length, sub: D.noNextSub,
      viewAll: "/clients?filter=withoutNextSession",
      rows: noNext.map<Row>((c) => ({ id: c.id, title: c.name, meta: c.last ? fill(D.lastMeeting, { d: shortDate(c.last) }) : D.noMeetingYet, action: D.schedule, onClick: () => onOpenWidget("clients_without_next_session", `/clients/${c.id}`) })),
    },
    {
      key: "prepaid", icon: CreditCard, tone: "text-primary bg-primary/10", title: D.prepaid, count: prepaidEnding.length,
      sub: fill(D.prepaidSub, { n: prepaidEnding.length }), viewAll: "/clients?filter=prepaidLow",
      rows: prepaidEnding.map<Row>((c) => ({ id: c.id, title: c.name, meta: fill(D.left, { n: c.balance }), onClick: () => onOpenWidget("prepaid_low", `/clients/${c.id}`) })),
    },
  ].filter((c) => c.count > 0) as Array<{ key: string; icon: any; tone: string; title: string; count: number; sub: string; viewAll: string; rows: Row[]; note?: string; limit?: number; canViewAll?: boolean; footer?: string }>;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const attentionPending = appts.isPending || clientsQ.isPending || requestsQ.isPending || groupAppsQ.isPending || expectedQ.isPending;
  const attentionError = appts.error || clientsQ.error || requestsQ.error || groupAppsQ.error || expectedQ.error;

  const kpis = [
    { icon: CalendarDays, value: String(derived.conducted), label: D.meetings, sub: derived.totalSessions > 0 ? fill(D.ofPlanned, { n: derived.totalSessions }) : undefined },
    { icon: Users, value: String(derived.clientCount), label: D.clients },
    { icon: Clock, value: `${Number(derived.hours.toFixed(1)).toLocaleString(lang)} ${D.hoursShort}`, label: D.hours },
    { icon: Percent, value: occupancy, label: D.occupancy },
  ];

  const lifeLabel = { booked: D.stBooked, confirmed: D.stConfirmed, completed: D.completed, no_show: D.stNoShow, cancelled: D.stCancelled } as const;
  const LIFE_TONE = {
    booked: "border-border bg-background text-foreground",
    confirmed: "border-state-confirmed/40 bg-state-confirmed/15 text-foreground",
    completed: "border-transparent bg-muted-foreground/15 text-foreground",
    no_show: "border-destructive/30 bg-destructive/10 text-destructive",
    cancelled: "border-border bg-muted text-muted-foreground",
  } as const;
  const headerIcon = (Icon: any, tone = "bg-muted text-muted-foreground") => (
    <div className={cn("h-9 w-9 rounded-xl flex items-center justify-center shrink-0", tone)}><Icon className="h-4 w-4" /></div>
  );

  return (
    <div className="dashboard-workspace h-full overflow-y-auto lg:overflow-hidden flex flex-col gap-4">
      <header className="shrink-0 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="text-xl xl:text-2xl font-bold tracking-tight text-foreground leading-tight">{greeting} <span className="inline-block text-xl" aria-hidden="true">👋</span></h1>
          <p className="mt-1 text-base text-foreground/80"><GrowthGreeting fallback={D.subtitle} /></p>
        </div>
        <AchievementsButton />
      </header>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] lg:flex-1 lg:min-h-0">
        <div className="contents lg:flex lg:flex-col lg:gap-4 lg:min-h-0">
          {/* Practice this month */}
          <Card className="order-1 lg:order-none px-3 xl:px-4 py-3 shrink-0 lg:h-[202px]">
            <div className="flex items-center gap-3 mb-2">{headerIcon(BarChart3)}<h2 className="text-base xl:text-lg font-bold tracking-tight text-foreground">{D.practice}</h2></div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 lg:h-[132px]">
              {kpis.map((k) => (
                <div key={k.label} className="dashboard-kpi rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center text-center min-w-0">
                  <div className="h-9 w-9 rounded-full bg-primary-soft text-primary flex items-center justify-center mb-1"><k.icon className="h-4 w-4" /></div>
                  {appts.isPending || (k.label === D.occupancy && !stats) ? <Skeleton className="h-6 w-12" /> : <p className="text-xl font-bold tabular-nums text-foreground whitespace-nowrap leading-tight">{k.value}</p>}
                  <p className="mt-1 text-xs xl:text-sm text-muted-foreground leading-snug">{k.label}</p>
                  {k.sub && !appts.isPending && <p className="text-[11px] text-muted-foreground leading-snug">{k.sub}</p>}
                </div>
              ))}
            </div>
            {appts.error && <div className="mt-2"><SectionError text={D.error} retryLabel={D.retry} retry={() => appts.refetch()} /></div>}
          </Card>

          {/* Today's schedule */}
          <Card id="today" className="order-2 lg:order-none flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden">
            <div className="px-4 pt-3 pb-2 flex flex-wrap items-start gap-x-3 gap-y-1 shrink-0">
              {headerIcon(CalendarDays)}
              <div className="min-w-0 flex-1">
                <h2 className="text-base xl:text-lg font-bold tracking-tight text-foreground">{D.today}</h2>
              </div>
              <p className="text-sm font-semibold text-muted-foreground capitalize whitespace-nowrap">{todayLabel}</p>
              <p className="w-full flex items-center gap-2 text-xs xl:text-sm text-foreground/80 break-words"><Clock className="h-3.5 w-3.5 shrink-0" />{D.tz}: {tz || Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2.5">
              {appts.isPending ? (
                <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)}</div>
              ) : appts.error ? (
                <SectionError text={D.error} retryLabel={D.retry} retry={() => appts.refetch()} />
              ) : todaySessions.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-3 py-6">
                  <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center"><CalendarDays className="h-7 w-7 text-primary" /></div>
                  <div>
                    <p className="text-base font-bold text-foreground">{D.emptyTitle}</p>
                    <p className="mt-1 text-sm text-muted-foreground max-w-md mx-auto">{D.emptyDesc}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button onClick={() => navigate("/calendar")} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold hover:opacity-90">
                      {D.openCalendar} <ArrowRight className="h-4 w-4" />
                    </button>
                    <button onClick={shareBookingLink} className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-muted">
                      <Link2 className="h-4 w-4" /> {D.share}
                    </button>
                  </div>
                </div>
              ) : (
                <ul className="space-y-1.5" onPointerDown={() => manualStart !== null && setManual(manualStart)}>
                  {visible.map(({ a, start, end }) => {
                    const state = scheduleState({ start, end }, nowMin);
                    const isGroup = !!a.group_session_id;
                    const groupName = a.group_sessions?.groups?.name ?? a.canonical_group_sessions?.[0]?.groups?.name;
                    const life = meetingLifecycle(a.status);
                    const baseTitle = (isGroup ? (groupName ? `${D.group}: ${groupName}` : a.clients?.name) : a.clients?.name ?? groupName) ?? "—";
                    const family = isGroup ? "" : participantLabel(participantsOf(a), guardianLinksById, (l) => relationText(FT, l), FT);
                    const title = family ? `${baseTitle} · ${family}` : baseTitle;
                    return (
                      <li key={a.id} data-testid="today-row">
                        <button
                          onClick={() => navigate(`/calendar?appointmentId=${a.id}`)}
                          className={cn(
                            "w-full text-left flex items-center gap-3 rounded-xl border px-3 py-1.5 transition-colors",
                            state === "current" && "border-primary/50 bg-primary-soft border-l-4 border-l-primary",
                            state === "past" && "border-transparent bg-muted/70",
                            state === "upcoming" && "border-transparent border-l-4 border-l-warning bg-muted/40 hover:bg-muted/70",
                          )}
                        >
                          <div className="w-[7.5rem] shrink-0">
                            <p className={cn("text-sm xl:text-base font-bold tabular-nums whitespace-nowrap", state === "past" ? "text-muted-foreground" : "text-foreground")}>{fmtMin(start)} – {fmtMin(end)}</p>
                            {state === "current" && <span className="inline-flex mt-0.5 text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-primary text-primary-foreground">{D.now}</span>}
                          </div>
                          <div className={cn("h-9 w-9 rounded-full flex items-center justify-center shrink-0", isGroup ? "bg-primary/10 text-primary" : "bg-accent-soft text-state-confirmed")}><Users className="h-4 w-4" /></div>
                          <div className="flex-1 min-w-0">
                            <p className={cn("text-sm font-bold text-foreground truncate", life === "cancelled" && "line-through text-muted-foreground")}>{title}</p>
                            <p className="text-xs text-foreground/80 truncate">{a.services?.name ?? "—"}</p>
                          </div>
                          <span data-testid="today-status" data-status={life} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0", LIFE_TONE[life])}>
                            {life === "completed" && <Check className="h-3 w-3" />}{lifeLabel[life]}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {todaySessions.length > 0 && (
              <div className="px-4 pb-3 pt-2 flex items-center justify-between gap-3 shrink-0">
                <button onClick={() => navigate("/calendar")} className="inline-flex items-center gap-2 rounded-xl bg-primary/10 text-primary px-3 py-1.5 text-sm font-semibold hover:bg-primary/15">
                  <CalendarDays className="h-4 w-4" /> {D.openCalendar} <ArrowRight className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                  <span className="tabular-nums">{fill(D.shown, { a: winStart + 1, b: winStart + visible.length, n: todaySessions.length })}</span>
                  {todaySessions.length > SCHEDULE_WINDOW && (
                    <>
                      <button aria-label={D.earlier} disabled={winStart === 0} onClick={() => setManual(Math.max(0, winStart - 1))} className="h-10 w-10 rounded-full flex items-center justify-center hover:bg-muted disabled:opacity-40"><ChevronUp className="h-4 w-4" /></button>
                      <button aria-label={D.later} disabled={winStart >= maxStart} onClick={() => setManual(Math.min(maxStart, winStart + 1))} className="h-10 w-10 rounded-full flex items-center justify-center hover:bg-muted disabled:opacity-40"><ChevronDown className="h-4 w-4" /></button>
                    </>
                  )}
                </div>
              </div>
            )}
          </Card>
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-4 lg:min-h-0">
          {/* Income this month */}
          <Card className="order-4 lg:order-none px-4 py-3 shrink-0 lg:h-[202px]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {headerIcon(Coins, "bg-primary/10 text-primary")}
                <div className="min-w-0"><h2 className="text-base xl:text-lg font-bold tracking-tight text-foreground leading-tight">{D.income}</h2><p className="text-xs text-muted-foreground">{rangeLabel}</p></div>
              </div>
              <button onClick={() => navigate("/finances")} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary text-primary-foreground px-2.5 py-2 text-xs font-semibold hover:opacity-90">
                {D.finances} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {appts.isPending || incomeQ.isPending ? <Skeleton className="mt-3 h-14 w-full" /> : incomeQ.error ? (
              <div className="mt-3"><SectionError text={D.error} retryLabel={D.retry} retry={() => incomeQ.refetch()} /></div>
            ) : (
              <>
                <p className="mt-3 text-[30px] font-bold leading-tight tabular-nums text-foreground whitespace-nowrap">{money(expectedIncome)}</p>
                <p className="text-xs text-muted-foreground">{D.expected}</p>
                {progress !== null && (
                  <div role="progressbar" aria-label={D.income} aria-valuenow={Math.min(100, progress)} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-success" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
                  </div>
                )}
                <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                  <span className="font-semibold text-foreground">{money(income)}</span> {D.received}{progress !== null && ` · ${progress}% ${D.ofExpected}`}
                </p>
              </>
            )}

          </Card>

          {/* Needs attention */}
          <Card id="needs-attention" className="order-3 lg:order-none flex flex-col lg:flex-1 lg:min-h-0 overflow-hidden scroll-mt-20">
            <div className="px-4 pt-3 pb-2 flex items-center gap-2.5 shrink-0">
              {headerIcon(Bell, "bg-primary/10 text-primary")}
              <h2 className="text-base xl:text-lg font-bold tracking-tight text-foreground flex-1">{D.attention}</h2>
              {!attentionPending && !attentionError && categories.length > 0 && (
                <span className="h-6 min-w-6 px-2 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center tabular-nums">{categories.length}</span>
              )}
            </div>
            <div className="flex-1 min-h-0 flex flex-col px-3 pb-3 pt-1 gap-2 overflow-y-auto">
              {attentionPending ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />) : attentionError ? (
                <SectionError text={D.error} retryLabel={D.retry} />
              ) : categories.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 px-3 py-6">
                  <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center"><ClipboardCheck className="h-7 w-7 text-primary" /></div>
                  <p className="text-base font-bold text-foreground">{D.allTitle}</p>
                  <p className="text-sm text-muted-foreground">{D.allDesc}</p>
                </div>
              ) : categories.map((c) => {
                const open = openKey === c.key;
                return (
                  <div key={c.key} className={cn("dashboard-attention-row rounded-2xl flex flex-col", open && "min-h-0 shrink")}>
                    <button
                      data-testid={`att-${c.key}-toggle`}
                      aria-expanded={open}
                      aria-controls={`att-${c.key}`}
                      onClick={() => setOpenKey(open ? null : c.key)}
                      className="w-full text-left flex items-center gap-2.5 px-3 py-2.5 hover:bg-muted/40 rounded-2xl shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className={cn("h-10 w-10 rounded-full flex items-center justify-center shrink-0", c.tone)}><c.icon className="h-4 w-4" /></div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm xl:text-base font-bold tracking-tight text-foreground leading-tight">{c.title} <span className="ml-1 inline-flex px-2 rounded-full bg-muted text-xs tabular-nums">{c.count}</span></p>
                        <p className="text-xs text-muted-foreground leading-snug">{c.sub}</p>
                      </div>
                      <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform shrink-0", open && "rotate-180")} />
                    </button>
                    {open && (
                      <div id={`att-${c.key}`} data-testid={`att-${c.key}`} className="min-h-0 max-h-72 overflow-y-auto border-t border-border">
                        <ul className="divide-y divide-border">
                          {c.rows.slice(0, c.limit ?? 5).map((r) => (
                            <li key={r.id}>
                              <button onClick={r.onClick} className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-muted/40">
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-foreground break-words">{r.title}</p>
                                  {r.meta && <p className="text-xs text-muted-foreground">{r.meta}</p>}
                                </div>
                                {r.amount && <span className="text-sm font-bold tabular-nums whitespace-nowrap text-foreground">{r.amount}</span>}
                                {r.action && <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary whitespace-nowrap"><CalendarPlus className="h-3.5 w-3.5" />{r.action}</span>}
                              </button>
                            </li>
                          ))}
                        </ul>
                        {c.note && <p data-testid={`att-${c.key}-note`} className="px-3 py-2 text-xs text-muted-foreground border-t border-border">{c.note}</p>}
                        {c.footer && <p data-testid={`att-${c.key}-footer`} className="px-3 py-2 text-xs font-medium text-muted-foreground border-t border-border">{c.footer}</p>}
                        {(c.key === "unpaid" ? !!c.canViewAll && c.count > 0 : c.count > (c.limit ?? 5)) && (
                          <button data-testid={`att-${c.key}-view-all`} onClick={() => onOpenWidget(`${c.key}_view_all`, c.viewAll)} className="w-full px-3 py-2 text-xs font-semibold text-primary text-left border-t border-border hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            {D.viewAll}{c.key === "unpaid" ? "" : ` (${c.count})`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
