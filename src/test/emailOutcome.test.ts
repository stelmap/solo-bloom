import { beforeEach, describe, expect, it, vi } from "vitest";

// MAIL-02: what the app accepts as "sent" for reminder, agreement, decline,
// cancellation, group decision and review emails, and what it tells the owner.
const h = vi.hoisted(() => ({ invoke: vi.fn(), refresh: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: h.invoke }, auth: { refreshSession: h.refresh } },
}));
import { readEmailOutcome, requestEmail, tallyEmails, type EmailFailure, type EmailOutcome } from "@/lib/emailOutcome";
import { EMAIL_OUTCOME_TEXT, cancellationEmailSummary, emailFailureMessage } from "@/i18n/emailOutcomeText";

const http = (status: number, body: unknown) => ({
  data: null,
  error: { message: "Edge Function returned a non-2xx status code", context: new Response(typeof body === "string" ? body : JSON.stringify(body), { status }) },
});
const ok = (data: unknown) => ({ data, error: null });
const RAW = "SMTP 550 client@example.test rejected token=abc";

beforeEach(() => { h.invoke.mockReset(); h.refresh.mockReset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

describe("reading an email reply", () => {
  it("accepts only an explicit sent reply", async () => {
    expect(await readEmailOutcome(ok({ sent: true }))).toEqual({ ok: true });
  });

  it.each<[string, any, string]>([
    ["suppressed (200)", ok({ sent: false, reason: "recipient_suppressed" }), "suppressed:recipient_suppressed"],
    ["skipped status", ok({ skipped: "status" }), "skipped:status"],
    ["no recipient (skipped)", ok({ skipped: "no_email" }), "no_recipient"],
    ["no recipient (400)", http(400, { error: "client_has_no_email" }), "no_recipient"],
    ["empty reply", ok(null), "unexpected_response"],
    ["text reply", ok("sent"), "unexpected_response"],
    ["unknown reply", ok({ ok: true }), "unexpected_response"],
    ["truthy but not true", ok({ sent: "true" }), "unexpected_response"],
    ["a count on a non-count endpoint", ok({ sent: 1 }), "unexpected_response"],
    ["missing reply", null, "unexpected_response"],
    ["unconfirmed by the mail client", http(502, { error: "send_unconfirmed" }), "unexpected_response"],
    ["expired sign-in", http(401, { error: "unauthorized" }), "sign_in_required"],
    ["another account", http(403, { error: "forbidden" }), "not_allowed"],
    ["not found", http(404, { error: "not_found" }), "not_found"],
    ["refused request", http(400, { error: "invalid_agreement_url" }), "refused:400"],
    ["rejected by the mail service", http(502, { error: "send_failed", code: "invalid_recipient", providerStatus: 422 }), "provider_rejected:invalid_recipient"],
    ["mail service unreachable", http(502, { error: "send_failed", code: "not_completed" }), "server_error:502"],
    ["server error with raw text (deployed version)", http(500, { error: RAW }), "server_error:500"],
    ["non-JSON error page", http(503, "<html>Bad gateway</html>"), "server_error:503"],
    ["network failure", { data: null, error: { message: "Failed to send a request to the Edge Function", context: new TypeError("fetch failed") } }, "network"],
  ])("never treats %s as sent", async (_n, reply, error) => {
    const res = await readEmailOutcome(reply);
    expect(res).toMatchObject({ ok: false, error });
    expect(JSON.stringify(res)).not.toMatch(/example\.test|SMTP|token=|html/);
  });

  it("reads the group decision count of the deployed version only when asked to", async () => {
    expect(await readEmailOutcome(ok({ sent: 1 }), { countReply: true })).toEqual({ ok: true });
    expect(await readEmailOutcome(ok({ sent: 0 }), { countReply: true })).toMatchObject({ ok: false, code: "suppressed" });
    expect(await readEmailOutcome(ok({ sent: true }), { countReply: true })).toEqual({ ok: true });
    expect(await readEmailOutcome(ok({ sent: 2 }), { countReply: true })).toMatchObject({ ok: false, code: "unexpected_response" });
  });
});

describe("requesting an email", () => {
  it("sends once and reports sent", async () => {
    h.invoke.mockResolvedValue(ok({ sent: true }));
    expect(await requestEmail("send-session-reminder-email", { appointmentId: "a1" })).toEqual({ ok: true });
    expect(h.invoke).toHaveBeenCalledTimes(1);
    expect(h.invoke).toHaveBeenCalledWith("send-session-reminder-email", { body: { appointmentId: "a1" } });
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it("renews the sign-in once and repeats the same request once", async () => {
    h.invoke.mockResolvedValueOnce(http(401, { error: "unauthorized" })).mockResolvedValueOnce(ok({ sent: true }));
    h.refresh.mockResolvedValue({ data: { session: { access_token: "new" } }, error: null });
    expect(await requestEmail("send-booking-declined-email", { requestId: "r1" })).toEqual({ ok: true });
    expect(h.refresh).toHaveBeenCalledTimes(1);
    expect(h.invoke).toHaveBeenCalledTimes(2);
    expect(h.invoke.mock.calls[1]).toEqual(h.invoke.mock.calls[0]); // same body, same delivery key
  });

  it("asks to sign in again when the renewal fails or the server still refuses, without a third attempt", async () => {
    h.invoke.mockResolvedValue(http(401, { error: "unauthorized" }));
    h.refresh.mockResolvedValueOnce({ data: { session: null }, error: { message: "Refresh Token Not Found" } });
    expect(await requestEmail("f", {})).toMatchObject({ ok: false, code: "sign_in_required" });
    expect(h.invoke).toHaveBeenCalledTimes(1);
    h.refresh.mockResolvedValueOnce({ data: { session: { access_token: "new" } }, error: null });
    expect(await requestEmail("f", {})).toMatchObject({ ok: false, code: "sign_in_required" });
    expect(h.invoke).toHaveBeenCalledTimes(3);
    h.refresh.mockRejectedValueOnce(new Error("offline"));
    expect(await requestEmail("f", {})).toMatchObject({ ok: false, code: "sign_in_required" });
  });

  it.each<[string, any]>([
    ["a rejection", http(502, { error: "send_failed", code: "invalid_recipient" })],
    ["a suppressed address", ok({ sent: false, reason: "recipient_suppressed" })],
    ["a server error", http(500, { error: "internal_error" })],
    ["another account", http(403, { error: "forbidden" })],
    ["an unknown reply", ok({})],
  ])("does not repeat the request after %s", async (_n, reply) => {
    h.invoke.mockResolvedValue(reply);
    expect((await requestEmail("f", {})).ok).toBe(false);
    expect(h.invoke).toHaveBeenCalledTimes(1);
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it("reports a thrown network error instead of throwing", async () => {
    h.invoke.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await requestEmail("f", {})).toEqual({ ok: false, code: "network", error: "network" });
    expect(h.invoke).toHaveBeenCalledTimes(1);
  });
});

describe("bulk counts and wording", () => {
  const f = (code: EmailFailure): EmailOutcome => ({ ok: false, code, error: code });
  it("counts sent and failed emails exactly; no email due is not a failure", () => {
    expect(tallyEmails([])).toEqual({ requested: 0, sent: 0, failed: 0, codes: [] });
    expect(tallyEmails([{ ok: true }, f("suppressed"), { ok: true }, f("network"), f("suppressed")])).toEqual({ requested: 5, sent: 2, failed: 3, codes: ["suppressed", "network"] });
    expect(cancellationEmailSummary("uk", tallyEmails([]))).toBeUndefined();
    expect(cancellationEmailSummary("uk", tallyEmails([{ ok: true }, { ok: true }]))).toBe("Листів про скасування надіслано: 2.");
    expect(cancellationEmailSummary("uk", tallyEmails([{ ok: true }, f("suppressed"), f("suppressed")])))
      .toBe("Листи про скасування: надіслано 1, не надіслано 2. Ця адреса не приймає листи від Solo .Bizz. Повідомте клієнта іншим способом.");
    expect(cancellationEmailSummary("uk", tallyEmails([f("network"), f("suppressed")])))
      .toBe("Листи про скасування: надіслано 0, не надіслано 2. Повідомте клієнта іншим способом.");
  });

  it("has every reason and line in all six languages, without technical words", () => {
    const langs = ["uk", "en", "ru", "pl", "fr", "de"] as const;
    const codes = Object.keys(EMAIL_OUTCOME_TEXT.en.reasons) as EmailFailure[];
    expect(codes).toHaveLength(11);
    for (const l of langs) {
      const x = EMAIL_OUTCOME_TEXT[l];
      expect(Object.keys(x.reasons).sort()).toEqual([...codes].sort());
      const all = [...Object.values(x.reasons), x.retryHint, x.manualHint, x.declinedNoEmail, x.decisionNoEmail, x.reviewNoEmail, x.cancelEmailsSent(1), x.cancelEmailsMixed(1, 2)];
      for (const s of all) { expect(s.length).toBeGreaterThan(8); expect(s.length).toBeLessThan(110); expect(s).not.toMatch(/edge function|non-2xx|undefined|\{|доставлен|delivered|zugestellt|dostarczon|livré/i); }
      if (l !== "en") expect(x.reasons.network).not.toBe(EMAIL_OUTCOME_TEXT.en.reasons.network);
    }
    expect(new Set(langs.map((l) => EMAIL_OUTCOME_TEXT[l].declinedNoEmail)).size).toBe(6);
  });

  it("tells the owner what to do next for the path", () => {
    expect(emailFailureMessage("uk", "sign_in_required", "retry")).toBe("Сервер не зміг перевірити ваш вхід. Увійдіть в акаунт знову. Після цього спробуйте надіслати ще раз.");
    expect(emailFailureMessage("uk", "suppressed", "retry")).toBe("Ця адреса не приймає листи від Solo .Bizz.");
    expect(emailFailureMessage("uk", "provider_rejected", "manual")).toBe("Поштовий сервіс не прийняв лист. Перевірте адресу клієнта. Повідомте клієнта іншим способом.");
    expect(emailFailureMessage("xx", "network", "manual")).toContain("No connection");
  });
});
