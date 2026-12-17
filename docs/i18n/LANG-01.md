# LANG-01 — remembered interface language

Preview only. No database change, no deploy, no live account touched.

## Cause
- The home page treated its own English default on the bare address as if the visitor had chosen English:
  it stored it as the remembered language and as a pending choice.
- At the next sign-in that pending "choice" was written into the account, replacing Ukrainian.
- The same pattern existed on legal pages (`?lang=`), the demo (`?lang=`), the public booking page, the
  agreement invitation page and the not-found page: opening an address in some language stored it.
- Separately, sign-in and app pages on the published site briefly showed the English home snapshot that
  the fallback file carries, and non-English texts were loaded only after the first render.

## Rule now
| Notion | Where | Written by |
|---|---|---|
| Remembered language | `app_lang` (+ `landing_lang`) | a deliberate choice, or the saved account language after sign-in |
| Pending choice | `pre_login_lang` = `code@time`, valid 2 hours | a deliberate choice while signed out; saved to the account once, then removed |
| View language | memory only | a language-specific address (`/uk/`, `?lang=pl`, booking link) — display only |

- Shown language: open language-specific page > pending choice > account > remembered > last localized address > browser.
- Bare `/`: remembered language (redirect to `/<lang>/`, before first paint); English when nothing is remembered.
- `/auth`: remembered language; browser language for a first-time visitor (as before).
- Old pending values without a time are ignored — they may be the forced English.

## Not restored automatically
An account that the old behaviour already switched to English stays English until the owner picks
Ukrainian once (sign-in page, home selector or Settings). There is no record of what it was before.

## Tests
- `src/test/rememberedLanguage.test.tsx` — 22 (includes 768 address combinations: page script = app rule)
- Existing language tests — 27, one wait adjusted; page-not-found test mock renamed
- Isolated browser, Preview server — 40/40 (`check.py`)
- Isolated browser, publish-style local build — 14/14 (`built.py`)
