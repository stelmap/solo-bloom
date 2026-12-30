import { afterEach, describe, expect, it, vi } from "vitest";
import { paddleCheckoutSettings, paddleLocale } from "@/lib/paddleLocale";
import { paddleFieldHelp, plansPaywallText } from "@/i18n/plansPaywallText";
import { oc } from "@/lib/landingOfferCopy";

const LANGS = ["en", "uk", "pl", "de", "fr", "ru"] as const;

describe("Paddle checkout language", () => {
  it("opens in English for Ukrainian, which Paddle does not offer", () => {
    expect(paddleLocale("uk")).toBe("en");
    expect(paddleLocale("uk-UA")).toBe("en");
    expect(paddleLocale(undefined)).toBe("en");
  });
  it("keeps the languages Paddle supports", () => {
    for (const l of ["en", "pl", "fr", "ru", "de"]) expect(paddleLocale(l)).toBe(l);
  });
  it("uses the light one-page overlay", () => {
    expect(paddleCheckoutSettings("uk")).toEqual({ locale: "en", displayMode: "overlay", variant: "one-page", theme: "light" });
  });
});

describe("Paddle field note", () => {
  it("is shown in Ukrainian only and names the English fields", () => {
    const help = paddleFieldHelp("uk");
    expect(help?.fields.map((f) => f.en)).toEqual(["Country", "ZIP / Postal code", "Subscribe now / Pay"]);
    for (const l of LANGS) if (l !== "uk") expect(paddleFieldHelp(l)).toBeNull();
  });
});

describe("plan cards", () => {
  it("show three or four key benefits per plan in every language", () => {
    for (const l of LANGS) {
      for (const key of ["soloHighlights", "proHighlights"] as const) {
        const items = oc(l, key).split("|");
        expect(items.length).toBeGreaterThanOrEqual(3);
        expect(items.length).toBeLessThanOrEqual(4);
        expect(items.every((i) => i.trim().length > 0)).toBe(true);
      }
    }
  });
  it("state the renewal for every billing period in every language", () => {
    for (const l of LANGS) {
      const t = plansPaywallText(l);
      expect(new Set(Object.values(t.renews)).size).toBe(3);
      expect(t.showAll).not.toBe(t.hideAll);
    }
  });
});

describe("interface language without an explicit choice", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); localStorage.clear(); });
  const load = async (languages: string[]) => {
    vi.resetModules();
    localStorage.clear();
    vi.stubGlobal("navigator", { ...navigator, languages, language: languages[0] });
    return import("@/i18n/LanguageContext");
  };
  it("is Ukrainian for uk and uk-UA browsers", async () => {
    expect((await load(["uk"])).getStoredLang()).toBe("uk");
    expect((await load(["uk-UA", "en-US"])).getStoredLang()).toBe("uk");
  });
  it("keeps other browser languages and an explicit choice", async () => {
    expect((await load(["pl-PL"])).getStoredLang()).toBe("pl");
    const m = await load(["uk-UA"]);
    localStorage.setItem("app_lang", "en");
    expect(m.getStoredLang()).toBe("en");
  });
});
