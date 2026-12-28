// Timeline of one group application: what is stored on the application itself plus
// email records linked to exactly this application. Nothing is inferred: an email is
// listed only when a record exists, and its status is shown as recorded.
export type EmailEvent = { message_id: string; event_type: string | null; subject: string | null; recipient_role: string | null; status: string; error_code: string | null; created_at: string };
export type EmailState = "queued" | "accepted" | "suppressed" | "failed" | "bounced" | "complained" | "unknown";
export type TimelineItem =
  | { kind: "status"; id: string; at: string; event: "received" | "confirmed" | "waitlisted" | "rejected" | "transferred" }
  | { kind: "email"; id: string; at: string; type: EmailType; subject: string | null; role: "applicant" | "participant" | "organizer" | "unknown"; state: EmailState };
export type EmailType = "application_received" | "participation_confirmed" | "application_rejected" | "application_waitlisted" | "organizer_notification" | "group_message" | "unknown";

const TYPES: EmailType[] = ["application_received", "participation_confirmed", "application_rejected", "application_waitlisted", "organizer_notification", "group_message"];
const ROLES = ["applicant", "participant", "organizer"] as const;

/** The send log records provider acceptance, never arrival: "sent" is shown as accepted, not delivered. */
export function emailState(status: string | null | undefined): EmailState {
  switch (status) {
    case "pending": return "queued";
    case "sent": return "accepted";
    case "suppressed": return "suppressed";
    case "failed": case "dlq": return "failed";
    case "bounced": return "bounced";
    case "complained": return "complained";
    default: return "unknown";
  }
}

export function buildRegistrationTimeline(reg: { id: string; status: string; submitted_at?: string | null; decision_at?: string | null; transferred_at?: string | null }, emails: EmailEvent[] = []): TimelineItem[] {
  const items: TimelineItem[] = [];
  if (reg.submitted_at) items.push({ kind: "status", id: "received", at: reg.submitted_at, event: "received" });
  // Only the latest saved decision is known; earlier ones are not reconstructed.
  if (reg.decision_at && ["confirmed", "waitlisted", "rejected"].includes(reg.status))
    items.push({ kind: "status", id: "decision", at: reg.decision_at, event: reg.status as "confirmed" | "waitlisted" | "rejected" });
  if (reg.transferred_at) items.push({ kind: "status", id: "transferred", at: reg.transferred_at, event: "transferred" });
  const seen = new Set<string>();
  for (const e of emails) {
    if (!e?.message_id || !e.created_at || seen.has(e.message_id)) continue;
    seen.add(e.message_id);
    items.push({
      kind: "email", id: `email-${e.message_id}`, at: e.created_at,
      type: TYPES.includes(e.event_type as EmailType) ? (e.event_type as EmailType) : "unknown",
      subject: e.event_type === "group_message" && e.subject ? e.subject : null,
      role: (ROLES as readonly string[]).includes(e.recipient_role ?? "") ? (e.recipient_role as any) : "unknown",
      state: emailState(e.status),
    });
  }
  const rank = (i: TimelineItem) => (i.kind === "status" ? 0 : 1);
  return items.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime() || rank(a) - rank(b) || a.id.localeCompare(b.id));
}
