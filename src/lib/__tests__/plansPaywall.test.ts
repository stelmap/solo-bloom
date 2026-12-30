import { afterEach, describe, expect, it, vi } from "vitest";
import { plansPaywallText } from "@/i18n/plansPaywallText";
import { oc } from "@/lib/landingOfferCopy";

const LANGS = ["en", "uk", "pl", "de", "fr", "ru"] as const;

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
