/**
 * ENG-01 — turns rows the app already loads into the verified facts achievements are judged on.
 * Money per month comes from the existing month calculation (buildMonthInput → monthFigures), so
 * an achievement can never disagree with the finance screens. Demo rows never count.
 */
import { monthFigures } from "./finUx";
import { buildMonthInput } from "./finUxAdapter";
import { shiftMonth, type GrowthFacts, type MonthFact } from "./growth";
import { bookingFigures, type BookingRequestLite } from "./publicPageStats";

type Row = Record<string, any>;
const day = (v: unknown) => String(v ?? "").slice(0, 10);
const real = (r: Row) => !r.is_demo;
export const MAX_MONTHS = 60;

export interface PublicFacts {
  published: boolean; publishedOn: string | null;
  /** Rows of get_my_public_page_stats over the whole measured period; null = could not be read. */
  stats: Array<{ event_type: string; visitors: number; first_day: string | null }> | null;
  /** Booking requests of the practice; null = could not be read. */
  requests: BookingRequestLite[] | null;
}

export function buildGrowthFacts(a: { today: string; income: Row[]; expenses: Row[]; appointments: Row[]; debts: Row[]; clients: Row[]; pub: PublicFacts | null }): GrowthFacts {
  const income = a.income.filter(real); const expenses = a.expenses.filter(real); const appointments = a.appointments.filter(real); const clients = a.clients.filter(real);
  const month = a.today.slice(0, 7);

  const receipts = income.filter((i) => (i.status ?? "confirmed") === "confirmed" && i.source !== "prepayment_withdrawal" && Number(i.amount) > 0 && i.date && day(i.date) <= a.today).map((i) => day(i.date)).sort();
  const done = appointments.filter((m) => m.status === "completed" && m.scheduled_at && day(m.scheduled_at) <= a.today);
  const groupDays = done.filter((m) => !!m.group_session_id).map((m) => day(m.scheduled_at)).sort();

  // Months from the first recorded money movement up to now, capped.
  const starts = [...receipts, ...expenses.filter((e) => !e.is_template && e.date).map((e) => day(e.date))].map((d) => d.slice(0, 7)).filter((m) => m <= month).sort();
  let first = starts[0] ?? month; if (first < shiftMonth(month, -(MAX_MONTHS - 1))) first = shiftMonth(month, -(MAX_MONTHS - 1));
  const months: MonthFact[] = [];
  for (let m = first; m <= month; m = shiftMonth(m, 1)) {
    const complete = m < month;
    const [y, mo] = m.split("-").map(Number);
    const asOf = complete ? `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}` : a.today;
    const f = monthFigures(buildMonthInput({ month: m, asOf, currency: "practice", income, expenses, appointments, debts: a.debts }));
    months.push({ month: m, received: f.received, covered: f.coverage.state === "covered", complete });
  }

  const pub = a.pub;
  const views = pub?.stats ? pub.stats.filter((r) => r.event_type === "profile_view" || r.event_type === "booking_page_view") : null;
  // The same person is listed once per page and origin, so the largest single group is a safe lower bound.
  const visitors = views && views.length > 0 ? Math.max(...views.map((r) => Number(r.visitors) || 0)) : null;
  const created = new Map<string, string>(clients.map((c) => [String(c.id), String(c.created_at ?? "")]));
  const realClient = (r: BookingRequestLite) => !r.client_id || created.has(r.client_id);
  const requests = pub?.requests ? pub.requests.filter(realClient) : null;

  return {
    today: a.today,
    firstPaymentDate: receipts[0] ?? null,
    clientDates: clients.map((c) => day(c.created_at)).filter(Boolean).sort(),
    meetingDates: done.map((m) => day(m.scheduled_at)).sort(),
    firstGroupDate: groupDays[0] ?? null,
    months,
    published: !!pub?.published, publishedOn: pub?.published ? pub.publishedOn : null,
    visitors, firstVisitDay: views?.map((r) => r.first_day).filter(Boolean).sort()[0] ?? null,
    profileNewClients: requests ? bookingFigures(requests, created, "profile").newClients : null,
    onlineBookers: requests ? bookingFigures(requests, created).confirmedClients : null,
    // D10: the app stores no income goal of the owner's own; the break-even goal is never reused.
    goalMonths: null,
  };
}
