# src/i18n

- Three language notions stay separate: remembered (`app_lang`, written only by a deliberate choice or the saved profile), pending choice (`pre_login_lang`, `lang@time`, expires, applied to the profile once) and view language (in memory, from a language-specific address). Only `setPreLoginLang`/`setLang` may be called for a deliberate pick; pages that merely show a URL language call `setViewLang`, so an inferred language can never overwrite a profile.
- The bare home address follows the remembered language via `rememberedLandingTarget` and the matching before-paint script in `index.html`; keep the two in step (a test compares them).
