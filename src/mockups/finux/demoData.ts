/** FIN-UX-01 fictional data. No real client, payment or visitor is represented. */
import type { ExpenseRow, FunnelInput, MeetingRow, MonthInput, NewClient, Receipt } from "@/lib/finUx";

export const DEMO_MONTH = "2026-12";
export const DEMO_AS_OF = "2026-12-16";
export type Scenario = "base" | "afterPayment" | "covered" | "noExpenses" | "missing" | "future";
export const SCENARIOS: Scenario[] = ["base", "afterPayment", "covered", "noExpenses", "missing", "future"];

const E = "EUR";
const expenses: ExpenseRow[] = [
  { id: "e1", date: "2026-12-01", amount: 200, currency: E, paid: true, category: "rent" },
  { id: "e2", date: "2026-12-05", amount: 100, currency: E, paid: true, category: "supervision" },
  { id: "e3", date: "2026-12-20", amount: 150, currency: E, paid: false, category: "training" },
  { id: "e4", date: "2026-12-22", amount: 90, currency: E, paid: false, category: "marketing" },
  { id: "e5", date: "2026-12-28", amount: 60, currency: E, paid: false, category: "software" },
];
const ind = (n: number, day: string, paid: number, extra: Partial<MeetingRow> = {}): MeetingRow =>
  ({ id: `m${n}`, date: `2026-12-${day}`, currency: E, price: 60, paid, status: "completed", kind: "individual", label: `Client ${String.fromCharCode(64 + n)}`, ...extra });
const meetings: MeetingRow[] = [
  ind(1, "02", 60), ind(2, "03", 60), ind(3, "04", 60), ind(4, "08", 60), ind(5, "09", 60), ind(6, "10", 60),
  ind(7, "11", 0), ind(8, "15", 0),
  ind(9, "14", 0, { prepaid: true }), // paid in November, no new money in December
  { id: "g1", date: "2026-12-12", currency: E, price: 60, paid: 60, status: "completed", kind: "group", participants: 3, label: "Group · 3 × €20" },
  { id: "c1", date: "2026-12-07", currency: E, price: 60, paid: 0, status: "cancelled", kind: "individual", label: "Client J" },
];
const receipts: Receipt[] = [
  ...["02", "03", "04", "08", "09", "10"].map((d, i): Receipt => ({ id: `r${i + 1}`, date: `2026-12-${d}`, amount: 60, currency: E, kind: "receipt", label: `Client ${String.fromCharCode(65 + i)}` })),
  { id: "r7", date: "2026-12-12", amount: 60, currency: E, kind: "receipt", label: "Group · 3 × €20" },
];

export function demoMonth(s: Scenario): MonthInput {
  const base: MonthInput = { month: DEMO_MONTH, asOf: DEMO_AS_OF, currency: E, receipts, expenses, meetings };
  if (s === "afterPayment") return {
    ...base,
    receipts: [...receipts, { id: "r8", date: "2026-12-16", amount: 120, currency: E, kind: "receipt", label: "Client G + Client H" }],
    meetings: meetings.map((m) => (m.id === "m7" || m.id === "m8" ? { ...m, paid: 60 } : m)),
  };
  if (s === "covered") return {
    ...base,
    receipts: [...receipts, { id: "r8", date: "2026-12-16", amount: 120, currency: E, kind: "receipt" }, { id: "r9", date: "2026-12-16", amount: 60, currency: E, kind: "receipt" }],
    meetings: [...meetings.map((m) => (m.id === "m7" || m.id === "m8" ? { ...m, paid: 60 } : m)), ind(10, "16", 60)],
  };
  if (s === "noExpenses") return { ...base, expenses: [], expensesConfirmedNone: true };
  if (s === "missing") return { ...base, expenses: [] };
  if (s === "future") return { ...base, meetings: [...meetings, ind(11, "21", 0, { status: "scheduled" }), ind(12, "23", 0, { status: "scheduled" })] };
  return base;
}

export const DEMO_TREND = [
  { m: "2026-07", received: 780, paid: 540 }, { m: "2026-08", received: 420, paid: 480 }, { m: "2026-09", received: 840, paid: 560 },
  { m: "2026-10", received: 900, paid: 610 }, { m: "2026-11", received: 720, paid: 590 }, { m: "2026-12", received: 420, paid: 300 },
];

export const DEMO_SOURCES = [
  { id: "s-client", key: "clientReferral", type: "referral" }, { id: "s-colleague", key: "colleagueReferral", type: "referral" },
  { id: "s-google", key: "google", type: "organic_search" }, { id: "s-instagram", key: "instagram", type: "social" },
  { id: "s-facebook", key: "facebook", type: "social" }, { id: "s-telegram", key: "telegram", type: "social" },
  { id: "s-whatsapp", key: "whatsapp", type: "social" }, { id: "s-viber", key: "viber", type: "social" },
  { id: "s-tiktok", key: "tiktok", type: "social" }, { id: "s-website", key: "website", type: "website" },
  { id: "s-solobizz", key: "soloBizz", type: "directory" }, { id: "s-platform", key: "platform", type: "directory" },
  { id: "s-other", key: "other", type: "other" }, { id: "s-unknown", key: "unknown", type: "other" },
] as const;

export const DEMO_NEW_CLIENTS: NewClient[] = [
  { id: "n1", createdOn: "2026-12-02", sourceId: "s-client" }, { id: "n2", createdOn: "2026-12-03", sourceId: "s-client" },
  { id: "n3", createdOn: "2026-12-05", sourceId: "s-client" }, { id: "n4", createdOn: "2026-12-08", sourceId: "s-instagram" },
  { id: "n5", createdOn: "2026-12-09", sourceId: "s-instagram" }, { id: "n6", createdOn: "2026-12-11", sourceId: "s-google" },
  { id: "n7", createdOn: "2026-12-12", sourceId: null }, { id: "n8", createdOn: "2026-12-15", sourceId: null },
];

export type PublicState = "data" | "unpublished" | "noVisitors" | "noBookings" | "unavailable";
export const PUBLIC_STATES: PublicState[] = ["data", "unpublished", "noVisitors", "noBookings", "unavailable"];
export interface PublicDemo { published: boolean; page: FunnelInput & { pending: number | null; cancelled: number | null; existingClients: number | null; appointments: number | null }; direct: { opens: number | null; requests: number | null; confirmedClients: number | null; newClients: number | null; existingClients: number | null } }
export function demoPublic(s: PublicState): PublicDemo {
  const data: PublicDemo = {
    published: true,
    page: { visitors: 46, pageViews: 71, bookingClicks: 12, requests: 6, confirmedClients: 4, newClients: 3, existingClients: 1, pending: 1, cancelled: 1, appointments: 5 },
    direct: { opens: 18, requests: 5, confirmedClients: 4, newClients: 1, existingClients: 3 },
  };
  const none = { visitors: null, pageViews: null, bookingClicks: null, requests: null, confirmedClients: null, newClients: null, existingClients: null, pending: null, cancelled: null, appointments: null };
  if (s === "unpublished") return { published: false, page: none, direct: data.direct };
  if (s === "noVisitors") return { published: true, page: { visitors: 0, pageViews: 0, bookingClicks: 0, requests: 0, confirmedClients: 0, newClients: 0, existingClients: 0, pending: 0, cancelled: 0, appointments: 0 }, direct: data.direct };
  if (s === "noBookings") return { published: true, page: { ...data.page, bookingClicks: 3, requests: 0, confirmedClients: 0, newClients: 0, existingClients: 0, pending: 0, cancelled: 0, appointments: 0 }, direct: data.direct };
  if (s === "unavailable") return { published: true, page: none, direct: { opens: null, requests: 5, confirmedClients: 4, newClients: 1, existingClients: 3 } };
  return data;
}
