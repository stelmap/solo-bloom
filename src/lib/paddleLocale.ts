/**
 * Paddle Checkout has no Ukrainian locale. For the Ukrainian market the form
 * opens in Russian (Paddle's closest supported language); everyone else keeps
 * their app language when Paddle supports it, otherwise English.
 */
const PADDLE_LOCALES = ["en", "pl", "fr", "ru", "de"] as const;
export type PaddleLocale = (typeof PADDLE_LOCALES)[number];

const UKRAINE_NAMES = new Set(["ua", "ukr", "ukraine", "україна", "украина", "ukraina"]);

const clean = (v: string | null | undefined) => String(v ?? "").trim().toLowerCase();

/** True for the stored code "UA" and for Ukraine written out as a name. */
export function isUkraineCountry(country: string | null | undefined): boolean {
  return UKRAINE_NAMES.has(clean(country));
}

/**
 * @param lang    active app language (or a browser tag such as "uk-UA")
 * @param country the practice country saved in the profile, if any
 */
export function paddleLocale(lang: string | null | undefined, country?: string | null): PaddleLocale {
  const known = clean(country) !== "";
  const tag = clean(lang);
  // Known Ukrainian practice: Russian whatever the app language is.
  // Unknown country: a Ukrainian interface is the only signal we have.
  if (known ? isUkraineCountry(country) : tag === "uk" || tag.startsWith("uk-")) return "ru";
  return (PADDLE_LOCALES as readonly string[]).includes(tag) ? (tag as PaddleLocale) : "en";
}

/** Light, single-page overlay for every checkout the app opens. */
export function paddleCheckoutSettings(lang: string | null | undefined, country?: string | null) {
  return { locale: paddleLocale(lang, country), displayMode: "overlay", variant: "one-page", theme: "light" } as const;
}
