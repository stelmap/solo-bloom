// Last known subscription state, used when the payment provider cannot be
// reached. Pure (no Deno APIs) so it is covered by the app's unit tests.

export type LastKnownResult = {
  subscribed: boolean;
  on_trial: boolean;
  subscription_end: string | null;
  trial_end: string | null;
  price_id: string | null;
  cancel_at_period_end: boolean;
  discount_percent: number | null;
};

export type LastKnownInput = {
  /** Legacy (pre-Paddle) access already resolved by the caller. */
  hasLegacyAccess: boolean;
  /** The user's subscriptions row, kept current by Paddle webhooks. */
  row: {
    status?: string | null;
    paddle_subscription_id?: string | null;
    current_period_end?: string | null;
    legacy_access_until?: string | null;
  } | null;
  /** Paddle price id of the row's current price, if known. */
  rowPriceId: string | null;
  /** The subscription_cache row of any age. */
  cached: Partial<LastKnownResult> | null;
  now?: number;
};

const EMPTY: LastKnownResult = {
  subscribed: false,
  on_trial: false,
  subscription_end: null,
  trial_end: null,
  price_id: null,
  cancel_at_period_end: false,
  discount_percent: null,
};

const notPast = (v: string | null | undefined, now: number) => !v || new Date(v).getTime() > now;

export function lastKnownSubscription(input: LastKnownInput): LastKnownResult {
  const now = input.now ?? Date.now();
  const { row, cached } = input;

  if (input.hasLegacyAccess) {
    return { ...EMPTY, subscribed: true, subscription_end: row?.current_period_end ?? row?.legacy_access_until ?? null };
  }

  // Webhook-maintained row: the most current record of a Paddle subscription.
  if (
    row?.paddle_subscription_id &&
    (row.status === "active" || row.status === "trialing") &&
    notPast(row.current_period_end, now)
  ) {
    const onTrial = row.status === "trialing";
    const end = row.current_period_end ?? null;
    return {
      subscribed: true,
      on_trial: onTrial,
      subscription_end: end,
      trial_end: onTrial ? end : null,
      price_id: input.rowPriceId ?? cached?.price_id ?? null,
      cancel_at_period_end: cached?.cancel_at_period_end ?? false,
      discount_percent: cached?.discount_percent ?? null,
    };
  }

  // Otherwise the last successful provider check, while its period still runs.
  if (cached && (cached.subscribed || cached.on_trial)) {
    const end = cached.on_trial ? cached.trial_end : cached.subscription_end;
    if (notPast(end, now)) {
      return {
        subscribed: !!cached.subscribed,
        on_trial: !!cached.on_trial,
        subscription_end: cached.subscription_end ?? null,
        trial_end: cached.trial_end ?? null,
        price_id: cached.price_id ?? null,
        cancel_at_period_end: cached.cancel_at_period_end ?? false,
        discount_percent: cached.discount_percent ?? null,
      };
    }
  }

  return { ...EMPTY };
}
