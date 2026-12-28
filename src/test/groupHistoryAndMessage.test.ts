import { describe, expect, it } from "vitest";
import { buildRegistrationTimeline, emailState, type EmailEvent } from "@/lib/groupRegistrationHistory";
import { activeGroupMembers, canSendMessage, chosenRecipientIds, messageRecipients } from "@/lib/groupMessage";
import { groupHistoryText } from "@/i18n/groupHistoryText";

const mail = (over: Partial<EmailEvent>): EmailEvent => ({ message_id: "m1", event_type: "participation_confirmed", subject: null, recipient_role: "applicant", status: "sent", error_code: null, created_at: "2026-12-28T17:37:40Z", ...over });
const reg = { id: "r1", status: "confirmed", submitted_at: "2026-12-28T16:00:00Z", decision_at: "2026-12-28T17:30:44Z", transferred_at: null };

describe("application history", () => {
  it("lists stored application events and linked emails in time order", () => {
    const t = buildRegistrationTimeline(reg, [mail({}), mail({ message_id: "m0", event_type: "application_received", created_at: "2026-12-28T16:00:05Z" })]);
    expect(t.map(i => (i.kind === "status" ? i.event : i.type))).toEqual(["received", "application_received", "confirmed", "participation_confirmed"]);
  });
  it("never invents an email: a confirmed application without records has only its own events", () => {
    const t = buildRegistrationTimeline(reg, []);
    expect(t.every(i => i.kind === "status")).toBe(true);
    expect(t).toHaveLength(2);
  });
  it("a pending application shows no decision; a decision without a saved time is not shown", () => {
    expect(buildRegistrationTimeline({ ...reg, status: "pending", decision_at: null }).map(i => i.id)).toEqual(["received"]);
    expect(buildRegistrationTimeline({ ...reg, decision_at: null }).map(i => i.id)).toEqual(["received"]);
  });
  it("shows recorded status truthfully: sent is 'accepted', never delivered; failures stay failures", () => {
    expect(["pending", "sent", "suppressed", "failed", "dlq", "bounced", "complained", "weird", null].map(emailState))
      .toEqual(["queued", "accepted", "suppressed", "failed", "failed", "bounced", "complained", "unknown", "unknown"]);
    for (const l of ["uk", "en", "ru", "pl", "de", "fr"]) expect(groupHistoryText(l).state.accepted).not.toMatch(/deliver|доставлен|zugestellt|dostarcz|distribu/i);
  });
  it("custom subject only for group messages; unknown types and roles are labelled unknown; duplicates collapse", () => {
    const t = buildRegistrationTimeline(reg, [
      mail({ message_id: "a", event_type: "group_message", subject: "Зміна часу", recipient_role: "participant" }),
      mail({ message_id: "a", event_type: "group_message", subject: "Зміна часу" }),
      mail({ message_id: "b", event_type: "something_else", subject: "x", recipient_role: "nobody", status: "failed" }),
    ]).filter(i => i.kind === "email") as any[];
    expect(t.map(i => [i.type, i.subject, i.role, i.state])).toEqual([["group_message", "Зміна часу", "participant", "accepted"], ["unknown", null, "unknown", "failed"]]);
  });
  it("six languages carry the same keys", () => {
    const keys = (o: any): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v).map(x => `${k}.${x}`) : [k]));
    const base = keys(groupHistoryText("en")).sort();
    for (const l of ["uk", "ru", "pl", "de", "fr"]) expect(keys(groupHistoryText(l)).sort()).toEqual(base);
    expect(groupHistoryText("uk").title).toBe("Історія подій та повідомлень");
  });
});

describe("group participants and message recipients", () => {
  const m = (id: string, group_id: string, over: any = {}) => ({ id: `m-${id}`, group_id, client_id: id, left_at: null, clients: { id, name: id, email: `${id}@example.test`, status: "active" }, ...over });
  const rows = [m("a1", "A"), m("a2", "A", { clients: { id: "a2", name: "a2", email: "", status: "active" } }), m("a3", "A", { left_at: "2026-12-01T00:00:00Z" }),
    m("a4", "A", { clients: { id: "a4", name: "a4", email: "a4@example.test", status: "archived" } }), m("b1", "B"), m("a1", "A", { id: "dup" })];
  it("a group lists only its own members who are still in it, once each", () => {
    expect(activeGroupMembers(rows, "A").map(x => x.client_id)).toEqual(["a1", "a2", "a4"]);
    expect(activeGroupMembers(rows, "B").map(x => x.client_id)).toEqual(["b1"]);
  });
  it("recipients: this group only, not archived, with an email; selection cannot add outsiders", () => {
    const { reachable, unreachable } = messageRecipients(rows, "A");
    expect(reachable.map(x => x.client_id)).toEqual(["a1"]);
    expect(unreachable.map(x => x.client_id)).toEqual(["a2"]);
    expect(chosenRecipientIds(reachable, new Set(["a1", "b1", "a4", "zzz"]))).toEqual(["a1"]);
    expect(messageRecipients(rows, "B").reachable.map(x => x.client_id)).toEqual(["b1"]);
  });
  it("sending needs a subject, a non-empty body, at least one recipient and a valid link", () => {
    expect(canSendMessage("Тема", "<p>Текст</p>", 1, true)).toBe(true);
    expect(canSendMessage(" ", "<p>Текст</p>", 1, true)).toBe(false);
    expect(canSendMessage("Тема", "<p> </p>", 1, true)).toBe(false);
    expect(canSendMessage("Тема", "", 1, true)).toBe(false);
    expect(canSendMessage("Тема", "<p>Текст</p>", 0, true)).toBe(false);
    expect(canSendMessage("Тема", "<p>Текст</p>", 1, false)).toBe(false);
  });
});
