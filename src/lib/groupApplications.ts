/** UI filters map 1:1 to stored group_registrations.status values; no new statuses. */
export const APPLICATION_FILTERS = ["all", "pending", "confirmed", "rejected", "waitlisted"] as const;
export type ApplicationFilter = typeof APPLICATION_FILTERS[number];

export interface ApplicationRow { id: string; person_name: string; email: string; status: string; submitted_at: string }

export function filterApplications<T extends ApplicationRow>(rows: T[], filter: ApplicationFilter, query: string, order: "newest" | "oldest" = "newest"): T[] {
  const q = query.trim().toLowerCase();
  return rows
    .filter(r => filter === "all" || r.status === filter)
    .filter(r => !q || r.person_name?.toLowerCase().includes(q) || r.email?.toLowerCase().includes(q))
    .sort((a, b) => (Date.parse(b.submitted_at) - Date.parse(a.submitted_at)) * (order === "newest" ? 1 : -1));
}

export function countByStatus(rows: ApplicationRow[]): Record<ApplicationFilter, number> {
  const c = { all: rows.length, pending: 0, confirmed: 0, rejected: 0, waitlisted: 0 } as Record<ApplicationFilter, number>;
  for (const r of rows) if (r.status in c && r.status !== "all") c[r.status as ApplicationFilter]++;
  return c;
}

/** Actions offered for a status — mirrors the existing UI (decisions only on new or waitlisted applications). */
export function allowedDecisions(status: string): Array<"confirm" | "waitlist" | "reject"> {
  if (status === "pending") return ["confirm", "waitlist", "reject"];
  if (status === "waitlisted") return ["confirm", "reject"];
  return [];
}

/**
 * Asks the server to email the organizer about a saved application. Runs only
 * when the save returned an ID (a repeated submission returns none), retries
 * transient failures, and never throws: the server dedupes by application ID.
 */
export async function notifyOrganizerOfApplication(
  registrationId: unknown, email: string,
  invoke: (body: { registrationId: string; email: string }) => Promise<{ data?: any; error?: any }>,
  attempts = 3, wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<"sent" | "skipped" | "failed"> {
  if (typeof registrationId !== "string" || !registrationId) return "skipped";
  for (let i = 0; i < attempts; i++) {
    try {
      const { error } = await invoke({ registrationId, email });
      if (!error) return "sent";
      const status = Number(error?.context?.status ?? 0);
      if (status >= 400 && status < 500) return "failed"; // refused: retrying cannot help
    } catch { /* network error: retry */ }
    if (i < attempts - 1) await wait(1500 * (i + 1));
  }
  return "failed";
}

export type PendingApplicationRow = { id: string; groupId: string; person: string; groupName: string; submittedAt: string };
/** Dashboard "Needs attention": applications still awaiting a decision, in groups that are not deleted, newest first. */
export function pendingApplicationRows(regs: any[]): PendingApplicationRow[] {
  const seen = new Set<string>();
  return (regs ?? [])
    .filter((r) => r?.status === "pending" && r.groups && r.groups.lifecycle_status !== "deleted" && !seen.has(r.id) && !!seen.add(r.id))
    .map((r) => ({ id: r.id, groupId: r.group_id, person: r.person_name ?? "", groupName: r.groups.name ?? "", submittedAt: r.submitted_at }))
    .sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
}

/** Groups > Applications for one group. */
export const groupApplicationsPath = (groupId: string) => `/groups/${groupId}?tab=applications`;
/** Where "all pending applications" leads: the one group they belong to, otherwise the Groups list. */
export function pendingApplicationsPath(rows: PendingApplicationRow[]): string {
  return new Set(rows.map((r) => r.groupId)).size === 1 ? groupApplicationsPath(rows[0].groupId) : "/groups";
}
