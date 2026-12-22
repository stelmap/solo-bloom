# P0 — white screen after operations (app-wide triage)

## Evidence from the published site (read-only, six weeks of recorded visit errors)
| Error | Screens | When | Share of crashes |
|---|---|---|---|
| `NotFoundError: Failed to execute 'removeChild' on 'Node'` / `'insertBefore' on 'Node'` (uncaught) | `/calendar`, `/booking-inbox`, `/settings/practice`, `/plans` | 3–4 Dec (14 errors, 8 visits), 21 Dec 11:09–11:38 UTC (10 errors, 9 visits) | every uncaught rendering error recorded on signed-in screens |
| `Failed to fetch dynamically imported module` | `/`, `/calendar` | 17 and 24 Nov (3) | already recovered by the existing one-time reload |
| Sign-in lock "stolen by another request" | `/auth`, `/calendar`, others | 16–18 Nov, 7 Dec | not a rendering failure |
| `ResizeObserver loop…`, `Script error.`, `Java object is gone` | `/calendar`, `/` | various | browser / in-app-browser noise, harmless |

Click trail before the 21 Dec errors (one desktop window, 1600×689): Dashboard → "booking requests" item → `/booking-inbox` → error about 3 s after the screen opened, with no click; Calendar → meeting → action in the side panel → confirm in the dialog → error within 30 ms; Calendar → dialog → choice in a drop-down → error.

No such error was recorded on `/book/…`, `/group/…`, `/clients` or `/auth`; errors are recorded only for visits that allowed analytics, so absence is not proof.

## Cause
Something outside the app (the browser's automatic page translation, or an extension) replaces the page's text with `<font>` wrappers. React still holds the original text node; its next `removeChild` / `insertBefore` on that node throws (`react-dom` `commitDeletionEffects` → `removeChild`, `commitPlacement` → `insertBefore`). There was no error boundary, so the whole app unmounted: white screen. The operation itself had already been saved.

It is shared, not per-module: any screen that changes text after the page was rewritten is affected.

Proven: the recorded error text and screens; the identical error and blank/broken screen in this draft when translation is imitated; no failure in the same flows without it. Inferred: that page translation (rather than an extension) is what runs on the affected devices.

## Matrix (this draft, synthetic account and records; email sending stubbed)
"Translated" = every text node replaced continuously the way page translation does. "Before" = guard switched off.

| Flow | Plain, before | Translated, before | Translated, fixed 1280×1800 | Translated, fixed 390×844 |
|---|---|---|---|---|
| Public link: pick time → submit request | ok | crash (`insertBefore`, then `removeChild`); request saved | ok | ok |
| Dashboard → booking inbox → create client → confirm | ok | crash in inbox (`removeChild`, status filter `Select`) | ok, request confirmed, meeting created | ok |
| Clients → Add client | ok | crash (`removeChild`, client-language `Select`) | ok, client listed | ok |
| Calendar → new appointment | ok | crash (`removeChild`, dialog button text) | ok, one meeting stored | ok |
| Calendar → meeting → change / reschedule | ok | no crash in this run | ok | ok |
| Sidebar: 9 screens in a row | ok | crash on Payments (`removeChild`, `IncomePage`) | ok | not run |
| Sign-in ↔ register form switch | ok | ok | ok | ok |

After all runs: 6 meetings at 6 distinct times, no duplicate clients, three requests confirmed with client and meeting linked.

## Second cause found by tracing (independent of translation)
`src/pages/Index.tsx` kept the home page empty while "a sign-in return is in the address". It never stopped waiting when the return was refused or cancelled (`#error=…`), when a `?code=` exchange did not complete, or when the address merely contained `code=` inside another word (for example `?promocode=…`). Reproduced in this draft: `/#error=access_denied…`, `/uk/#error=…` and `/?code=…` showed only the cookie banner on an empty page, with no error recorded. Not confirmed on the published site.

## Change
- `src/pages/Index.tsx`: a refused or cancelled return goes to the sign-in page at once with the existing localized "sign-in failed, try again" message; a pending return waits at most 8 s, then does the same; only real `error=` / `code=` / `access_token` parameters count.
- `src/components/ProtectedRoute.tsx`: a failed admin check counts as "not an admin" instead of leaving the page waiting forever (affected only accounts without access).
- `RootErrorBoundary` in `src/main.tsx` around the whole app: shared parts outside the pages (messages, cookie banner, help, install prompt, sign-in and language state) can no longer blank everything.
- `src/lib/domGuard.ts` (installed in `src/main.tsx` before the first render): remembers which element replaced each text node; `removeChild` removes that element, `insertBefore` inserts before it, and a text update puts the original node back. Result: no crash, no leftover or stale text, correct order. Untouched nodes go through the original calls.
- `src/components/AppErrorBoundary.tsx` around the routes: a screen that still fails to draw shows a localized message (uk/en/ru/pl/fr/de) with "Try again" / "Reload page"; resets on navigation. It logs one `screen_failed` line to the browser console: screen address with ids and tokens removed, error type, component names, code locations; the message only when the browser wrote it, with emails and long numbers masked. No client, health or payment data; nothing new is sent anywhere.
- No change to appointment, recurrence, payment, booking, permissions or Google Calendar logic.

## Checks
- `src/test/domGuard.test.tsx` 10/10 (crash, stale value, insertion order, untouched nodes, recovery message, diagnostics without personal data, shared parts, sign-in return). Home page with `#error=…` / `?code=…` now lands on sign-in with the message; `?promocode=…` shows the landing. Full suite 1004 pass; the same 4 older failures (auth email fallback, pricing copy).
- Browser matrix above. Text on the new-appointment dialog and Dashboard compared with and without translation: same words and values.

## Not covered
- Group registration by link and group application decisions, recurring series, payments, settings forms, agreements: not run individually (the cause and fix are shared).
- Real Chrome translation, the owner's devices, a real phone, the published site: not checked. The fix needs publishing to take effect.

## Read, left as is
- The first-load wait for the sign-in state (`AuthContext`) and for the access check (`usePracticeAccess`) end on both success and failure by reading; not exercised with a failing network.
- A page file that fails to download after a new release reloads once (existing behaviour), then shows the recovery message.

## Found on the way (not changed)
- Dashboard "booking requests" counts requests that still need a client, but opens the inbox filtered to "pending" only, so those requests are not listed until the filter is set to "All".
