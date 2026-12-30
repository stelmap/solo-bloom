import { initializePaddle, type Paddle } from "@paddle/paddle-js";
import { supabase } from "@/integrations/supabase/client";
import { paddleCheckoutSettings } from "@/lib/paddleLocale";

/** Paddle only launches its overlay from approved domains. */
export const CANONICAL_HOST = "solo-bizz.com";
export const isApprovedHost = (host: string) =>
  host === CANONICAL_HOST || host === "localhost" || host.startsWith("localhost:");

export type PaddleHandlers = {
  onCompleted?: () => void;
  onClosed?: () => void;
  onError?: () => void;
};

let paddlePromise: Promise<Paddle | undefined> | null = null;
let handlers: PaddleHandlers = {};
let completed = false;

function getPaddle() {
  if (!paddlePromise) {
    paddlePromise = (async () => {
      const { data, error } = await supabase.functions.invoke("paddle-config");
      if (error || !data?.clientToken) throw error ?? new Error("missing_client_token");
      return initializePaddle({
        token: data.clientToken,
        environment: data.environment === "production" ? "production" : "sandbox",
        eventCallback: (event) => {
          if (event?.name === "checkout.completed") {
            completed = true;
            handlers.onCompleted?.();
          } else if (event?.name === "checkout.error") {
            handlers.onError?.();
          } else if (event?.name === "checkout.closed" && !completed) {
            window.__lovableEvents?.track?.("project.checkout_closed_without_purchase", {});
            handlers.onClosed?.();
          }
        },
      });
    })().catch((e) => {
      paddlePromise = null;
      throw e;
    });
  }
  return paddlePromise;
}

/**
 * Practice country saved in the signed-in profile, or null when unknown.
 * Read here (not passed in by pages) so the overlay never opens before it is
 * known; any failure simply means "unknown" and never blocks checkout.
 */
async function profileCountry(): Promise<string | null> {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const userId = auth?.session?.user?.id;
    if (!userId) return null;
    const { data } = await supabase.from("profiles").select("business_country").eq("user_id", userId).maybeSingle();
    return ((data as any)?.business_country as string | null) ?? null;
  } catch {
    return null;
  }
}

/** Opens the Paddle overlay for an existing transaction. Throws if it cannot. */
export async function openPaddleCheckout(transactionId: string, lang: string, h: PaddleHandlers) {
  const [paddle, country] = await Promise.all([getPaddle(), profileCountry()]);
  if (!paddle) throw new Error("paddle_unavailable");
  handlers = h;
  completed = false;
  // Paddle has no Ukrainian locale; see paddleLocale for the market rule.
  paddle.Checkout.open({ transactionId, settings: paddleCheckoutSettings(lang, country) });
}
