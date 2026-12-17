import { createContext, useContext, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Language, AppLanguage, TranslationKey, getDict, loadLocale, englishDict, setActiveLang, isLocaleLoaded } from "./translations";
import { useProfile, useUpdateProfile } from "@/hooks/useData";
import { track } from "@/lib/analytics";

const LANG_STORAGE_KEY = "app_lang";
const PRE_LOGIN_LANG_KEY = "pre_login_lang";
const LANG_CHANGE_EVENT = "app_lang_change";

function normalizeLang(value: string | null | undefined): AppLanguage | null {
  if (value === "uk" || value === "fr" || value === "en" || value === "pl" || value === "ru" || value === "de") return value;
  return null;
}

/**
 * Language is chosen from the visitor's browser preferences only — never from
 * IP or region. The first supported entry in navigator.languages wins;
 * Ukrainian is the fallback. Russian is therefore only used when the browser
 * itself asks for Russian (or the visitor picks it explicitly).
 */
function getBrowserLang(): AppLanguage {
  try {
    const candidates = [
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language,
    ].filter(Boolean);
    for (const raw of candidates) {
      const tag = String(raw).toLowerCase();
      if (tag.startsWith("uk")) return "uk";
      if (tag.startsWith("pl")) return "pl";
      if (tag.startsWith("fr")) return "fr";
      if (tag.startsWith("ru")) return "ru";
      if (tag.startsWith("de")) return "de";
      if (tag.startsWith("en")) return "en";
    }
  } catch {}
  return "uk";
}

interface LanguageContextType {
  lang: AppLanguage;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  setLang: (lang: AppLanguage) => void;
}

/** Translate a key for a specific language (standalone, no hook needed) */
export function translateFor(
  lang: AppLanguage,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const dict = getDict(lang);
  let text: string | undefined = dict[key];
  if (text === undefined) {
    text = englishDict[key];
  }
  if (text === undefined) {
    const fallback = key.includes(".") ? key.split(".").pop() ?? key : key;
    return fallback.charAt(0).toUpperCase() + fallback.slice(1).replace(/([A-Z])/g, " $1");
  }
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      // Support both {key} and {{key}} placeholders, with optional whitespace.
      const re = new RegExp(`\\{\\{?\\s*${k}\\s*\\}?\\}`, "g");
      text = (text as string).replace(re, String(v));
    });
  }
  return text;
}

/*
 * Three separate things, so a language that was only inferred can never reach a saved profile:
 *  - remembered language (app_lang): the last language the person chose or their account saved;
 *  - pending choice (pre_login_lang): a deliberate pick made while signed out, applied to the
 *    account at the next sign-in and then released; it expires, and values written before this
 *    format existed are ignored because a fallback could have been stored as if it were a choice;
 *  - view language: what a language-specific address (/uk/, ?lang=pl, a booking link) shows.
 *    Kept in memory only, never saved, never sent to the profile.
 */
let pageLang: AppLanguage | null = null; // the open public page's own language
let hintLang: AppLanguage | null = null; // last language-specific address seen in this tab

const PENDING_CHOICE_TTL_MS = 2 * 60 * 60 * 1000;

function announce() {
  try {
    window.dispatchEvent(new CustomEvent(LANG_CHANGE_EVENT, { detail: getStoredLang() }));
  } catch {}
}

/** The language this browser remembers from a deliberate choice or a saved account, if any. */
export function getRememberedLang(): AppLanguage | null {
  try {
    return normalizeLang(localStorage.getItem(LANG_STORAGE_KEY)) || normalizeLang(localStorage.getItem("landing_lang"));
  } catch {}
  return null;
}

/** Language to show before a profile is known: open page > remembered > last localized address > browser. */
export function getStoredLang(): AppLanguage {
  return pageLang || getRememberedLang() || hintLang || getBrowserLang();
}

export function getPageLang(): AppLanguage | null {
  return pageLang;
}

/** A language-specific address is being shown. Display only: nothing is saved. */
export function setViewLang(lang: AppLanguage) {
  if (pageLang === lang && hintLang === lang) return;
  pageLang = lang;
  hintLang = lang;
  announce();
}

/** The language-specific page was left; later pages may still follow it when nothing is remembered. */
export function clearViewLang() {
  if (pageLang === null) return;
  pageLang = null;
  announce();
}

/** An address without a language was opened: forget what earlier addresses suggested. */
export function clearLangHint() {
  if (pageLang === null && hintLang === null) return;
  pageLang = null;
  hintLang = null;
  announce();
}

export function getPreLoginLang(): AppLanguage | null {
  try {
    const [code, stamp] = String(localStorage.getItem(PRE_LOGIN_LANG_KEY) ?? "").split("@");
    const lang = normalizeLang(code);
    const age = Date.now() - Number(stamp);
    if (lang && stamp && Number.isFinite(age) && age >= 0 && age < PENDING_CHOICE_TTL_MS) return lang;
  } catch {}
  return null;
}

/** Remember a language without treating it as a new choice (used when the saved account language arrives). */
function rememberLang(lang: AppLanguage) {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    localStorage.setItem("landing_lang", lang); // keep landing page in sync
  } catch {}
  announce();
}

/** Persist a deliberate language choice to localStorage */
export function setStoredLang(lang: AppLanguage) {
  pageLang = null;
  hintLang = null;
  rememberLang(lang);
}

/** Persist the explicit language chosen before authentication. Call only for a deliberate pick. */
export function setPreLoginLang(lang: AppLanguage) {
  try {
    localStorage.setItem(PRE_LOGIN_LANG_KEY, `${lang}@${Date.now()}`);
  } catch {}
  setStoredLang(lang);
}

export function clearPreLoginLang() {
  try {
    localStorage.removeItem(PRE_LOGIN_LANG_KEY);
  } catch {}
}

const LanguageContext = createContext<LanguageContextType>({
  lang: "en",
  t: (key) => translateFor("en", key),
  setLang: () => {},
});


export function LanguageProvider({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile();
  const updateProfile = useUpdateProfile();
  const [storedLang, setStoredLangState] = useState<AppLanguage>(() => getStoredLang());
  const [preLoginLang, setPreLoginLangState] = useState<AppLanguage | null>(() => getPreLoginLang());
  const [viewLang, setViewLangState] = useState<AppLanguage | null>(() => getPageLang());
  // Bumped each time a non-EN locale finishes loading so consumers re-render.
  const [localeVersion, setLocaleVersion] = useState(0);

  // Listen for in-app language changes (e.g. from landing page toggle)
  useEffect(() => {
    const storageHandler = () => {
      setStoredLangState(getStoredLang());
      setPreLoginLangState(getPreLoginLang());
      setViewLangState(getPageLang());
    };
    const handler = storageHandler;
    window.addEventListener(LANG_CHANGE_EVENT, handler);
    window.addEventListener("storage", storageHandler);
    return () => {
      window.removeEventListener(LANG_CHANGE_EVENT, handler);
      window.removeEventListener("storage", storageHandler);
    };
  }, []);

  // Priority: the open language-specific page (display only) > deliberate pre-login choice
  // > saved profile > remembered / browser fallback.
  const profileLang = normalizeLang(profile?.language);
  const wanted: AppLanguage = viewLang || preLoginLang || profileLang || storedLang;
  // Keep showing the previous language until the new dictionary is in memory, so a switch
  // (for example to the account language on another device) never flashes English text.
  const [shown, setShown] = useState<AppLanguage>(wanted);
  const lang: AppLanguage = isLocaleLoaded(wanted) ? wanted : isLocaleLoaded(shown) ? shown : wanted;
  useEffect(() => {
    if (isLocaleLoaded(wanted)) { setShown(wanted); return; }
    let cancelled = false;
    loadLocale(wanted).then(() => { if (!cancelled) setShown(wanted); }).catch(() => { if (!cancelled) setShown(wanted); });
    return () => { cancelled = true; };
  }, [wanted]);

  // Lazily fetch non-English locales on first use, then trigger a re-render.
  useEffect(() => {
    if (lang === "en") return;
    let cancelled = false;
    loadLocale(lang).then(() => {
      if (!cancelled) setLocaleVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [lang]);

  // Keep localStorage in sync with saved preferences unless a pre-login choice is being applied.
  useEffect(() => {
    if (profileLang && !preLoginLang) {
      rememberLang(profileLang);
    }
  }, [profileLang, preLoginLang]);

  const appliedChoice = useRef<AppLanguage | null>(null);
  // Apply the explicit pre-login language to the authenticated profile, then release the override.
  useEffect(() => {
    if (!profile || !preLoginLang) return;
    if (profileLang === preLoginLang) {
      appliedChoice.current = null;
      clearPreLoginLang();
      setPreLoginLangState(null);
      return;
    }
    // One request per chosen language: re-renders while the save is on its way must not repeat it.
    if (!updateProfile.isPending && appliedChoice.current !== preLoginLang) {
      appliedChoice.current = preLoginLang;
      updateProfile.mutate({ language: preLoginLang }, { onError: () => { appliedChoice.current = null; } });
    }
  }, [profile, profileLang, preLoginLang, updateProfile]);

  // Publish the active language so non-React code (error messages) matches the UI.
  useEffect(() => {
    setActiveLang(lang);
  }, [lang]);

  // Keep <html lang> in sync so assistive tech announces the right language.
  useEffect(() => {
    try {
      document.documentElement.lang = lang;
    } catch {}
  }, [lang]);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>): string =>
      translateFor(lang, key, params),
    // localeVersion bump invalidates memo so consumers re-render once a lazy locale arrives.
    [lang, localeVersion]
  );

  const setLang = useCallback((newLang: AppLanguage) => {
    clearPreLoginLang();
    setStoredLang(newLang);
    setStoredLangState(newLang);
    setPreLoginLangState(null);
    setViewLangState(null);
    track("language_changed", { language: newLang });
  }, []);

  return (
    <LanguageContext.Provider value={{ lang, t, setLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);
