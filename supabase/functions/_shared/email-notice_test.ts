// MAIL-02: the five owner-triggered notification handlers wired to the real
// template renderer and email client, with local stand-ins for the database
// and the mail service. Every message is captured on 127.0.0.1; nothing leaves
// this machine.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { deliver, type Outcome, type Send } from "./email-notice.ts";
import { handleReminder } from "../send-session-reminder-email/handler.ts";
import { handleAgreementInvitation } from "../send-agreement-invitation-email/handler.ts";
import { handleDeclined } from "../send-booking-declined-email/handler.ts";
import { handleCancellation } from "../send-session-cancellation-email/handler.ts";
import { handleDecision } from "../send-group-email/decision.ts";
import { handleReviewStatus } from "../notify-review-status/handler.ts";

const OWNER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const APT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REQ = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REG = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const REV = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CLIENT = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const TOKEN = "synthetic_agreement_token_0001";
const TO = "client@example.test";
type Mail = { reject?: { status: number; body: unknown }; down?: boolean };
type Over = { noEmail?: boolean; status?: string; sendOverride?: Send };

async function world(mail: Mail = {}, over: Over = {}) {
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
  Deno.env.set("LOVABLE_API_KEY", "test-key");
  // "down": a closed local port, so the mail client gets a connection error.
  Deno.env.set("LOVABLE_SEND_URL", mail.down ? "http://127.0.0.1:9/send" : `${base}/send`);
  const { sendAppEmail } = await import("./transactional-email-templates/send-and-log.ts");
  const send: Send = over.sendOverride ?? ((tpl, to, o) => sendAppEmail(tpl, to, o));
  const log = (l: string) => lines.push(l);
  const email = over.noEmail ? null : TO;
  const user = (t: string | null) => (t === "owner-token" ? OWNER : t === "other-token" ? OTHER : null);
  const ctx = async () => ({ specialistName: "Synthetic Specialist", timezone: "Europe/Warsaw", bookingUrl: "https://solo-bizz.com/book/synthetic?lang=uk" });
  const tokenOf = (h: string | null) => (h?.startsWith("Bearer ") ? h.slice(7) : null);
  // Each path: the handler bound to stand-in data that belongs to OWNER only.
  const paths: Record<string, (auth: string | null, extra?: Record<string, unknown>) => Promise<Outcome>> = {
    reminder: (auth, extra) => handleReminder({
      now: () => 1766000000000, log, verifyUser: async () => user(tokenOf(auth)),
      getAppointment: async (id) => ({ row: id === APT && user(tokenOf(auth)) === OWNER ? { id, scheduled_at: "2026-12-21T09:00:00Z", clients: { name: "Synthetic Client", email } } : null }),
      ownerName: async () => "Synthetic Specialist",
      latestConfirmationToken: async () => "confirm-token-synthetic", send,
    }, auth, { appointmentId: APT, language: "uk", specialistName: "Synthetic Specialist", sessionDate: "21 грудня 2026", sessionTime: "09:00", nonce: "click-1", ...extra }),
    agreement: (auth, extra) => handleAgreementInvitation({
      log, verifyUser: async () => user(tokenOf(auth)),
      invitationExists: async (_h, clientId, userId) => clientId === CLIENT && userId === OWNER,
      getClient: async (id) => ({ row: id === CLIENT ? { name: "Synthetic Client", email } : null }), ownerName: async () => "Synthetic Specialist", send,
    }, auth, { clientId: CLIENT, agreementUrl: `https://solo-bizz.com/agreement/${TOKEN}`, language: "uk", specialistName: "Synthetic Specialist", ...extra }),
    decline: (auth, extra) => handleDeclined({
      log, verifyUser: async (t) => user(t),
      getRequest: async (id) => (id === REQ ? { id, user_id: OWNER, email, status: over.status ?? "cancelled_therapist", requested_slot_at: "2026-12-21T09:00:00Z" } : null),
      ownerContext: ctx, send,
    }, auth, { requestId: REQ, language: "uk", ...extra }),
    cancellation: (auth, extra) => handleCancellation({
      log, verifyUser: async () => user(tokenOf(auth)),
      getAppointment: async (id, userId) => ({ row: id === APT && userId === OWNER ? { id, user_id: OWNER, scheduled_at: "2026-12-21T09:00:00Z", clients: { name: "Synthetic Client", email } } : null }),
      ownerContext: ctx, send,
    }, auth, { appointmentId: APT, language: "uk", cancellationReason: "Вихідний", ...extra }),
    decision: async (auth, extra) => {
      const uid = user(tokenOf(auth));
      if (!uid) return { status: 401, body: { error: "unauthorized" } }; // index.ts answers this before the handler
      return handleDecision({
        log, getRegistration: async (id, userId) => (id === REG && userId === OWNER
          ? { id, group_id: "00000000-0000-4000-8000-0000000000aa", status: over.status ?? "confirmed", person_name: "Synthetic Applicant", email, groups: { name: "Синтетична група", participant_instructions: "Онлайн" } } : null),
        send,
      }, uid, { registrationId: REG, ...extra }, "uk");
    },
    review: (auth, extra) => handleReviewStatus({
      log, verifyAdmin: async (t) => (t === "owner-token" ? "admin" : t === "other-token" ? "not_admin" : "unverified"),
      getReview: async (id) => ({ row: id === REV ? { id, email, display_name: "Synthetic Author" } : null }), send,
    }, auth, { reviewId: REV, kind: "approved", ...extra }),
  };
  return { paths, captured, attempts, logRows, lines, close: () => server.shutdown() };
}
const owner = "Bearer owner-token";
const EXPECT: Record<string, { label: string; key: string; subject: string }> = {
  reminder: { label: "session-reminder", key: `manual-reminder-${APT}-click-1`, subject: "" },
  agreement: { label: "agreement-invitation", key: `agreement-invite-${TOKEN}`, subject: "Інформаційна угода до підпису" },
  decline: { label: "booking-declined", key: `booking-declined-${REQ}`, subject: "Вашу зустріч не підтверджено" },
  cancellation: { label: "session-cancellation", key: `session-cancel-${APT}`, subject: "Вашу зустріч скасовано" },
  decision: { label: "group-message", key: `group-reg-${REG}-confirmed`, subject: "" },
  review: { label: "review-status-update", key: `review-approved-${REV}`, subject: "" },
};
const NAMES = Object.keys(EXPECT);
const clean = (w: Awaited<ReturnType<typeof world>>, res: Outcome) => {
  const text = JSON.stringify(res.body) + w.lines.join("\n");
  assert(!text.includes("example.test") && !text.includes("owner-token") && !text.includes("Synthetic") && !text.includes(TOKEN), `leak in: ${text}`);
};

for (const name of NAMES) {
  Deno.test(`${name}: an accepted send answers sent:true and reaches only the stored recipient`, async () => {
    const w = await world();
    try {
      assertEquals(await w.paths[name](owner), { status: 200, body: { sent: true } });
      assertEquals(w.captured.size, 1);
      const m = [...w.captured.values()][0];
      assertEquals([m.to, m.label], [TO, EXPECT[name].label]);
      assert(m.idempotency_key.startsWith(EXPECT[name].key), m.idempotency_key);
      assert(m.subject.startsWith(EXPECT[name].subject) && m.html.length > 200 && m.text.length > 20);
      assertEquals(w.logRows.map((r) => [r.template_name, r.status]), [[EXPECT[name].label, "sent"]]);
      // A caller-supplied address or owner never redirects the message.
      await w.paths[name](owner, { email: "attacker@example.test", to: "attacker@example.test", userId: OTHER });
      assert(w.attempts.every((a) => a.to === TO));
    } finally { await w.close(); }
  });

  Deno.test(`${name}: a repeated request reuses the key, so one message is delivered`, async () => {
    const w = await world();
    try {
      await w.paths[name](owner); await w.paths[name](owner);
      assertEquals(w.attempts.length, 2);
      assertEquals(new Set(w.attempts.map((a) => a.idempotency_key)).size, 1);
      assertEquals(w.captured.size, 1);
    } finally { await w.close(); }
  });

  Deno.test(`${name}: a suppressed address is answered 200 sent:false, never sent`, async () => {
    const w = await world({ reject: { status: 409, body: { type: "recipient_suppressed" } } });
    try {
      const res = await w.paths[name](owner);
      assertEquals(res, { status: 200, body: { sent: false, reason: "recipient_suppressed" } });
      assertEquals(w.captured.size, 0); assertEquals(w.logRows.map((r) => r.status), ["suppressed"]); clean(w, res);
    } finally { await w.close(); }
  });

  Deno.test(`${name}: a provider rejection is answered with codes only`, async () => {
    const w = await world({ reject: { status: 422, body: { type: "invalid_recipient", message: `${TO} rejected by upstream` } } });
    try {
      const res = await w.paths[name](owner);
      assertEquals(res, { status: 502, body: { error: "send_failed", code: "invalid_recipient", providerStatus: 422 } });
      assertEquals(w.captured.size, 0); assertEquals(w.logRows.map((r) => r.status), ["failed"]); clean(w, res);
    } finally { await w.close(); }
  });

  Deno.test(`${name}: an unreachable mail service is a failure without raw text`, async () => {
    const w = await world({ down: true });
    try {
      const res = await w.paths[name](owner);
      assertEquals(res, { status: 502, body: { error: "send_failed", code: "not_completed" } });
      assertEquals(w.captured.size, 0); clean(w, res);
    } finally { await w.close(); }
  });

  Deno.test(`${name}: an unrecognised result from the mail client is not answered as sent`, async () => {
    for (const odd of [undefined, null, {}, { sent: "yes" }, { ok: true }, "sent"]) {
      const w = await world({}, { sendOverride: async () => odd });
      try { assertEquals(await w.paths[name](owner), { status: 502, body: { error: "send_unconfirmed" } }); } finally { await w.close(); }
    }
  });

  Deno.test(`${name}: an expired sign-in, no sign-in and another account send nothing`, async () => {
    const w = await world();
    try {
      assertEquals(await w.paths[name]("Bearer expired-token"), { status: 401, body: { error: "unauthorized" } });
      assertEquals(await w.paths[name](null), { status: 401, body: { error: "unauthorized" } });
      const other = await w.paths[name]("Bearer other-token");
      // Agreement keeps its single "invalid link" answer for anything that is not the caller's own invitation.
      assert(name === "review" ? other.status === 403 : name === "agreement" ? other.status === 400 : other.status === 404, `${name} ${other.status}`);
      assertEquals(w.attempts.length, 0); assertEquals(w.logRows.length, 0); clean(w, other);
    } finally { await w.close(); }
  });

  Deno.test(`${name}: a missing recipient sends nothing and says so`, async () => {
    const w = await world({}, { noEmail: true });
    try {
      const res = await w.paths[name](owner);
      const expected = ["decline", "decision", "review"].includes(name) ? { status: 200, body: { skipped: "no_email" } } : { status: 400, body: { error: "client_has_no_email" } };
      assertEquals(res, expected); assertEquals(w.attempts.length, 0);
    } finally { await w.close(); }
  });
}

Deno.test("decline: a request that is not declined (pending, spam) is skipped", async () => {
  for (const status of ["pending", "spam", "confirmed"]) {
    const w = await world({}, { status });
    try { assertEquals(await w.paths.decline(owner), { status: 200, body: { skipped: "status" } }); assertEquals(w.attempts.length, 0); } finally { await w.close(); }
  }
});

Deno.test("decision: the email follows the saved decision; an undecided application is refused", async () => {
  for (const [status, subject] of [["rejected", ""], ["waitlisted", ""]] as const) {
    const w = await world({}, { status });
    try {
      assertEquals((await w.paths.decision(owner)).body, { sent: true });
      assert([...w.captured.values()][0].idempotency_key.startsWith(`group-reg-${REG}-${status}`)); void subject;
    } finally { await w.close(); }
  }
  const w = await world({}, { status: "new" });
  try { assertEquals(await w.paths.decision(owner), { status: 400, body: { error: "invalid_status" } }); assertEquals(w.attempts.length, 0); } finally { await w.close(); }
});

Deno.test("reminder: the confirmation link is built server-side; a new click is a new message", async () => {
  const w = await world();
  try {
    await w.paths.reminder(owner, { confirmationUrl: "https://evil.example.test/steal" });
    const m = [...w.captured.values()][0];
    assert(m.html.includes("https://solo-bizz.com/confirm-session?token=confirm-token-synthetic") && !m.html.includes("evil.example.test"));
    await w.paths.reminder(owner, { nonce: "click-2" });
    assertEquals(w.captured.size, 2);
    await w.paths.reminder(owner, { nonce: "bad nonce <script>" });
    assert(w.attempts.at(-1).idempotency_key.startsWith(`manual-reminder-${APT}-1766000000000`));
  } finally { await w.close(); }
});

Deno.test("agreement: only the caller's own invitation link on our own site is accepted", async () => {
  const w = await world();
  try {
    for (const agreementUrl of ["https://evil.example.test/agreement/" + TOKEN, `https://solo-bizz.com/agreement/${TOKEN}?x=1`, "not a url", "https://solo-bizz.com/other/" + TOKEN]) {
      assertEquals(await w.paths.agreement(owner, { agreementUrl }), { status: 400, body: { error: "invalid_agreement_url" } });
    }
    assertEquals(await w.paths.agreement(owner, { clientId: "ffffffff-ffff-4fff-8fff-ffffffffffff" }), { status: 400, body: { error: "invalid_agreement_url" } });
    assertEquals(w.attempts.length, 0);
  } finally { await w.close(); }
});

Deno.test("a database failure is answered as a code, never as its message", async () => {
  const lines: string[] = [];
  const res = await handleCancellation({
    log: (l) => lines.push(l), verifyUser: async () => OWNER,
    getAppointment: async () => { throw new Error(`connection to db for ${TO} failed: secret=abc`) },
    ownerContext: async () => ({}), send: async () => ({ sent: true }),
  }, owner, { appointmentId: APT });
  assertEquals(res, { status: 500, body: { error: "internal_error" } });
  assert(!lines.join().includes("example.test") && !lines.join().includes("secret"));
  assertEquals((await deliver("[t]", () => {}, async () => { throw Object.assign(new Error("boom " + TO), { status: 503 }) })).body, { error: "send_failed", providerStatus: 503 });
});

Deno.test("reminder and agreement: names, date and time come from saved records, never from the request", async () => {
  const w = await world();
  try {
    await w.paths.reminder(owner, { specialistName: "Spoofed Bank", sessionDate: "31 лютого", sessionTime: "99:99" });
    await w.paths.agreement(owner, { specialistName: "Spoofed Bank", clientName: "Spoofed Person", language: "xx" });
    assertEquals(w.captured.size, 2);
    for (const m of w.captured.values()) {
      const all = m.html + m.text + m.subject;
      assert(!all.includes("Spoofed") && !all.includes("31 лютого") && !all.includes("99:99"), "request text reached the email");
      assert(all.includes("Synthetic Specialist"));
    }
    assert([...w.captured.values()][0].html.includes("09:00"));
  } finally { await w.close(); }
});
