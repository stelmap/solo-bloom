/**
 * Paddle Checkout has no Ukrainian locale, so Ukrainian (and anything
 * unknown) opens the payment form in English. Supported app languages
 * are passed through unchanged.
 */
const PADDLE_LOCALES = ["en", "pl", "fr", "ru", "de"] as const;
export type PaddleLocale = (typeof PADDLE_LOCALES)[number];

export function paddleLocale(lang: string | null | undefined): PaddleLocale {
  return (PADDLE_LOCALES as readonly string[]).includes(String(lang)) ? (lang as PaddleLocale) : "en";
}

/** Light, single-page overlay for every checkout the app opens. */
export function paddleCheckoutSettings(lang: string | null | undefined) {
  return { locale: paddleLocale(lang), displayMode: "overlay", variant: "one-page", theme: "light" } as const;
}
