import { describe, expect, it } from "vitest";
import { lastKnownSubscription } from "../../supabase/functions/check-subscription/lastKnown";

const now = new Date("2026-12-15T12:00:00Z").getTime();
const future = "2027-01-12T00:00:00Z";
const past = "2026-10-15T00:00:00Z";

describe("last known subscription when the payment provider check fails", () => {
  it("keeps a paying Paddle subscriber subscribed with their plan", () => {
    const r = lastKnownSubscription({
      hasLegacyAccess: false,
      row: { status: "active", paddle_subscription_id: "sub_1", current_period_end: future },
      rowPriceId: "pri_1",
      cached: { subscribed: true, price_id: "pri_old", cancel_at_period_end: true, discount_percent: 50 },
      now,
    });
    expect(r).toMatchObject({ subscribed: true, on_trial: false, subscription_end: future, price_id: "pri_1", cancel_at_period_end: true, discount_percent: 50 });
  });

  it("keeps a subscriber from the last successful check when no row matches", () => {
    const r = lastKnownSubscription({
      hasLegacyAccess: false, row: null, rowPriceId: null,
      cached: { subscribed: true, on_trial: false, subscription_end: future, price_id: "pri_2" },
      now,
    });
    expect(r).toMatchObject({ subscribed: true, price_id: "pri_2", subscription_end: future });
  });

  it("does not grant access once the paid period has ended", () => {
    const r = lastKnownSubscription({
      hasLegacyAccess: false,
      row: { status: "active", paddle_subscription_id: "sub_1", current_period_end: past },
      rowPriceId: "pri_1",
      cached: { subscribed: true, subscription_end: past },
      now,
    });
    expect(r.subscribed).toBe(false);
  });

  it("does not grant access to someone who never subscribed", () => {
    const r = lastKnownSubscription({ hasLegacyAccess: false, row: { status: "legacy" }, rowPriceId: null, cached: { subscribed: false }, now });
    expect(r).toMatchObject({ subscribed: false, price_id: null });
  });

  it("keeps legacy access", () => {
    const r = lastKnownSubscription({ hasLegacyAccess: true, row: { status: "active", legacy_access_until: future }, rowPriceId: null, cached: null, now });
    expect(r).toMatchObject({ subscribed: true, subscription_end: future });
  });
});
