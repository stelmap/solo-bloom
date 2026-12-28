import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { handleGroupMessage, type Member } from "./message.ts";
import { sanitizeEmailHtml, safeHref } from "../_shared/email-html.ts";

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const OWNER_A = U(1), OWNER_B = U(2), GROUP_A = U(10), GROUP_B = U(20), NONCE = U(99);
const membersA: Member[] = [
  { client_id: U(101), registration_id: U(501), name: "Synthetic One", email: "one@example.test" },
  { client_id: U(102), name: "Synthetic Two", email: "two@example.test" },
  { client_id: U(103), name: "No Email", email: null },
  { client_id: U(104), name: "Archived", email: "arch@example.test", archived: true },
];
const membersB: Member[] = [{ client_id: U(201), name: "Other Group", email: "b@example.test" }];

function world(over: { fail?: string[]; suppress?: string[] } = {}) {
  const sends: { to: string; o: any }[] = []; const logs: string[] = [];
  const delivered = new Set<string>();
  const deps = {
    log: (l: string) => logs.push(l),
    getGroup: async (id: string, userId: string) =>
      id === GROUP_A && userId === OWNER_A ? { id, name: "Група A" } : id === GROUP_B && userId === OWNER_B ? { id, name: "Група B" } : null,
    getActiveMembers: async (groupId: string) => (groupId === GROUP_A ? membersA : membersB),
    send: async (_t: string, to: string, o: any) => {
      sends.push({ to, o });
      if (over.fail?.includes(to)) throw Object.assign(new Error(`rejected ${to}`), { code: "provider_rejected" });
      if (over.suppress?.includes(to)) return { sent: false, reason: "recipient_suppressed" };
      delivered.add(o.idempotencyKey);
      return { sent: true };
    },
  };
  return { deps, sends, logs, delivered };
}
const body = (over: Record<string, unknown> = {}) => ({ kind: "group_message", groupId: GROUP_A, nonce: NONCE, subject: "Зміна часу", html: "<p>Привіт <strong>усім</strong></p>", recipients: "all", ...over });

Deno.test("all: only this group's active, non-archived members; counts match per-recipient results", async () => {
  const w = world();
  const r = await handleGroupMessage(w.deps, OWNER_A, body(), "uk");
  assertEquals(r.status, 200);
  assertEquals(w.sends.map(s => s.to), ["one@example.test", "two@example.test"]);
  assertEquals([r.body.total, r.body.sent, r.body.noEmail, r.body.failed, r.body.suppressed], [3, 2, 1, 0, 0]);
  const o = w.sends[0].o;
  assertEquals(o.idempotencyKey, `group-msg-${NONCE}-${U(101)}`);
  assertEquals(o.log, { event_type: "group_message", recipient_role: "participant", owner_id: OWNER_A, group_id: GROUP_A, client_id: U(101), registration_id: U(501), subject: "Зміна часу" });
  assertEquals(o.templateData.subject, "Зміна часу");
});

Deno.test("selected: other groups' clients, archived members and unknown IDs are never written to", async () => {
  const w = world();
  const r = await handleGroupMessage(w.deps, OWNER_A, body({ recipients: [U(102), U(201), U(104), U(999)] }), "uk");
  assertEquals(w.sends.map(s => s.to), ["two@example.test"]);
  assertEquals([r.body.total, r.body.sent, r.body.ignored], [1, 1, 3]);
  const none = await handleGroupMessage(w.deps, OWNER_A, body({ recipients: [U(201)] }), "uk");
  assertEquals([none.status, none.body.error], [400, "no_recipients"]);
  assertEquals(w.sends.length, 1);
});

Deno.test("another owner cannot use the group; nothing is sent", async () => {
  const w = world();
  const r = await handleGroupMessage(w.deps, OWNER_B, body(), "uk");
  assertEquals([r.status, r.body.error, w.sends.length], [404, "not_found", 0]);
});

Deno.test("subject, body, recipients and a per-send key are required", async () => {
  const w = world();
  for (const [over, err] of [[{ subject: " " }, "subject_and_message_required"], [{ html: "<p> </p><br>" }, "subject_and_message_required"],
    [{ recipients: [] }, "recipients_required"], [{ recipients: undefined }, "recipients_required"], [{ nonce: "x" }, "nonce_required"], [{ link: "http://x.test" }, "link_must_be_https"]] as const) {
    const r = await handleGroupMessage(w.deps, OWNER_A, body(over as any), "uk");
    assertEquals([r.status, r.body.error], [400, err]);
  }
  assertEquals(w.sends.length, 0);
});

Deno.test("failed and suppressed recipients are reported as such, never as sent; logs carry no address", async () => {
  const w = world({ fail: ["one@example.test"], suppress: ["two@example.test"] });
  const r = await handleGroupMessage(w.deps, OWNER_A, body(), "uk");
  assertEquals([r.body.sent, r.body.failed, r.body.suppressed, r.body.noEmail], [0, 1, 1, 1]);
  assertEquals((r.body.results as any[]).map(x => x.result), ["failed", "suppressed", "no_email"]);
  assert(w.logs.length === 1 && !w.logs[0].includes("@") && w.logs[0].includes("provider_rejected"));
});

Deno.test("a repeated request reuses the same per-recipient keys", async () => {
  const w = world();
  await handleGroupMessage(w.deps, OWNER_A, body(), "uk");
  await handleGroupMessage(w.deps, OWNER_A, body(), "uk");
  assertEquals(w.sends.length, 4);
  assertEquals(w.delivered.size, 2);
});

Deno.test("body is sanitized: formatting kept, scripts, handlers, styles and unsafe links removed", async () => {
  const dirty = `<p onclick="x()">Hi <strong>all</strong> <em>i</em></p><script>alert(1)</script><ul><li>a</li></ul><ol><li>b</li></ol>` +
    `<a href="javascript:alert(1)">bad</a><a href="https://example.test/a?b=1&amp;c=2" onmouseover="x">ok</a><img src=x onerror=y><style>p{}</style><p>open`;
  const html = sanitizeEmailHtml(dirty);
  assertEquals(html, `<p>Hi <strong>all</strong> <em>i</em></p><ul><li>a</li></ul><ol><li>b</li></ol>bad` +
    `<a href="https://example.test/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer nofollow" style="color:#E8590C">ok</a><p>open</p>`);
  assertEquals(safeHref("JaVaScRiPt:alert(1)"), undefined);
  assertEquals(safeHref("&#106;avascript:alert(1)"), undefined);
  assertEquals(safeHref("mailto:a@example.test"), "mailto:a@example.test");
  assertEquals(sanitizeEmailHtml("1 < 2 > 0 <b>x"), "1 &lt; 2 &gt; 0 <b>x</b>");
  const w = world();
  await handleGroupMessage(w.deps, OWNER_A, body({ html: dirty }), "uk");
  assertEquals(w.sends[0].o.templateData.html, html);
});
