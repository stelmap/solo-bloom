import { beforeEach, describe, expect, it, vi } from "vitest";

const open = vi.fn();
const state: { userId: string | null; country: string | null; profileFails: boolean } = { userId: "u1", country: null, profileFails: false };

vi.mock("@paddle/paddle-js", () => ({
  initializePaddle: vi.fn(async () => ({ Checkout: { open } })),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: vi.fn(async () => ({ data: { clientToken: "test_token", environment: "sandbox" }, error: null })) },
    auth: { getSession: vi.fn(async () => ({ data: { session: state.userId ? { user: { id: state.userId } } : null } })) },
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            if (state.profileFails) throw new Error("network");
            return { data: { business_country: state.country }, error: null };
          },
        }),
      }),
    })),
  },
}));

import { openPaddleCheckout } from "@/lib/paddleCheckout";
import { isUkraineCountry, paddleLocale } from "@/lib/paddleLocale";

const settingsFor = async (lang: string, country: string | null, opts: { userId?: string | null; fails?: boolean } = {}) => {
  state.country = country;
  state.userId = opts.userId === undefined ? "u1" : opts.userId;
  state.profileFails = !!opts.fails;
  await openPaddleCheckout("txn_test", lang, {});
  return open.mock.calls.at(-1)![0];
};

describe("Paddle Checkout.open settings", () => {
  beforeEach(() => open.mockClear());

  it("uses Russian for a Ukrainian practice whatever the app language", async () => {
    for (const lang of ["uk", "en", "pl", "de", "fr", "ru"]) {
      for (const country of ["UA", "ua", "Ukraine", "Україна", " Украина "]) {
        expect((await settingsFor(lang, country)).settings.locale).toBe("ru");
      }
    }
  });

  it("falls back to the Ukrainian interface language when the country is unknown", async () => {
    expect((await settingsFor("uk", null)).settings.locale).toBe("ru");
    expect((await settingsFor("uk", "")).settings.locale).toBe("ru");
    expect((await settingsFor("uk", null, { userId: null })).settings.locale).toBe("ru");
    expect((await settingsFor("uk", "FR", { fails: true })).settings.locale).toBe("ru");
    expect((await settingsFor("en", null)).settings.locale).toBe("en");
    expect((await settingsFor("pl", null)).settings.locale).toBe("pl");
  });

  it("keeps the earlier behaviour for a known non-Ukrainian practice", async () => {
    expect((await settingsFor("uk", "FR")).settings.locale).toBe("en");
    expect((await settingsFor("fr", "FR")).settings.locale).toBe("fr");
    expect((await settingsFor("pl", "PL")).settings.locale).toBe("pl");
    expect((await settingsFor("de", "DE")).settings.locale).toBe("de");
    expect((await settingsFor("ru", "PL")).settings.locale).toBe("ru");
  });

  it("opens the given transaction as a light one-page overlay", async () => {
    expect(await settingsFor("uk", "UA")).toEqual({
      transactionId: "txn_test",
      settings: { locale: "ru", displayMode: "overlay", variant: "one-page", theme: "light" },
    });
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe("paddleLocale", () => {
  it("recognises Ukraine by code and by name only", () => {
    expect(isUkraineCountry("UA")).toBe(true);
    expect(isUkraineCountry("Україна")).toBe(true);
    expect(isUkraineCountry("UK")).toBe(false);
    expect(isUkraineCountry("PL")).toBe(false);
    expect(isUkraineCountry(null)).toBe(false);
  });
  it("treats browser-style Ukrainian tags like the interface language", () => {
    expect(paddleLocale("uk-UA")).toBe("ru");
    expect(paddleLocale(undefined)).toBe("en");
  });
});
