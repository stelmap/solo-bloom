/**
 * CHILD-03: who a meeting on a child's card is for.
 * The meeting always stays one row on the child's client id with one price; these two
 * fields only name the people. Adults and old rows are "client only" and send nothing extra.
 */
import { activeLinks, type GuardianLink } from "@/lib/childGuardians";

export interface MeetingParticipants { includes_child: boolean; guardian_link_ids: string[] }
export const CLIENT_ONLY: MeetingParticipants = { includes_child: true, guardian_link_ids: [] };

export function participantsOf(row: any): MeetingParticipants {
  const ids = Array.isArray(row?.guardian_link_ids) ? (row.guardian_link_ids as string[]).filter(Boolean) : [];
  return { includes_child: ids.length === 0 ? true : row?.includes_child !== false, guardian_link_ids: ids };
}

export const isClientOnly = (p: MeetingParticipants) => p.includes_child && p.guardian_link_ids.length === 0;

export function sameParticipants(a: MeetingParticipants, b: MeetingParticipants): boolean {
  return a.includes_child === b.includes_child && a.guardian_link_ids.length === b.guardian_link_ids.length
    && [...a.guardian_link_ids].sort().join() === [...b.guardian_link_ids].sort().join();
}

export type FamilyKind = "client" | "guardians" | "joint";
export const familyKind = (p: MeetingParticipants): FamilyKind =>
  p.guardian_link_ids.length === 0 ? "client" : p.includes_child ? "joint" : "guardians";

export const participantCount = (p: MeetingParticipants) => (p.includes_child ? 1 : 0) + p.guardian_link_ids.length;

/** Columns to write. A plain client meeting writes nothing, so adult saves stay byte-identical. */
export function participantFields(p: MeetingParticipants, force = false): Partial<MeetingParticipants> {
  if (isClientOnly(p) && !force) return {};
  return { includes_child: p.includes_child, guardian_link_ids: [...p.guardian_link_ids] };
}

/** Every chosen guardian is a link of this very child (archived ones included: they may be history). */
export function participantsFitClient(p: MeetingParticipants, clientId: string, links: GuardianLink[]): boolean {
  if (p.guardian_link_ids.length === 0) return p.includes_child;
  const own = new Set(links.filter((l) => l.client_id === clientId).map((l) => l.id));
  return !!clientId && p.guardian_link_ids.every((id) => own.has(id));
}

/** Tick or untick one person. The last person can never be unticked: a meeting is always for someone. */
export function toggleParticipant(p: MeetingParticipants, who: "child" | string): MeetingParticipants {
  const next: MeetingParticipants = who === "child"
    ? { includes_child: !p.includes_child, guardian_link_ids: [...p.guardian_link_ids] }
    : { includes_child: p.includes_child, guardian_link_ids: p.guardian_link_ids.includes(who) ? p.guardian_link_ids.filter((id) => id !== who) : [...p.guardian_link_ids, who] };
  return participantCount(next) === 0 ? p : next;
}

/** Links offered in the tick-list: the child's active ones, plus any already on this meeting (kept as history). */
export function selectableLinks(clientId: string, links: GuardianLink[], current: MeetingParticipants): GuardianLink[] {
  return links.filter((l) => l.client_id === clientId && l.guardian && (!l.archived_at || current.guardian_link_ids.includes(l.id)))
    .sort((a, b) => (a.guardian!.full_name).localeCompare(b.guardian!.full_name) || a.id.localeCompare(b.id));
}

export interface FamilyLine { key: string; clientId: string; linkId: string; name: string; relationship: GuardianLink; childName: string }

/**
 * Extra picker lines: one per active guardian link of every listed child.
 * A guardian linked to two siblings gets one line per child, so the case is never ambiguous.
 * Lines are built only from explicit links — never by matching a name, email or phone.
 */
export function familyLines(clients: Array<{ id: string; name: string; is_child?: boolean }>, links: GuardianLink[]): Map<string, FamilyLine[]> {
  const byClient = new Map<string, FamilyLine[]>();
  const listed = new Map(clients.filter((c) => c.is_child).map((c) => [c.id, c]));
  for (const l of activeLinks(links)) {
    const child = listed.get(l.client_id);
    if (!child || !l.guardian || l.guardian.archived_at) continue;
    const arr = byClient.get(child.id) ?? [];
    arr.push({ key: `${child.id}:${l.id}`, clientId: child.id, linkId: l.id, name: l.guardian.full_name, relationship: l, childName: child.name });
    byClient.set(child.id, arr);
  }
  for (const arr of byClient.values()) arr.sort((a, b) => a.name.localeCompare(b.name) || a.linkId.localeCompare(b.linkId));
  return byClient;
}

export interface ParticipantText { partChild: string; partArchived: string; partUnknown: string }

/**
 * Short label after the child's name on calendar cards: "" for a child-only meeting,
 * "мати" / "мати, батько" for guardians only, "дитина + мати" for a joint one.
 */
export function participantLabel(p: MeetingParticipants, linksById: Map<string, GuardianLink>, relationLabel: (l: GuardianLink) => string, text: ParticipantText): string {
  if (p.guardian_link_ids.length === 0) return "";
  const rels = p.guardian_link_ids.map((id) => { const l = linksById.get(id); return l ? relationLabel(l).toLowerCase() : text.partUnknown.toLowerCase(); });
  return (p.includes_child ? `${text.partChild.toLowerCase()} + ` : "") + rels.join(", ");
}

/** Full names for the meeting card: "Софія Коваль (дитина), Олена Коваль (мати)". */
export function participantNames(p: MeetingParticipants, childName: string, linksById: Map<string, GuardianLink>, relationLabel: (l: GuardianLink) => string, text: ParticipantText): string[] {
  const out: string[] = [];
  if (p.includes_child) out.push(`${childName} (${text.partChild.toLowerCase()})`);
  for (const id of p.guardian_link_ids) {
    const l = linksById.get(id);
    if (!l?.guardian) { out.push(text.partUnknown); continue; }
    out.push(`${l.guardian.full_name} (${relationLabel(l).toLowerCase()}${l.archived_at ? `, ${text.partArchived}` : ""})`);
  }
  return out;
}

/** Database refusals of the participant check, by code; null for any other error. */
export function familyErrorCode(e: any): "archived" | "invalid" | null {
  const m = String(e?.message ?? e ?? "");
  if (m.includes("FAMILY_PARTICIPANT_ARCHIVED")) return "archived";
  if (/FAMILY_PARTICIPANT/.test(m)) return "invalid";
  return null;
}
