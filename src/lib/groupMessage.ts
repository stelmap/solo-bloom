// Who a group message may go to. Mirrors the server rule (send-group-email/message.ts):
// members still in this group whose client is not archived; the server decides again.
import { noteToPlainText } from "@/lib/richText";

export type MessageMember = { id: string; group_id: string; client_id: string; left_at?: string | null; clients?: { id?: string; name?: string | null; email?: string | null; status?: string | null } | null };

/** Members of exactly this group who are still in it, one row per client. */
export function activeGroupMembers<T extends MessageMember>(members: T[], groupId: string): T[] {
  const seen = new Set<string>();
  return (members ?? []).filter(m => m.group_id === groupId && !m.left_at && !!m.client_id && !seen.has(m.client_id) && !!seen.add(m.client_id));
}
export const canBeWritten = (m: MessageMember) => !!m.clients && m.clients.status !== "archived" && !!m.clients.email?.trim();
export function messageRecipients<T extends MessageMember>(members: T[], groupId: string): { reachable: T[]; unreachable: T[] } {
  const active = activeGroupMembers(members, groupId).filter(m => m.clients && m.clients.status !== "archived");
  return { reachable: active.filter(canBeWritten), unreachable: active.filter(m => !canBeWritten(m)) };
}
/** Selection limited to reachable members of this group; anything else is dropped. */
export const chosenRecipientIds = (reachable: MessageMember[], selected: Set<string>) => reachable.map(m => m.client_id).filter(id => selected.has(id));
export const messageIsEmpty = (html: string) => !noteToPlainText(html).replace(/\u00a0/g, " ").trim();
export const canSendMessage = (subject: string, html: string, recipients: number, linkOk: boolean) => !!subject.trim() && !messageIsEmpty(html) && recipients > 0 && linkOk;
