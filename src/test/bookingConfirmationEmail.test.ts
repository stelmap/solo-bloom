import { beforeEach, describe, expect, it, vi } from "vitest";

// Owner-side sending of the booking confirmation: what counts as sent, what is
// stored, and what happens when the server cannot verify the sign-in.
const h = vi.hoisted(() => ({
  invoke: vi.fn(), refresh: vi.fn(), updates: [] as Array<{ table: string; patch: any; id: string }>, rpc: vi.fn(), insert: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: h.invoke },
    auth: { refreshSession: h.refresh },
    rpc: h.rpc,
    from: (table: string) => ({
      insert: h.insert,
      update: (patch: any) => ({ eq: async (_c: string, id: string) => { h.updates.push({ table, patch, id }); return { error: null }; } }),
    }),
  },
}));
import { confirmationEmailReason, readConfirmationOutcome, sendBookingConfirmationEmail } from "@/lib/sendBookingConfirmationEmail";

const req: any = { id: "req-1", first_name: "Test", last_name: "Client", email: "client@example.test", requested_slot_at: "2026-12-20T09:00:00Z" };
const http = (status: number, body: unknown) => ({
  data: null,
  error: { message: "Edge Function returned a non-2xx status code", context: new Response(typeof body === "string" ? body : JSON.stringify(body), { status }) },
});
const send = () => sendBookingConfirmationEmail({ req, profile: { language: "uk" } });
const stored = () => h.updates.at(-1)!.patch;

beforeEach(() => { h.invoke.mockReset(); h.refresh.mockReset(); h.rpc.mockReset(); h.insert.mockReset(); h.updates.length = 0; });

describe("booking confirmation email from the inbox", () => {
  it("is sent only on an explicit sent reply, and stored as sent", async () => {
    h.invoke.mockResolvedValue({ data: { sent: true }, error: null });
    expect(await send()).toEqual({ ok: true });
    expect(stored()).toMatchObject({ confirmation_email_status: "sent", confirmation_email_error: null });
    expect(stored().confirmation_email_sent_at).toBeTruthy();
    expect(h.invoke.mock.calls[0][1].body).toMatchObject({ requestId: "req-1" });
    expect(h.invoke.mock.calls[0][1].body.email).toBeUndefined(); // recipient is never supplied by the owner's browser
  });

  it.each([
    ["skipped status", { data: { skipped: "status" }, error: null }, "skipped:status"],
    ["suppressed recipient", { data: { sent: false, reason: "recipient_suppressed" }, error: null }, "suppressed:recipient_suppressed"],
    ["empty reply", { data: null, error: null }, "unexpected_response"],
    ["unrelated reply", { data: { ok: true }, error: null }, "unexpected_response"],
  ])("never shows a %s as sent", async (_n, reply, error) => {
    h.invoke.mockResolvedValue(reply);
    const res = await send();
    expect(res).toMatchObject({ ok: false, error });
    expect(stored()).toEqual({ confirmation_email_status: "failed", confirmation_email_sent_at: null, confirmation_email_error: error });
  });

  it("reads the body of a non-2xx reply instead of the generic message", async () => {
    expect(await readConfirmationOutcome(http(502, { error: "send_failed", code: "rate_limited", providerStatus: 429 }))).toMatchObject({ code: "provider_rejected", error: "provider_rejected:rate_limited" });
    expect(await readConfirmationOutcome(http(502, { error: "send_failed", providerStatus: 400 }))).toMatchObject({ error: "provider_rejected:400" });
    expect(await readConfirmationOutcome(http(403, { error: "not_owner" }))).toMatchObject({ code: "not_owner" });
    expect(await readConfirmationOutcome(http(404, { error: "booking_request_not_found" }))).toMatchObject({ code: "not_found" });
    expect(await readConfirmationOutcome(http(500, "<html>gateway</html>"))).toMatchObject({ error: "server_error:500" });
    expect(await readConfirmationOutcome({ data: null, error: { message: "Failed to fetch" } })).toMatchObject({ code: "network" });
  });

  it("does not store raw server or provider text", async () => {
    h.invoke.mockResolvedValue(http(500, { error: "Rejected: client@example.test is on list <secret>" }));
    await send();
    expect(stored().confirmation_email_error).toBe("server_error:500");
    h.invoke.mockResolvedValue(http(502, { error: "send_failed", code: "bad code client@example.test" }));
    await send();
    expect(stored().confirmation_email_error).toBe("provider_rejected");
  });

  it.each([[401, { error: "owner_auth_required" }], [409, { error: "too_old" }]])(
    "renews the sign-in once after %i and sends on the second try", async (status, body) => {
      h.invoke.mockResolvedValueOnce(http(status, body)).mockResolvedValueOnce({ data: { sent: true }, error: null });
      h.refresh.mockResolvedValue({ data: { session: { access_token: "new" } }, error: null });
      expect(await send()).toEqual({ ok: true });
      expect(h.refresh).toHaveBeenCalledTimes(1);
      expect(h.invoke).toHaveBeenCalledTimes(2);
      expect(h.updates).toHaveLength(1);
      expect(stored().confirmation_email_status).toBe("sent");
    });

  it("asks to sign in again when the sign-in cannot be renewed, without a second attempt", async () => {
    h.invoke.mockResolvedValue(http(401, { error: "owner_auth_required" }));
    h.refresh.mockResolvedValue({ data: { session: null }, error: { message: "Invalid Refresh Token" } });
    const res = await send();
    expect(res).toMatchObject({ ok: false, code: "sign_in_required" });
    expect(h.invoke).toHaveBeenCalledTimes(1);
    expect(stored()).toMatchObject({ confirmation_email_status: "failed", confirmation_email_error: "sign_in_required" });
  });

  it("stops after one renewed attempt when the server still refuses", async () => {
    h.invoke.mockResolvedValue(http(401, { error: "owner_auth_required" }));
    h.refresh.mockResolvedValue({ data: { session: { access_token: "new" } }, error: null });
    expect(await send()).toMatchObject({ ok: false, code: "sign_in_required" });
    expect(h.invoke).toHaveBeenCalledTimes(2);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it("a failure touches only the email fields of the request: booking stays confirmed, nothing is created", async () => {
    h.invoke.mockRejectedValue(new Error("offline"));
    expect(await send()).toMatchObject({ ok: false, code: "network" });
    expect(h.updates).toHaveLength(1);
    expect(h.updates[0].table).toBe("session_booking_requests");
    expect(Object.keys(h.updates[0].patch).sort()).toEqual(["confirmation_email_error", "confirmation_email_sent_at", "confirmation_email_status"]);
    expect(h.rpc).not.toHaveBeenCalled();
    expect(h.insert).not.toHaveBeenCalled();
  });

  it("explains only the reasons the owner can act on", () => {
    const t = (k: string) => k;
    expect(confirmationEmailReason(t, "sign_in_required")).toBe("bookingInbox.emailReasonSignIn");
    expect(confirmationEmailReason(t, "suppressed:recipient_suppressed")).toBe("bookingInbox.emailReasonSuppressed");
    expect(confirmationEmailReason(t, "skipped:status")).toBe("bookingInbox.emailReasonSkipped");
    expect(confirmationEmailReason(t, "Edge Function returned a non-2xx status code")).toBeUndefined();
    expect(confirmationEmailReason(t, null)).toBeUndefined();
  });
});
