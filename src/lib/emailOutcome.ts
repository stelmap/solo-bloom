import { supabase } from "@/integrations/supabase/client";

/** Why a notification email was not sent; shown and stored instead of raw server text. */
export type EmailFailure =
  | "sign_in_required"
  | "not_allowed"
  | "not_found"
  | "no_recipient"
  | "suppressed"
  | "no_meeting"
  | "skipped"
  | "provider_rejected"
  | "refused"
  | "server_error"
  | "network"
  | "unexpected_response";

export type EmailOutcome = { ok: true } | { ok: false; code: EmailFailure; error: string };

export interface ReadOptions {
  /** Extra server codes that mean "the sign-in could not be verified". */
  authCodes?: string[];
  /** The group decision endpoint deployed before MAIL-02 answers `sent: 1 | 0`. */
  countReply?: boolean;
}

const SAFE = /^[a-z0-9_]{1,48}$/;
export const emailFailure = (code: EmailFailure, detail?: unknown): EmailOutcome => {
  const extra = typeof detail === "number" ? String(detail) : typeof detail === "string" && SAFE.test(detail) ? detail : "";
  return { ok: false, code, error: extra ? `${code}:${extra}` : code };
};

/**
 * Turns a function reply into an outcome. Only an explicit "sent" from the
 * server counts as sent: a skipped or suppressed reply, an unreadable or
 * unknown reply and every non-2xx answer are failures, and server text is
 * reduced to short codes so nothing raw reaches the screen or storage.
 */
export async function readEmailOutcome(reply: { data?: any; error?: any } | null | undefined, opts: ReadOptions = {}): Promise<EmailOutcome> {
  const { data, error } = reply ?? {};
  if (!reply) return emailFailure("unexpected_response");
  if (!error) {
    if (!data || typeof data !== "object") return emailFailure("unexpected_response");
    if (data.sent === true || (opts.countReply && data.sent === 1)) return { ok: true };
    if (data.sent === false && data.reason === "no_appointment") return emailFailure("no_meeting");
    if (data.sent === false || (opts.countReply && data.sent === 0)) return emailFailure("suppressed", data.reason);
    if (data.skipped === "no_email") return emailFailure("no_recipient");
    if (data.skipped) return emailFailure("skipped", data.skipped);
    return emailFailure("unexpected_response");
  }
  const res = error?.context;
  if (!res || typeof res.status !== "number") return emailFailure("network");
  let body: any = null;
  try {
    body = typeof res.clone === "function" ? await res.clone().json() : await res.json();
  } catch {
    body = null;
  }
  const status: number = res.status;
  const code = typeof body?.error === "string" ? body.error : "";
  if (status === 401 || opts.authCodes?.includes(code)) return emailFailure("sign_in_required");
  if (status === 403) return emailFailure("not_allowed");
  if (status === 404) return emailFailure("not_found");
  if (code === "client_has_no_email") return emailFailure("no_recipient");
  if (code === "send_unconfirmed") return emailFailure("unexpected_response");
  if (code === "send_failed") {
    return body?.code === "not_completed" ? emailFailure("server_error", status) : emailFailure("provider_rejected", body?.code ?? body?.providerStatus);
  }
  return emailFailure(status >= 400 && status < 500 ? "refused" : "server_error", status);
}

/**
 * Asks one email function to send and reports the outcome; never throws.
 * When the server cannot verify the sign-in, the sign-in is renewed once and
 * the request repeated once — the server refuses before sending, checks the
 * owner again, and each request carries the same delivery key, so the repeat
 * cannot produce a second message. Nothing else is retried.
 */
export async function requestEmail(fn: string, body: Record<string, unknown>, opts: ReadOptions = {}): Promise<EmailOutcome> {
  const attempt = async (): Promise<EmailOutcome> => {
    try {
      return await readEmailOutcome(await supabase.functions.invoke(fn, { body }), opts);
    } catch {
      return emailFailure("network");
    }
  };
  let result = await attempt();
  if (result.ok === false && result.code === "sign_in_required") {
    try {
      const { data: renewed, error: renewError } = await supabase.auth.refreshSession();
      if (!renewError && renewed?.session?.access_token) result = await attempt();
    } catch {
      /* stays sign_in_required */
    }
  }
  if (result.ok === false) console.warn(`${fn}: email not sent:`, result.error);
  return result;
}

/** Totals for a bulk action that may email several clients. */
export interface EmailTally { requested: number; sent: number; failed: number; codes: EmailFailure[] }
export function tallyEmails(outcomes: EmailOutcome[]): EmailTally {
  const failures = outcomes.filter((o): o is Extract<EmailOutcome, { ok: false }> => o.ok === false);
  return { requested: outcomes.length, sent: outcomes.length - failures.length, failed: failures.length, codes: [...new Set(failures.map((f) => f.code))] };
}
