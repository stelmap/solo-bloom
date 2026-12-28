// Organizer notification for a new public group application, exercised with an
// in-memory application store and a stand-in email sender. Nothing is sent.
import { assert, assertEquals } from "jsr:@std/assert@1";
import { applicationsLink, notificationKey, notifyOrganizer, receiptKey, type ApplicationRow, type Deps } from "./handler.ts";
import { template } from "../_shared/transactional-email-templates/group-application-notification.tsx";
import { TEMPLATES } from "../_shared/transactional-email-templates/registry.ts";
import * as React from "npm:react@18.3.1";
import { render } from "npm:@react-email/components@0.0.22";

const NOW = Date.parse("2026-12-16T12:00:00Z");
const APP = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OWNER_A = "11111111-1111-4111-8111-111111111111";
const OWNER_B = "22222222-2222-4222-8222-222222222222";
const GROUP = "99999999-9999-4999-8999-999999999999";

function world(over: Partial<ApplicationRow> = {}, opts: { failFirst?: number; ownerEmail?: string | null; language?: string } = {}) {
  const row: ApplicationRow = { id: APP, user_id: OWNER_A, group_id: GROUP, email: "applicant@example.test", status: "pending",
    submitted_at: new Date(NOW - 5_000).toISOString(), group_name: "Synthetic group", group_deleted: false, ...over };
  const delivered = new Map<string, { to: string; data: Record<string, unknown> }>(); // keyed like the provider: one per key
  const attempts: string[] = []; const errors: string[] = [];
  let failures = opts.failFirst ?? 0;
  const deps: Deps = {
    now: () => NOW,
    logError: (c) => errors.push(c),
    getApplication: async (id) => (id === row.id ? row : null),
    getOrganizer: async (uid) => uid === OWNER_A
      ? { email: opts.ownerEmail === undefined ? "owner-a@example.test" : opts.ownerEmail, language: opts.language ?? "uk" }
      : { email: "owner-b@example.test", language: "en" },
    send: async (to, o) => {
      attempts.push(o.idempotencyKey);
      if (failures-- > 0) throw new Error("smtp down for applicant@example.test");
      if (!delivered.has(o.idempotencyKey)) delivered.set(o.idempotencyKey, { to, data: o.templateData });
      return { sent: true };
    },
  };
  return { deps, delivered, attempts, errors, row };
}
const ok = { registrationId: APP, email: "Applicant@Example.test " };

Deno.test("a saved application emails the group's owner once, with group name and applications link only", async () => {
  const w = world();
  const r = await notifyOrganizer(w.deps, ok);
  assertEquals(r, { status: 200, body: { sent: true } });
  const mail = w.delivered.get(notificationKey(APP))!;
  assertEquals(mail.to, "owner-a@example.test");
  assertEquals(Object.keys(mail.data).sort(), ["groupName", "language", "url", "waitlisted"]);
  assertEquals(mail.data.url, "https://solo-bizz.com/auth?next=%2Fgroups%2F" + GROUP + "%3Ftab%3Dapplications");
  assertEquals(mail.data.language, "uk");
});

Deno.test("no application ID (nothing was saved, or a repeated submission) sends nothing", async () => {
  const w = world();
  for (const body of [null, {}, { email: "applicant@example.test" }, { registrationId: "not-a-uuid", email: "x" }]) {
    assertEquals((await notifyOrganizer(w.deps, body)).status, 400);
  }
  assertEquals(w.attempts.length, 0);
});

Deno.test("repeated calls for one application deliver one email", async () => {
  const w = world();
  await notifyOrganizer(w.deps, ok); await notifyOrganizer(w.deps, ok); await notifyOrganizer(w.deps, ok);
  assertEquals(new Set(w.attempts).size, 1);
  assertEquals(w.delivered.size, 1);
});

Deno.test("a delivery failure is reported for retry, logs nothing personal, and the retry delivers once", async () => {
  const w = world({}, { failFirst: 1 });
  const first = await notifyOrganizer(w.deps, ok);
  assertEquals(first, { status: 502, body: { error: "delivery_failed", retry: true } });
  assertEquals(w.errors, ["delivery_failed"]);
  assert(!JSON.stringify([first, w.errors]).includes("@"));
  assertEquals(w.row.status, "pending"); // the application itself is untouched
  assertEquals((await notifyOrganizer(w.deps, ok)).body, { sent: true });
  assertEquals(w.delivered.size, 1);
});

Deno.test("the recipient is the stored owner; a caller cannot redirect the email or probe other applications", async () => {
  const w = world();
  await notifyOrganizer(w.deps, { ...ok, to: "attacker@example.test", userId: OWNER_B, recipientEmail: "attacker@example.test" });
  assertEquals([...w.delivered.values()].map((m) => m.to), ["owner-a@example.test"]);
  const wrongEmail = await notifyOrganizer(w.deps, { registrationId: APP, email: "someone-else@example.test" });
  const missing = await notifyOrganizer(w.deps, { registrationId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", email: "applicant@example.test" });
  assertEquals(wrongEmail, missing);
  assertEquals(wrongEmail.status, 404);
  assertEquals(w.delivered.size, 1);
});

Deno.test("old, decided or deleted-group applications send nothing", async () => {
  const old = world({ submitted_at: new Date(NOW - 11 * 60_000).toISOString() });
  assertEquals((await notifyOrganizer(old.deps, ok)).status, 409);
  for (const over of [{ status: "confirmed" }, { status: "rejected" }, { status: "transferred" }, { group_deleted: true }]) {
    const w = world(over);
    assertEquals((await notifyOrganizer(w.deps, ok)).body, { skipped: "status" });
    assertEquals(w.attempts.length, 0);
  }
  assertEquals(old.attempts.length, 0);
});

Deno.test("a waitlisted application still notifies and says so; unknown language falls back to English", async () => {
  const w = world({ status: "waitlisted" }, { language: "xx" });
  await notifyOrganizer(w.deps, ok);
  const d = w.delivered.get(notificationKey(APP))!.data;
  assertEquals([d.waitlisted, d.language], [true, "en"]);
});

Deno.test("an owner without an email address is reported, not sent", async () => {
  const w = world({}, { ownerEmail: null });
  assertEquals((await notifyOrganizer(w.deps, ok)).status, 404);
  assertEquals(w.attempts.length, 0);
});

Deno.test("the email is registered, localized in six languages and shows only the group name and link", () => {
  assert(TEMPLATES["group-application-notification"] === template);
  const url = applicationsLink(GROUP);
  const subjects = new Set<string>();
  for (const language of ["uk", "en", "pl", "fr", "de", "ru"]) {
    const data = { language, groupName: "Synthetic group", waitlisted: false, url, personName: "Jane Applicant", email: "applicant@example.test", answers: "private answer" };
    const html = render(React.createElement(template.component, data));
    assert(html.includes("Synthetic group") && html.includes("next=%2Fgroups%2F"));
    for (const leak of ["Jane Applicant", "applicant@example.test", "private answer"]) assert(!html.includes(leak), `${language} leaks ${leak}`);
    subjects.add((template.subject as (d: Record<string, unknown>) => string)(data));
  }
  assertEquals(subjects.size, 6);
});

// GROUP-CONFIRM/MAIL: the applicant gets one receipt once the application is saved.
function withReceipt(w: ReturnType<typeof world>, fail = false) {
  const receipts = new Map<string, { to: string; data: Record<string, unknown> }>(); let calls = 0;
  w.deps.sendReceipt = async (to, o) => { calls++; if (fail) throw new Error("down"); if (!receipts.has(o.idempotencyKey)) receipts.set(o.idempotencyKey, { to, data: o.templateData }); return { sent: true }; };
  return { receipts, calls: () => calls };
}
Deno.test("a saved application sends the applicant one receipt at the stored address, in the page language", async () => {
  const w = world({ person_name: "Synthetic Person" }); const rc = withReceipt(w);
  const r = await notifyOrganizer(w.deps, { ...ok, language: "pl" });
  assertEquals(r, { status: 200, body: { sent: true, receipt: "sent" } });
  await notifyOrganizer(w.deps, { ...ok, language: "pl" });
  assertEquals(rc.receipts.size, 1);
  const mail = rc.receipts.get(receiptKey(APP, "pending"))!;
  assertEquals(mail.to, "applicant@example.test");
  assertEquals(mail.data, { kind: "received", language: "pl", name: "Synthetic Person", groupName: "Synthetic group" });
});
Deno.test("receipt language falls back to the organizer's; waitlisted applications get the waiting-list text", async () => {
  const w = world({ status: "waitlisted" }); const rc = withReceipt(w);
  await notifyOrganizer(w.deps, { ...ok, language: "xx" });
  const mail = rc.receipts.get(`group-reg-${APP}-waitlisted`)!;
  assertEquals([mail.data.kind, mail.data.language], ["waitlisted", "uk"]);
});
Deno.test("no receipt for a wrong email, an old application or a decided one; a failed receipt does not block the organizer email", async () => {
  for (const [over, body] of [[{}, { ...ok, email: "other@example.test" }], [{ submitted_at: new Date(NOW - 11 * 60_000).toISOString() }, ok], [{ status: "confirmed" }, ok]] as const) {
    const w = world(over as Partial<ApplicationRow>); const rc = withReceipt(w);
    await notifyOrganizer(w.deps, body);
    assertEquals(rc.calls(), 0);
  }
  const w = world(); withReceipt(w, true);
  const r = await notifyOrganizer(w.deps, ok);
  assertEquals(r, { status: 200, body: { sent: true, receipt: "failed" } });
  assert(!JSON.stringify(w.errors).includes("@"));
});
