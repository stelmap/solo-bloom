/** Admin "Registrations and trial" list: pure classification, mirrors practice_access_state. */
export type RegistrationRow = {
  user_id: string;
  email: string | null;
  full_name: string | null;
  registered_at: string | null;
  trial_started_at: string | null;
  trial_ends_at: string | null;
  plan_code: string | null;
  on_trial: boolean | null;
  legacy_grant: boolean | null;
  access_until: string | null;
  subscription_status: string | null;
};

export type RegistrationStatus = "licence" | "paid" | "trial_active" | "trial_ended" | "no_trial";
export type RegistrationFilter = "all" | "trial_active" | "ending_soon" | "trial_ended" | "no_trial" | "paid_or_licence";

const DAY = 24 * 60 * 60 * 1000;
export const ENDING_SOON_DAYS = 3;
const UNPAID_CODES = new Set(["", "free", "expired", "trial"]);

/** Same priority as the access rules: licence, then paid plan, then trial. */
export function registrationStatus(r: RegistrationRow): RegistrationStatus {
  if (r.legacy_grant) return "licence";
  if (!r.on_trial && !UNPAID_CODES.has(String(r.plan_code ?? "").toLowerCase())) return "paid";
  if (r.on_trial) return "trial_active";
  return r.trial_ends_at ? "trial_ended" : "no_trial";
}

/** Whole days left until the trial end, rounded up, never negative; null when there is no trial date. */
export function trialDaysLeft(r: Pick<RegistrationRow, "trial_ends_at">, now: number): number | null {
  if (!r.trial_ends_at) return null;
  const end = new Date(r.trial_ends_at).getTime();
  if (Number.isNaN(end)) return null;
  return Math.max(0, Math.ceil((end - now) / DAY));
}

export function isEndingSoon(r: RegistrationRow, now: number): boolean {
  const left = trialDaysLeft(r, now);
  return registrationStatus(r) === "trial_active" && left !== null && left <= ENDING_SOON_DAYS;
}

export function filterRegistrations(
  rows: RegistrationRow[], opts: { search: string; filter: RegistrationFilter }, now: number,
): RegistrationRow[] {
  const q = opts.search.trim().toLowerCase();
  return rows.filter((r) => {
    const s = registrationStatus(r);
    if (opts.filter === "ending_soon" && !isEndingSoon(r, now)) return false;
    if (opts.filter === "paid_or_licence" && s !== "paid" && s !== "licence") return false;
    if (["trial_active", "trial_ended", "no_trial"].includes(opts.filter) && s !== opts.filter) return false;
    if (q && !((r.email ?? "").toLowerCase().includes(q) || (r.full_name ?? "").toLowerCase().includes(q))) return false;
    return true;
  });
}

/** Newest registration first; accounts without a date last. */
export function sortNewestFirst(rows: RegistrationRow[]): RegistrationRow[] {
  const t = (r: RegistrationRow) => (r.registered_at ? new Date(r.registered_at).getTime() : -Infinity);
  return [...rows].sort((a, b) => t(b) - t(a) || a.user_id.localeCompare(b.user_id));
}

export function registrationCounts(rows: RegistrationRow[], now: number) {
  const c = { total: rows.length, trial_active: 0, ending_soon: 0, trial_ended: 0, no_trial: 0, paid_or_licence: 0 };
  for (const r of rows) {
    const s = registrationStatus(r);
    if (s === "paid" || s === "licence") c.paid_or_licence++;
    else c[s]++;
    if (isEndingSoon(r, now)) c.ending_soon++;
  }
  return c;
}
