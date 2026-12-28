// The confirmation handler wired to the real template renderer and email
// client, with local stand-ins for the database and the mail service: every
// message is captured on 127.0.0.1 and nothing leaves this machine.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { handleConfirmation, type BookingRequest, type Deps } from "./handler.ts";

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OWNER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

async function world(over: Partial<BookingRequest> = {}, mail: { reject?: { status: number; body: unknown } } = {}) {
  const captured = new Map<string, any>(); // one per idempotency key, like the provider
  const attempts: any[] = []; const logRows: any[] = []; const lines: string[] = [];
  const server = Deno.serve({ port: 0, hostname: "127.0.0.1", onListen: () => {} }, async (r) => {
    const url = new URL(r.url);
    const payload = await r.json().catch(() => null);
    if (url.pathname.startsWith("/rest/v1/email_send_log")) { logRows.push(payload); return new Response(null, { status: 201 }); }
    attempts.push(payload);
    if (mail.reject) return new Response(JSON.stringify(mail.reject.body), { status: mail.reject.status, headers: { "Content-Type": "application/json" } });
    const key = payload?.idempotency_key ?? crypto.randomUUID();
    if (!captured.has(key)) captured.set(key, payload);
    return new Response(JSON.stringify({ id: "mock" }), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  const base = `http://127.0.0.1:${(server.addr as Deno.NetAddr).port}`;
  Deno.env.set("SUPABASE_URL", base); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test-key");
  Deno.env.set("LOVABLE_API_KEY", "test-key"); Deno.env.set("LOVABLE_SEND_URL", `${base}/send`);
  const { sendAppEmail } = await import("../_shared/transactional-email-templates/send-and-log.ts");
  const row: BookingRequest = { id: ID, user_id: OWNER, email: "client@example.test", status: "confirmed",
    created_at: new Date(Date.now() - 5 * 60_000).toISOString(), requested_slot_at: "2026-12-21T09:00:00Z", duration_minutes: 50, appointment_id: "33333333-3333-4333-8333-333333333333", ...over };
  const deps: Deps = {
    now: () => Date.now(), log: (l) => lines.push(l),
    getRequest: async (id) => ({ row: id === ID ? row : null }),
    verifyUser: async (t) => t === "owner-token" ? { userId: OWNER } : t === "other-token" ? { userId: OTHER } : { errorCode: "session_not_found" },
    ownerLanguage: async () => "uk",
    ownerContext: async () => ({ specialistName: "Synthetic Specialist", timezone: "Europe/Warsaw", duration: 50 }),
    send: (tpl, to, o) => sendAppEmail(tpl, to, o),
  };
  return { deps, row, captured, attempts, logRows, lines, close: () => server.shutdown() };
}
const run = (w: Awaited<ReturnType<typeof world>>, token: string | null, body: Record<string, unknown> = {}) =>
  handleConfirmation(w.deps, token ? `Bearer ${token}` : null, { requestId: ID, ...body });

Deno.test("manual confirmation by the owner delivers the rendered Ukrainian confirmation to the stored recipient", async () => {
  const w = await world();
  try {
    assertEquals(await run(w, "owner-token"), { status: 200, body: { sent: true } });
    assertEquals(w.captured.size, 1);
    const mail = [...w.captured.values()][0];
    assertEquals(mail.to, "client@example.test");
    assertEquals(mail.label, "booking-confirmation");
    assert(mail.idempotency_key.startsWith(`booking-confirm-${ID}`));
    assert(mail.subject.startsWith("Вашу зустріч підтверджено"));
    assert(mail.html.includes("Вашу зустріч підтверджено!") && mail.html.includes("Synthetic Specialist") && mail.html.includes("09:00"));
    assert(mail.html.includes("calendar.google.com") && mail.html.includes("20261221T090000") && mail.html.includes("20261221T095000"));
    assert(mail.text.length > 50);
    assertEquals(w.logRows.map((r) => [r.template_name, r.status]), [["booking-confirmation", "sent"]]);
  } finally { await w.close(); }
});

Deno.test("a later retry by the owner reuses the key: two attempts, one delivered message", async () => {
  const w = await world({ created_at: new Date(Date.now() - 3 * 86_400_000).toISOString() });
  try {
    assertEquals((await run(w, "owner-token")).status, 200);
    assertEquals((await run(w, "owner-token")).status, 200);
    assertEquals(w.attempts.length, 2);
    assertEquals(w.captured.size, 1);
    assertEquals(new Set(w.attempts.map((a) => a.idempotency_key)).size, 1);
  } finally { await w.close(); }
});

Deno.test("a non-owner, an unverifiable sign-in and an anonymous caller are refused and nothing is sent", async () => {
  const w = await world();
  try {
    assertEquals(await run(w, "other-token"), { status: 403, body: { error: "not_owner" } });
    assertEquals(await run(w, "stale-token"), { status: 401, body: { error: "owner_auth_required" } });
    assertEquals(await run(w, null), { status: 401, body: { error: "owner_auth_required" } });
    assertEquals((await run(w, "other-token", { email: "wrong@example.test" })).status, 409);
    assertEquals(w.attempts.length, 0); assertEquals(w.logRows.length, 0);
    assert(w.lines.some((l) => l.includes("reason=owner_auth_required auth=session_not_found")));
    assert(!w.lines.join().includes("example.test") && !w.lines.join().includes("token"));
  } finally { await w.close(); }
});

Deno.test("public receipt: the visitor's own email inside ten minutes gets 'request received', not a confirmation", async () => {
  const w = await world({ status: "pending", created_at: new Date(Date.now() - 30_000).toISOString() });
  try {
    assertEquals((await run(w, "anon-key", { email: "CLIENT@example.test " })).body, { sent: true });
    const mail = [...w.captured.values()][0];
    assertEquals([mail.to, mail.label], ["client@example.test", "booking-request-received"]);
    assert(mail.idempotency_key.startsWith(`booking-received-${ID}`));
    assertEquals((await run(w, "anon-key", { email: "someone-else@example.test" })).status, 409);
    assertEquals(w.attempts.length, 1);
  } finally { await w.close(); }
});

Deno.test("a provider rejection is logged as failed and answered with codes only", async () => {
  const w = await world({}, { reject: { status: 422, body: { type: "invalid_recipient", message: "client@example.test rejected by upstream" } } });
  try {
    const res = await run(w, "owner-token");
    assertEquals(res, { status: 502, body: { error: "send_failed", code: "invalid_recipient", providerStatus: 422 } });
    assert(!JSON.stringify(res.body).includes("example.test") && !w.lines.join().includes("example.test"));
    assertEquals(w.captured.size, 0);
    assertEquals(w.logRows.map((r) => r.status), ["failed"]);
  } finally { await w.close(); }
});

Deno.test("a suppressed recipient is answered as not sent", async () => {
  const w = await world({}, { reject: { status: 409, body: { type: "recipient_suppressed" } } });
  try {
    const res = await run(w, "owner-token");
    assertEquals(res, { status: 200, body: { sent: false, reason: "recipient_suppressed" } });
    assertEquals(w.captured.size, 0);
    assertEquals(w.logRows.map((r) => r.status), ["suppressed"]);
  } finally { await w.close(); }
});

Deno.test("a cancelled booking sends nothing even for its owner", async () => {
  const w = await world({ status: "cancelled_therapist" });
  try {
    assertEquals(await run(w, "owner-token"), { status: 200, body: { skipped: "status" } });
    assertEquals(w.attempts.length, 0);
  } finally { await w.close(); }
});

Deno.test("REQ-VIS-01: a confirmed request without a meeting gets no confirmation, from the public page or the owner", async () => {
  const w = await world({ appointment_id: null });
  try {
    assertEquals(await run(w, null, { email: "client@example.test" }), { status: 200, body: { sent: false, reason: "no_appointment" } });
    assertEquals(await run(w, "owner-token"), { status: 200, body: { sent: false, reason: "no_appointment" } });
    assertEquals(w.attempts.length, 0);
    assert(w.lines.every((l) => !l.includes("client@example.test")));
  } finally { await w.close(); }
});

Deno.test("REQ-VIS-01: a waiting request without a meeting still gets 'request received'", async () => {
  const w = await world({ status: "needs_linking", appointment_id: null });
  try {
    assertEquals(await run(w, null, { email: "client@example.test" }), { status: 200, body: { sent: true } });
    assertEquals([...w.captured.values()][0].label, "booking-request-received");
  } finally { await w.close(); }
});
