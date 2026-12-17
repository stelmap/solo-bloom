import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";

let mockProfile: { language?: string } | null = null;
const updateMock = vi.fn();
vi.mock("@/hooks/useData", () => ({
  useProfile: () => ({ data: mockProfile }),
  useUpdateProfile: () => ({
    mutate: (vars: any) => { updateMock(vars); mockProfile = { ...(mockProfile ?? {}), ...vars }; },
    isPending: false,
  }),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), onTracked: vi.fn() }));

import {
  LanguageProvider, useLanguage, clearLangHint, clearViewLang, getPreLoginLang, getRememberedLang,
  getStoredLang, setPreLoginLang, setStoredLang, setViewLang,
} from "@/i18n/LanguageContext";
import { landingAddressLanguage, landingLanguage, rememberedLandingTarget } from "@/lib/landingRoutes";
import RedesignedLanding from "@/components/landing/RedesignedLanding";
import { oc } from "@/lib/landingOfferCopy";

function Probe() {
  const { lang, setLang } = useLanguage();
  return <button data-testid="lang" onClick={() => setLang("en")}>{lang}</button>;
}
const app = () => render(<LanguageProvider><Probe /></LanguageProvider>);
const shown = () => screen.getByTestId("lang").textContent;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 40)); });
const browser = (tag: string) => {
  Object.defineProperty(navigator, "language", { value: tag, configurable: true });
  Object.defineProperty(navigator, "languages", { value: [tag], configurable: true });
};
const saved = () => ({ app: localStorage.getItem("app_lang"), pending: getPreLoginLang() });

beforeEach(() => {
  cleanup(); localStorage.clear(); clearLangHint(); mockProfile = null; updateMock.mockClear(); browser("en-US");
  class IO { observe() {} disconnect() {} unobserve() {} }
  (globalThis as any).IntersectionObserver = IO;
});

describe("remembered language — what counts as a choice", () => {
  it("a deliberate choice is remembered and pending for the next sign-in", () => {
    setPreLoginLang("uk");
    expect(saved()).toEqual({ app: "uk", pending: "uk" });
    expect(getStoredLang()).toBe("uk");
  });

  it("a language-specific address is display only: nothing is stored, nothing is pending", () => {
    setViewLang("pl");
    expect(getStoredLang()).toBe("pl");
    expect(saved()).toEqual({ app: null, pending: null });
    expect(localStorage.length).toBe(0);
  });

  it("an old pending value written without a time (possibly a fallback) is ignored", () => {
    localStorage.setItem("pre_login_lang", "en");
    expect(getPreLoginLang()).toBeNull();
  });

  it("a pending choice expires after two hours and never arrives from the future", () => {
    localStorage.setItem("pre_login_lang", `uk@${Date.now() - 2 * 60 * 60 * 1000 - 1}`);
    expect(getPreLoginLang()).toBeNull();
    localStorage.setItem("pre_login_lang", `uk@${Date.now() + 60_000}`);
    expect(getPreLoginLang()).toBeNull();
    localStorage.setItem("pre_login_lang", `uk@${Date.now() - 60_000}`);
    expect(getPreLoginLang()).toBe("uk");
  });

  it("stores a language code and a time only — no personal information", () => {
    setPreLoginLang("uk");
    const all = Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)!]));
    expect(Object.keys(all).sort()).toEqual(["app_lang", "landing_lang", "pre_login_lang"]);
    expect(all.app_lang).toBe("uk");
    expect(all.pre_login_lang).toMatch(/^uk@\d+$/);
  });

  it("order before sign-in: open page > remembered > last localized address > browser", () => {
    browser("de-DE");
    expect(getStoredLang()).toBe("de");
    setViewLang("pl"); clearViewLang();
    expect(getStoredLang()).toBe("pl"); // first-time visitor coming from /pl/
    setStoredLang("uk"); setViewLang("pl");
    expect(getStoredLang()).toBe("pl"); // while the Polish page is open
    clearViewLang();
    expect(getStoredLang()).toBe("uk"); // remembered wins once the page is left
  });
});

describe("remembered language — the saved profile", () => {
  it("visiting localized addresses never writes the profile or the remembered language", async () => {
    setStoredLang("uk"); mockProfile = { language: "uk" };
    app(); await settle();
    for (const l of ["en", "pl", "fr", "de", "ru"] as const) { act(() => setViewLang(l)); await settle(); }
    act(() => clearViewLang()); await settle();
    expect(updateMock).not.toHaveBeenCalled();
    expect(saved()).toEqual({ app: "uk", pending: null });
    await waitFor(() => expect(shown()).toBe("uk"));
  });

  it("the owner's case: the old forced-English leftover does not overwrite a Ukrainian profile", async () => {
    localStorage.setItem("pre_login_lang", "en"); // written by the old home page as if it were a choice
    localStorage.setItem("app_lang", "uk"); mockProfile = { language: "uk" };
    app(); await settle();
    expect(updateMock).not.toHaveBeenCalled();
    await waitFor(() => expect(shown()).toBe("uk"));
  });

  it("a deliberate choice before sign-in is saved to the account once and then released", async () => {
    setPreLoginLang("uk"); mockProfile = { language: "en" };
    const view = app(); await settle();
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledWith({ language: "uk" });
    view.rerender(<LanguageProvider><Probe /></LanguageProvider>); await settle();
    expect(getPreLoginLang()).toBeNull();
    expect(localStorage.getItem("app_lang")).toBe("uk");
  });

  it("second account on the same device: its saved language wins and is not overwritten", async () => {
    setStoredLang("uk"); mockProfile = { language: "pl" }; // previous person used Ukrainian
    app(); await settle();
    await waitFor(() => expect(shown()).toBe("pl"));
    expect(updateMock).not.toHaveBeenCalled();
    expect(localStorage.getItem("app_lang")).toBe("pl");
  });

  it("another device with nothing remembered: the account language wins over the browser", async () => {
    browser("en-US"); mockProfile = { language: "uk" };
    app(); await settle();
    await waitFor(() => expect(shown()).toBe("uk"));
    expect(updateMock).not.toHaveBeenCalled();
    expect(getRememberedLang()).toBe("uk");
  });

  it("switching back to English on purpose works and is remembered", async () => {
    setStoredLang("uk");
    app(); await settle();
    await waitFor(() => expect(shown()).toBe("uk"));
    act(() => screen.getByTestId("lang").click()); await settle();
    expect(shown()).toBe("en");
    expect(getRememberedLang()).toBe("en");
  });

  it("never shows a language whose texts are not in memory yet (no English flash on switch)", async () => {
    setStoredLang("en"); app(); await settle();
    const seen: (string | null)[] = [];
    act(() => setStoredLang("fr")); seen.push(shown());
    await waitFor(() => expect(shown()).toBe("fr"));
    const { isLocaleLoaded } = await import("@/i18n/translations");
    expect(isLocaleLoaded("fr")).toBe(true);
    expect(seen.every((l) => l === "en" || l === "fr")).toBe(true);
  });
});

describe("home address", () => {
  it("the bare address names no language; language addresses do", () => {
    expect(landingAddressLanguage("/", "")).toBeNull();
    expect(landingAddressLanguage("/uk/", "")).toBe("uk");
    expect(landingAddressLanguage("/", "?lang=pl")).toBe("pl");
    expect(landingLanguage("/", "")).toBe("en"); // static pages and first-time visitors: unchanged
  });

  it("returning visitor goes to the remembered language; English and first-time visitors stay", () => {
    expect(rememberedLandingTarget("uk", "/", "")).toBe("/uk/");
    expect(rememberedLandingTarget("uk", "/", "?trial=1", "#pricing")).toBe("/uk/?trial=1#pricing");
    expect(rememberedLandingTarget("en", "/", "")).toBeNull();
    expect(rememberedLandingTarget(null, "/", "")).toBeNull();
    expect(rememberedLandingTarget("uk", "/pl/", "")).toBeNull();
    expect(rememberedLandingTarget("uk", "/auth", "")).toBeNull();
  });

  it("sign-in callbacks and addresses naming a language are never redirected", () => {
    expect(rememberedLandingTarget("uk", "/", "?code=abc")).toBeNull();
    expect(rememberedLandingTarget("uk", "/", "?error=access_denied")).toBeNull();
    expect(rememberedLandingTarget("uk", "/", "", "#access_token=x&type=recovery")).toBeNull();
    expect(rememberedLandingTarget("uk", "/", "?lang=pl")).toBeNull();
  });

  it("the before-paint script in index.html decides exactly like the app rule", () => {
    const html = readFileSync("index.html", "utf8");
    const script = /<script>\s*(\(function \(\) \{[\s\S]*?\}\)\(\);)\s*<\/script>/.exec(html)?.[1];
    expect(script).toBeTruthy();
    const run = (remembered: string | null, pathname: string, search = "", hash = "") => {
      let target: string | null = null;
      const location = { pathname, search, hash, replace: (to: string) => { target = to; } };
      const storage = { getItem: (k: string) => (k === "app_lang" ? remembered : null) };
      const hidden: string[] = [];
      const style = { textContent: "" };
      const document = {
        createElement: () => style, head: { appendChild: () => hidden.push(style.textContent) },
        documentElement: { style: {} as Record<string, string> },
      };
      new Function("location", "localStorage", "document", "setTimeout", script!)(location, storage, document, () => 0);
      // The English home snapshot is hidden on every address that is not a home page, and only there.
      const home = /^\/(?:(?:uk|en|pl|de|fr|ru)\/?)?$/.test(pathname);
      expect(hidden, pathname).toEqual(home ? [] : ["#landing-prerender{display:none!important}"]);
      expect(document.documentElement.style.visibility, pathname).toBe(target ? "hidden" : undefined);
      return target;
    };
    const cases: [string | null, string, string, string][] = [];
    for (const l of [null, "en", "uk", "pl", "de", "fr", "ru", "xx"])
      for (const p of ["/", "/uk/", "/auth", "/dashboard"])
        for (const s of ["", "?trial=1", "?lang=pl", "?code=abc", "?error=x", "?ref=a&utm_source=b"])
          for (const h of ["", "#pricing", "#access_token=abc", "#error=denied"]) cases.push([l, p, s, h]);
    for (const [l, p, s, h] of cases) {
      const valid = ["en", "uk", "pl", "de", "fr", "ru"].includes(String(l)) ? (l as any) : null;
      expect(run(l, p, s, h), JSON.stringify([l, p, s, h])).toBe(rememberedLandingTarget(valid, p, s, h));
    }
    expect(cases.length).toBe(768);
  });
});

function Where() { const l = useLocation(); return <span data-testid="where">{l.pathname + l.search}</span>; }
const landing = (url: string) => render(
  <HelmetProvider><MemoryRouter initialEntries={[url]}><Where /><Routes>
    <Route path="/" element={<RedesignedLanding />} />
    <Route path="/:l" element={<RedesignedLanding />} />
  </Routes></MemoryRouter></HelmetProvider>,
);
const headline = () => screen.getByRole("heading", { level: 1 }).textContent;

describe("home page", () => {
  it("first-time visitor on the bare address: English, and nothing is stored", async () => {
    browser("uk-UA");
    landing("/"); await settle();
    expect(headline()).toBe(oc("en", "headline"));
    expect(screen.getByTestId("where").textContent).toBe("/");
    expect(localStorage.length).toBe(0);
  });

  it("returning Ukrainian visitor on the bare address: Ukrainian from the very first render", async () => {
    setStoredLang("uk");
    // The very first render, before any effect runs.
    const first = renderToString(<HelmetProvider context={{}}><MemoryRouter initialEntries={["/"]}><RedesignedLanding /></MemoryRouter></HelmetProvider>);
    expect(first).toContain(oc("uk", "headline"));
    expect(first).not.toContain(oc("en", "headline"));
    landing("/"); await settle();
    expect(screen.getByTestId("where").textContent).toBe("/uk/");
    expect(headline()).toBe(oc("uk", "headline"));
    expect(saved()).toEqual({ app: "uk", pending: null });
  });

  it("a language address shows that language without changing what is remembered", async () => {
    setStoredLang("uk");
    landing("/pl/"); await settle();
    expect(headline()).toBe(oc("pl", "headline"));
    expect(saved()).toEqual({ app: "uk", pending: null });
  });

  it("each of the six language addresses keeps its own content for a first-time visitor", async () => {
    for (const l of ["uk", "en", "pl", "de", "fr", "ru"] as const) {
      cleanup(); clearLangHint();
      landing(`/${l}/`); await settle();
      expect(headline()).toBe(oc(l, "headline"));
      expect(localStorage.length).toBe(0);
    }
  });

  it("choosing a language in the selector is a deliberate choice", async () => {
    landing("/"); await settle();
    const select = screen.getAllByRole("combobox")[0] as HTMLSelectElement;
    await act(async () => { select.value = "fr"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await settle();
    expect(screen.getByTestId("where").textContent).toBe("/fr/");
    expect(saved()).toEqual({ app: "fr", pending: "fr" });
  });
});
