import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

// MAIL-02: the real inbox panel, group applications card and bulk-cancel hook
// with a stand-in backend. The business change must be saved once, the email
// requested once, and a failed email shown in Ukrainian without undoing it.
const h = vi.hoisted(() => ({
  tables: {} as Record<string, any[]>,
  writes: [] as Array<{ table: string; op: string; patch?: any }>,
  rpc: vi.fn(), invoke: vi.fn(), refresh: vi.fn(), failUpdateFor: null as string | null,
}));
vi.mock("@/integrations/supabase/client", () => {
  const query = (table: string, op = "select", patch?: any) => {
    const filters: Array<[string, any]> = [];
    let one = false;
    const run = async () => {
      let rows = (h.tables[table] ?? []).filter((r) => filters.every(([c, v]) => !(c in r) || r[c] === v));
      if (op === "update" && table === "appointments" && h.failUpdateFor && filters.some(([, v]) => v === h.failUpdateFor)) return { data: null, error: { message: "db down" } };
      if (op !== "select") { h.writes.push({ table, op, patch }); if (op === "update") rows.forEach((r) => Object.assign(r, patch)); rows = []; }
      return { data: one ? rows[0] ?? null : rows, error: null };
    };
    const q: any = new Proxy({}, {
      get: (_t, prop: string) => {
        if (prop === "then") return (res: any, rej: any) => run().then(res, rej);
        if (prop === "single" || prop === "maybeSingle") return () => { one = true; return q; };
        if (prop === "eq") return (c: string, v: any) => { filters.push([c, v]); return q; };
        if (prop === "update" || prop === "delete" || prop === "insert") return (p: any) => query(table, prop, p);
        return () => q;
      },
    });
    return q;
  };
  return {
    supabase: {
      from: (table: string) => query(table),
      rpc: h.rpc,
      functions: { invoke: h.invoke },
      auth: {
        refreshSession: h.refresh,
        getUser: async () => ({ data: { user: { id: "owner-1" } }, error: null }),
        getSession: async () => ({ data: { session: { user: { id: "owner-1" } } }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      },
      channel: () => ({ on() { return this; }, subscribe() { return this; } }),
      removeChannel: () => {},
    },
  };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner-1" }, session: {}, loading: false, subscription: { subscribed: true, on_trial: false, loading: false } }) }));
vi.mock("@/i18n/LanguageContext", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const uk = (await import("@/i18n/locales/uk")).default as Record<string, string>;
  const t = (k: string, p?: Record<string, string>) => Object.entries(p ?? {}).reduce((s, [a, b]) => s.replace(`{${a}}`, String(b)), uk[k] ?? k);
  return { ...actual, useLanguage: () => ({ lang: "uk", t, setLang: () => {} }) };
});
vi.mock("@/hooks/usePracticeAccess", () => ({ usePracticeAccess: () => ({ data: { policy_version: 2, can_write: true }, isLoading: false }) }));

import { BookingInboxPanel } from "@/components/BookingInboxPanel";
import { GroupRegistrationsCard } from "@/components/groups/GroupExtras";
import { Toaster } from "@/components/ui/toaster";
import { useBulkCancelForDayOff } from "@/hooks/useData";
import { useToast } from "@/hooks/use-toast";
import { reminderSavePatch } from "@/lib/meetingCard";
import { partialCancellationSummary } from "@/i18n/emailOutcomeText";

const http = (status: number, body: unknown) => ({
  data: null,
  error: { message: "Edge Function returned a non-2xx status code", context: new Response(JSON.stringify(body), { status }) },
});
const sent = { data: { sent: true }, error: null };
const REPLIES: Array<[string, any, RegExp]> = [
  ["suppressed address (200)", { data: { sent: false, reason: "recipient_suppressed" }, error: null }, /Ця адреса не приймає листи від Solo \.Bizz\./],
  ["skipped", { data: { skipped: "status" }, error: null }, /Для поточного статусу лист не надсилається\./],
  ["unknown reply", { data: {}, error: null }, /Сервер не підтвердив надсилання/],
  ["rejected by the mail service", http(502, { error: "send_failed", code: "invalid_recipient" }), /Поштовий сервіс не прийняв лист/],
  ["raw server error of the deployed version", http(500, { error: "SMTP 550 client@example.test" }), /Тимчасова помилка сервера\./],
  ["network failure", { data: null, error: { message: "Failed to send a request", context: new TypeError("fetch failed") } }, /Немає зв’язку із сервером/],
];

const wrap = (ui: ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter>{ui}<Toaster /></MemoryRouter></QueryClientProvider>);
};
const request = { id: "req-1", first_name: "Synthetic", last_name: "Visitor", email: "client@example.test", phone: null, note: null, requested_slot_at: "2026-12-21T09:00:00Z",
  duration_minutes: 50, status: "pending", matched_client_name: null, created_at: "2026-12-17T10:00:00Z", confirmation_email_status: null, confirmation_email_sent_at: null, confirmation_email_error: null };

beforeEach(() => {
  h.rpc.mockReset(); h.invoke.mockReset(); h.refresh.mockReset(); h.writes.length = 0; h.tables = {}; h.failUpdateFor = null;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  h.rpc.mockImplementation(async (name: string) => {
    if (name === "list_session_booking_requests") return { data: [request], error: null };
    if (name === "decide_group_registration") return { data: { ok: true }, error: null };
    return { data: null, error: null };
  });
});
// Toasts live in module state: close them so one test never reads another's message.
afterEach(() => { const { result } = renderHook(() => useToast()); act(() => result.current.dismiss()); });
const calls = (name: string) => h.rpc.mock.calls.filter((c) => c[0] === name);
const emailCalls = (name: string) => h.invoke.mock.calls.filter((c) => c[0] === name);

describe("declining a booking request from the inbox panel", () => {
  const decline = async () => {
    wrap(<BookingInboxPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Відхилено" }));
  };

  it("shows the plain result when the email was accepted", async () => {
    h.invoke.mockResolvedValue(sent);
    await decline();
    await waitFor(() => expect(emailCalls("send-booking-declined-email")).toHaveLength(1));
    await waitFor(() => expect(document.querySelector("ol li")?.textContent).toContain("Відхилено"));
    expect(screen.queryByText(/лист клієнту не надіслано/)).toBeNull();
    expect(calls("decline_booking_request")).toHaveLength(1);
    expect(emailCalls("send-booking-declined-email")).toEqual([["send-booking-declined-email", { body: { requestId: "req-1", language: "uk" } }]]);
  });

  it.each(REPLIES)("keeps the decline and says the email was not sent: %s", async (_n, reply, reason) => {
    h.invoke.mockResolvedValue(reply);
    await decline();
    await waitFor(() => expect(screen.getByText("Запит відхилено, але лист клієнту не надіслано")).toBeInTheDocument());
    const text = document.body.textContent ?? "";
    expect(text).toMatch(reason);
    expect(text).toContain("Повідомте клієнта іншим способом.");
    expect(text).not.toMatch(/SMTP|non-2xx|Edge Function/);
    expect(calls("decline_booking_request")).toHaveLength(1); // the decline itself is never repeated
    expect(emailCalls("send-booking-declined-email")).toHaveLength(1);
  });

  it("renews an expired sign-in once and repeats only the email", async () => {
    h.invoke.mockResolvedValueOnce(http(401, { error: "unauthorized" })).mockResolvedValueOnce(sent);
    h.refresh.mockResolvedValue({ data: { session: { access_token: "new" } }, error: null });
    await decline();
    await waitFor(() => expect(emailCalls("send-booking-declined-email")).toHaveLength(2));
    expect(calls("decline_booking_request")).toHaveLength(1);
    expect(h.refresh).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText(/лист клієнту не надіслано/)).toBeNull());
  });

  it("asks to sign in again when the sign-in cannot be renewed", async () => {
    h.invoke.mockResolvedValue(http(401, { error: "unauthorized" }));
    h.refresh.mockResolvedValue({ data: { session: null }, error: { message: "Refresh Token Not Found" } });
    await decline();
    expect(await screen.findByText(/Сервер не зміг перевірити ваш вхід\. Увійдіть в акаунт знову\./)).toBeInTheDocument();
    expect(calls("decline_booking_request")).toHaveLength(1);
    expect(emailCalls("send-booking-declined-email")).toHaveLength(1);
  });

  it("requests no email and reports no failure when the decline itself fails", async () => {
    h.rpc.mockImplementation(async (name: string) => name === "list_session_booking_requests" ? { data: [request], error: null } : { data: null, error: { message: "boom" } });
    await decline();
    await waitFor(() => expect(calls("decline_booking_request")).toHaveLength(1));
    expect(h.invoke).not.toHaveBeenCalled();
    expect(screen.queryByText(/лист клієнту не надіслано/)).toBeNull();
  });
});

describe("deciding a group application", () => {
  const group = { id: "g-1", name: "Синтетична група", publication_status: "published" };
  const open = async () => {
    h.tables.group_registrations = [{ id: "reg-1", group_id: "g-1", person_name: "Synthetic Applicant", email: "client@example.test", status: "pending", submitted_at: "2026-12-16T10:00:00Z", answers: [] }];
    h.tables.groups = [group];
    wrap(<GroupRegistrationsCard group={group} />);
    fireEvent.click(await screen.findByText("Synthetic Applicant"));
  };
  const decisionEmails = () => emailCalls("send-group-email");

  it.each([["Підтвердити", "confirm"], ["Відхилити", "reject"]])("%s: saves the decision once and requests one email", async (label, decision) => {
    h.invoke.mockResolvedValue(sent);
    await open();
    fireEvent.click(await screen.findByRole("button", { name: label }));
    await waitFor(() => expect(decisionEmails()).toHaveLength(1));
    expect(calls("decide_group_registration")).toEqual([["decide_group_registration", { _registration_id: "reg-1", _decision: decision }]]);
    expect(decisionEmails()[0][1]).toEqual({ body: { kind: "decision", registrationId: "reg-1", language: "uk" } });
    expect(screen.queryByText(/лист не надіслано/)).toBeNull();
  });

  it("accepts the count reply of the deployed version as sent, and its zero as not sent", async () => {
    h.invoke.mockResolvedValueOnce({ data: { sent: 1 }, error: null });
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Відхилити" }));
    await waitFor(() => expect(decisionEmails()).toHaveLength(1));
    expect(screen.queryByText(/лист не надіслано/)).toBeNull();
  });

  it.each([["Підтвердити", { data: { sent: 0 }, error: null }, /Ця адреса не приймає листи/] as [string, any, RegExp],
    ...REPLIES.map(([n, r, re]) => [`Відхилити|${n}`, r, re] as [string, any, RegExp])])("keeps the decision and shows the failed email: %s", async (label, reply, reason) => {
    h.invoke.mockResolvedValue(reply);
    await open();
    fireEvent.click(await screen.findByRole("button", { name: label.split("|")[0] }));
    await waitFor(() => expect(screen.getByText("Рішення збережено, але лист не надіслано")).toBeInTheDocument());
    expect(document.body.textContent).toMatch(reason);
    expect(document.body.textContent).not.toMatch(/SMTP|non-2xx|Edge Function/);
    expect(calls("decide_group_registration")).toHaveLength(1);
    expect(decisionEmails()).toHaveLength(1);
  });

  it("with «Повідомити листом» switched off: no email, no failure message", async () => {
    await open();
    fireEvent.click(screen.getByRole("checkbox", { name: "Повідомити листом" }));
    fireEvent.click(await screen.findByRole("button", { name: "Відхилити" }));
    await waitFor(() => expect(calls("decide_group_registration")).toHaveLength(1));
    expect(h.invoke).not.toHaveBeenCalled();
    expect(screen.queryByText(/лист не надіслано/)).toBeNull();
  });

  it("a refused decision requests no email", async () => {
    h.rpc.mockImplementation(async () => ({ data: null, error: { message: "GROUP_FULL" } }));
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Підтвердити" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Група заповнена");
    expect(h.invoke).not.toHaveBeenCalled();
  });
});

describe("cancelling meetings for a day off", () => {
  const seed = () => {
    const apt = (id: string, pref: string | null, email: string | null = `${id}@example.test`) => ({ id, status: "scheduled", scheduled_at: "2026-12-21T09:00:00Z", clients: pref === null ? null : { name: id, email, notification_preference: pref }, services: null });
    h.tables.appointments = [apt("a1", "email_only"), apt("a2", "email_and_telegram"), apt("a3", "telegram_only"), apt("a4", "email_only", null), apt("a5", null), apt("a6", "email_only")];
    h.tables.profiles = [{ user_id: "owner-1", language: "uk" }];
  };
  const run = async () => {
    const qc = new QueryClient();
    const { result } = renderHook(() => useBulkCancelForDayOff(), { wrapper: ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider> });
    let out: any;
    await act(async () => { out = await result.current.mutateAsync({ appointmentIds: ["a1", "a2", "a3", "a4", "a5", "a6"], reason: "Вихідний" }); });
    return out;
  };
  const cancelWrites = () => h.writes.filter((w) => w.table === "appointments" && w.op === "update" && w.patch.status === "cancelled");

  it("counts exactly: clients without email notices are not failures", async () => {
    seed();
    h.invoke.mockImplementation(async (_f: string, o: any) => o.body.appointmentId === "a1" ? sent
      : o.body.appointmentId === "a2" ? { data: { sent: false, reason: "recipient_suppressed" }, error: null } : http(502, { error: "send_failed", code: "invalid_recipient" }));
    const out = await run();
    expect(out).toEqual({ cancelled: 6, emails: { requested: 3, sent: 1, failed: 2, codes: ["suppressed", "provider_rejected"] } });
    expect(cancelWrites()).toHaveLength(6); // every meeting cancelled once, whatever the emails did
    expect(h.tables.appointments.every((a) => a.status === "cancelled")).toBe(true);
    expect(h.invoke.mock.calls.map((c) => c[1].body.appointmentId).sort()).toEqual(["a1", "a2", "a6"]);
  });

  it("an expired sign-in renews once per email and never repeats a cancellation", async () => {
    seed();
    h.invoke.mockResolvedValue(http(401, { error: "unauthorized" }));
    h.refresh.mockResolvedValue({ data: { session: null }, error: { message: "Refresh Token Not Found" } });
    const out = await run();
    expect(out.emails).toEqual({ requested: 3, sent: 0, failed: 3, codes: ["sign_in_required"] });
    expect(cancelWrites()).toHaveLength(6);
    expect(h.invoke).toHaveBeenCalledTimes(3);
  });

  it("stopped midway by a database error: reports what was already cancelled and emailed, without retrying", async () => {
    seed(); h.invoke.mockResolvedValue({ data: { sent: false, reason: "recipient_suppressed" }, error: null });
    h.failUpdateFor = "a3";
    const err: any = await run().catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.partial).toEqual({ cancelled: 2, emails: { requested: 2, sent: 0, failed: 2, codes: ["suppressed"] } });
    expect(cancelWrites()).toHaveLength(2);
    expect(h.invoke).toHaveBeenCalledTimes(2);
    expect(partialCancellationSummary("uk", err)).toBe("Зустрічей скасовано до помилки: 2. Листи про скасування: надіслано 0, не надіслано 2. Ця адреса не приймає листи від Solo .Bizz. Повідомте клієнта іншим способом.");
    expect(partialCancellationSummary("uk", new Error("x"))).toBeUndefined();
  });

  it("all accepted: no failure reported", async () => {
    seed(); h.invoke.mockResolvedValue(sent);
    expect((await run()).emails).toEqual({ requested: 3, sent: 3, failed: 0, codes: [] });
  });
});

describe("reminder bookkeeping", () => {
  it("advances the meeting only for an accepted reminder", () => {
    expect(reminderSavePatch(true, false)).toEqual({ status: "reminder_sent" });
    expect(reminderSavePatch(true, true)).toEqual({ status: "reminder_sent", confirmation_status: "pending" });
    for (const odd of [false, undefined, null, 1, "true"]) expect(reminderSavePatch(odd as any, true)).toBeNull();
  });
});
