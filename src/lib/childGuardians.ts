/**
 * CHILD-01/02: pure rules for child clients and their guardian contacts.
 * A permission is only what the owner ticked for this child — never derived from the relationship.
 */
export const GUARDIAN_RELATIONSHIPS = ["mother", "father", "grandmother", "grandfather", "guardian", "other"] as const;
export type GuardianRelationship = (typeof GUARDIAN_RELATIONSHIPS)[number];

export const GUARDIAN_PERMISSIONS = ["is_primary", "is_payer", "receives_reminders", "is_verified_representative"] as const;
export type GuardianPermission = (typeof GUARDIAN_PERMISSIONS)[number];
export type GuardianPermissions = Record<GuardianPermission, boolean>;

export const NO_PERMISSIONS: GuardianPermissions = {
  is_primary: false, is_payer: false, receives_reminders: false, is_verified_representative: false,
};

export interface GuardianContact {
  id: string; full_name: string; email: string | null; phone: string | null;
  communication_language: string | null; notes: string | null; archived_at: string | null;
}
export interface GuardianLink extends GuardianPermissions {
  id: string; client_id: string; guardian_id: string;
  relationship: GuardianRelationship; relationship_other: string | null;
  verified_at: string | null; verified_note: string | null;
  archived_at: string | null; archive_reason: string | null;
  /** CHILD-07: the practitioner's own reminder; null = off. Not a permission and never sent to the guardian. */
  parent_meeting_every?: number | null; parent_meeting_since?: string | null; parent_meeting_joint?: boolean;
  guardian: GuardianContact | null;
}

/** Permissions for a new link: whatever was passed explicitly, everything else off. */
export function newLinkPermissions(_relationship: GuardianRelationship, chosen: Partial<GuardianPermissions> = {}): GuardianPermissions {
  const out = { ...NO_PERMISSIONS };
  for (const k of GUARDIAN_PERMISSIONS) if (chosen[k] === true) out[k] = true;
  return out;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "" is allowed (date of birth is optional). Otherwise a real calendar date, 1900-01-01 … today. */
export function validDateOfBirth(value: string, today: string): boolean {
  if (!value) return true;
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return false;
  return value >= "1900-01-01" && value <= today;
}

/** Full years between two ISO dates; null when unknown or invalid. */
export function ageOn(dateOfBirth: string | null | undefined, today: string): number | null {
  if (!dateOfBirth || !validDateOfBirth(dateOfBirth, today)) return null;
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

export interface GuardianInput { full_name: string; email: string; phone: string }
export type GuardianInputError = "name" | "email" | null;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function guardianInputError(input: GuardianInput): GuardianInputError {
  const name = input.full_name.trim();
  if (!name || name.length > 200) return "name";
  const email = input.email.trim();
  if (email && (!EMAIL.test(email) || email.length > 320)) return "email";
  return null;
}

export const activeLinks = <T extends { archived_at: string | null }>(links: T[]): T[] => links.filter((l) => !l.archived_at);

/** Active links only, primary contact first, then by name. Archived links never appear in a summary. */
export function sortedActiveLinks(links: GuardianLink[]): GuardianLink[] {
  return activeLinks(links).slice().sort((a, b) =>
    Number(b.is_primary) - Number(a.is_primary)
    || (a.guardian?.full_name ?? "").localeCompare(b.guardian?.full_name ?? "")
    || a.id.localeCompare(b.id));
}

/** "Name (relation), Name (relation) +1" for cards and lists. */
export function guardianSummary(links: GuardianLink[], relationLabel: (l: GuardianLink) => string, max = 2): string {
  const list = sortedActiveLinks(links).filter((l) => l.guardian);
  const shown = list.slice(0, max).map((l) => `${l.guardian!.full_name} (${relationLabel(l)})`);
  const rest = list.length - shown.length;
  return shown.join(", ") + (rest > 0 ? ` +${rest}` : "");
}

/** Contacts of this practice that can still be linked to the child (not archived, not already linked). */
export function reusableContacts(contacts: GuardianContact[], childLinks: GuardianLink[]): GuardianContact[] {
  const taken = new Set(activeLinks(childLinks).map((l) => l.guardian_id));
  return contacts.filter((c) => !c.archived_at && !taken.has(c.id));
}
