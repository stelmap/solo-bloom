# Roadmap

## PAY-EDIT-01 remove a wrongly recorded payment before completion — 29 December 2026 (draft only)
- Done in this draft: recorded payments listed on the card of a not-yet-completed meeting, each with a remove icon (delete, or detach for shared/prepayment); the edit window was removed at the owner's request.
- Waits on owner: what should happen to an issued invoice when its payment is deleted (today it stays in the register, unlinked, as with deletion from Payments).

## GROUP-UX-01 application history, participants, message editor — 28 December 2026 (draft only)
- [x] Built and checked in the draft with example data (docs/groups/GROUP-UX-01/README.md).
- [ ] Waits on owner: accept the draft (database change 0050), deploy send-group-email and send-group-application-notification, publish — in that order.

## P0 technical queue — started 28 December 2026 (Preview only; nothing published, deployed or applied)
- [x] 1 REQ-VIS-01 critical defect: no "confirmed" page text or email without a meeting; database fix prepared and tested locally (docs/booking/REQ-VIS-01-auto-confirm/).
- [ ] 1 REQ-VIS-01 rest: waits on owner — apply the prepared database fix; deploy the email function; then synthetic end-to-end run request → receipt → calendar → payment once in Income, and Safari/iPhone check.
- [ ] 2 BIL-LEGACY: queued. Admin labels/source/expiry and paid-customer counts in Preview first; access-code mechanism design only (needs owner approval).
- [ ] 3 ANA-PROD-01: queued. Page still reads at most 5,000 rows twice; plan in docs/analytics/ANA-PROD-01-plan.md; server aggregates need a database change (approval).
- [ ] 4 Training hours: queued, nothing exists (Supervision page is a different feature). Needs a new table + private file storage (approval), plan tier decision, legal basis check.
- [ ] 5 Documentation retention: queued, design document only; no deletion or GDPR workflow change.
- [ ] 6 SEO-01: queued. Stage 1 audit of 3 consented profile addresses (owner to name them); sitemap is a static file with one profile.
- Held, not part of this queue: OPT-01 / OPT-01-R, CHILD, P1/P2.

## CHILD Child & Guardian Management — started 28 December 2026 in the draft «CHILD-01–12 · Батьки та опікуни» (nothing live)
- [x] WP 0: discovery and plan in docs/children/CHILD-00-discovery-and-plan.md.
- [x] Package 1 — CHILD-01, CHILD-02, foundation for CHILD-10: child mark + date of birth, guardian contacts, per-child links and permissions, archive with history, client form/card/list. Details, checklist and rollback in docs/children/CHILD-01-02/. Waits on owner's manual review.
- [x] Package 2 (simplified plan, commit 132cbd02) — family lines in the meeting picker, one or several people on ONE meeting on the child's card, kept through series, edits and the nightly continuation, shown on Calendar, Today and the meeting card. Details, checklist and rollback in docs/children/CHILD-03/. Waits on owner's manual review.
- [x] Package 3 — child / parent / joint views and payment metrics, including paid-ahead correction b45e10e5; owner review remains.
- [x] Package 4 — per-guardian rhythm and shared due selector, Dashboard category correction 9838d378; owner review remains.
- [ ] Only on separate request: messages to authorised guardians (10–16 credits est.), payer's name on the invoice (5–8). Until then nothing is sent to guardian contacts.
- [ ] Deferred from the full specification (no work planned): items below.
- [ ] CHILD-05 payer + immutable invoice billing snapshot; child keeps client_id and one balance; existing partial/prepay/refund/invoice rules unchanged.
- [ ] CHILD-06 recipient resolver for explicitly authorised guardians (manual and automatic reminders, confirmations, cancellations), dedup, no leakage. Until then nothing is sent to guardian contacts.
- [ ] CHILD-07 optional parent-meeting cadence (weeks/months, start date; only meetings actually held count; joint only by opt-in).
- [ ] CHILD-08 Needs Attention row (Dashboard + Calendar), one per child, next scheduled meeting, hidden for archived.
- [ ] CHILD-09 consent documents linked to child and authorised signatory with snapshot; no automatic legal authority.
- [ ] CHILD-10 remainder: managing reusable contacts across the practice (package 1 already lets a sibling reuse a contact by explicit choice).
- [ ] CHILD-11 analytics: one child = one client, breakdown by subtype.
- [ ] CHILD-12 manual adult transition keeping history, re-confirming or removing guardian access.
- [ ] Public booking identity split (no merging by shared email); account export/deletion lists to include the two new tables.
- [ ] Every production database change, merge and publish: separate owner approval.

## CAL-UX-04 calendar blockers — 16 December 2026 (preview only, no live migrations)
- [x] Three separately reviewable packages in docs/calendar/CAL-UX-04/ (colour, cancellation notice, cancellation-fee status) with SQL, rollback, impact, acceptance tests; PAY-01 receipt dependency reviewed in its README. Nothing applied.
- [x] Card: supervision participation in Attendance; notice hours read through one tested resolver. Pair meetings and group supervision checked with synthetic records (10 browser checks).
- [ ] Waits on owner: approve package 1, 2, 3 separately; PAY-01 Stage 2 separately.

## DASH-QA-01 Dashboard/Calendar mismatches — 16 December 2026 (preview only)
- [x] Cause of 2 vs 6: four debts on meetings closed before their start time (confirmed by a count-only query). One shared scope: due count everywhere, "closed early" as a separate labelled group; meetings and clients labelled separately; loading "…", failure "!"/error, never 0.
- [x] Dashboard unpaid list: 3 rows + "Показано 3 з N" without the finance module, all rows + "Переглянути всі" with it.
- [x] Today's schedule: saved status label per row (incl. cancelled and no-show), "Зараз" stays a time hint, distinct appointments never merged, refresh after a Calendar change without reload.
- [x] Dashboard type scale reduced; Calendar hour/day lines, half-hour guide, blocked-time shading, "Новий запис" weight. Checked in Chromium and Playwright WebKit (not Safari on a Mac).
- [ ] Open: Payments → Unpaid stays reachable without the finance module (existing permission, not changed); white-on-orange contrast of the primary button is a brand colour decision.

## FIN-UX-01 implementation on real screens — owner decisions D1–D10 approved 16 December 2026 (preview only)
- [x] Practice Overview rebuilt on real data; forecast (before and after taxes) and costs added above the earlier views, which stay under "Детальний перегляд"; paid expenses by actual payment date with the date field in the expense form; empty month = not entered.
- [x] Client create/edit: blocks, searchable source list on the existing dictionary with suggestions created on first use, change note with Undo, Special conditions collapsed, source shown on the client page.
- [ ] D6 public page figures: exact plan in docs/finance/FIN-UX-01-public-page-tracking-plan.md — waits on owner's go for step 1 (new table + two functions) and step 2 (booking origin).
- [ ] Open: D4 group unit to confirm; scheduled group meetings use the stored meeting price in "expected"; refunds/multi-currency unchanged (one practice currency, negative payments reduce "received"); gross revenue goal card not built (no existing goal source confirmed); no Telegram input exists in the client forms (stored value is preserved); a real save against the database not exercised.

## FIN-UX-02 forecast and costs refinement — 16 December 2026 (preview only)
- [x] /finances/overview: three compact KPIs (actual so far, forecast before taxes, forecast after taxes), stacked income composition with actual/forecast marks, short reconciliation, drill-downs kept. /finances/cost-efficiency: total/paid/unpaid, payment progress, category donut with shares of the total, cost per completed meeting, paid-cost trend when earlier months have data. Practice Overview untouched.
- [ ] Audit findings waiting on owner (no record changed): scheduled meetings already partly paid are counted at full price; scheduled group meetings are counted once at the stored meeting price; three clients hold 37 scheduled meetings in the second half of the month; a quarterly percentage tax is not part of a non-accrual month's estimate.
- [ ] Gross revenue goal: blocked — the only stored goal is the break-even goal, which must not be reused.

## GCAL-02 video meeting links — requested 16 December 2026 (owner scope correction: required)
- [ ] Online / in-person format, manual HTTPS link (Zoom/Teams/other), automatic Google Meet through the connected calendar, pending/error/retry, default provider + per-meeting override, join/copy/edit in the appointment card, link kept on reschedule, one link per group occurrence, separate links per recurring occurrence, confirmed bookings only, link in Google event and existing client emails. No native Zoom sign-in, no video hosting.
- [ ] Waits on owner approval if new database columns, Google permissions or credentials are needed (see latest report).

## ANA-PROD-01 Admin Analytics: real external production traffic — requested 16 December 2026
- [ ] Plan only this turn (no code, migration, deploy, tracking setting or data writes). Plan: docs/analytics/ANA-PROD-01-plan.md.
- [ ] Implementation waits on owner approval of the plan.

## Appointment card and meeting closure redesign — 16 December 2026 (preview only)
- [x] One card (SessionDetailSheet) split into Meeting (client/service/time/status; edit or reschedule, reopen, cancel) and Payment (price, paid, outstanding; register payment, edit payment). Old "Paid & complete / Waiting & complete" pair and the edit-choice dialog removed.
- [x] Primary action "Complete meeting" never records a new payment; existing prepayment rules still apply (prepaid meetings, linked advance payment, prepayment balance). Card stays open after completion; "Register payment" opens the existing payment dialog with the meeting preselected. Reopen now asks first.
- [x] Checks: 10 rule tests; browser with synthetic meetings and every write intercepted (scheduled, completed unpaid/paid/partial, prepaid, cancelled with/without charge, recurring edit, group, phone 390px, six languages); full suite 645 pass / same 4 earlier failures.
- [ ] Owner review of layout versus the original mockups (not available in the project) and of the open points: no one-click "paid & complete"; group participants' payments are still registered from Payments; cancelled-with-charge uses "Edit payment".
- [ ] Not verified: a real completion/payment saved to the database, Dashboard/Payments totals after a real completion, the card opened from a client's page.
- [ ] GCAL-02 (Google Meet / Zoom / video links) — backlog only, not started; needs a new owner approval.

## BUG-FIN-01 automatic payment invoices — 3 December 2026
- [x] Phase 1–2: impact review; atomic never-reused invoice numbering; failure log with owner retry; invoice create/delete audit trail.
- [x] Existing baseline: payment-triggered invoice routine; Factures offers issue/payment date filtering. AC-10 remains incomplete because Payment Audit still has a legacy meeting fallback.
- [x] Revised read-only dry run under final BUG-FIN-01.3 rules: 466 payments €36,860; existing coverage €33,815; additional coverage €3,045. 354 safe relinks €27,755; 37 full new invoices €2,965; €80 partial completion. Report: docs/finance/BUG-FIN-01.3-dry-run-2026-12-03.md. 36 existing non-writing regressions passed; no application/database changes in this first-results step.
- [ ] Final-rule implementation and full acceptance regression: payment-ID-only lookup, authoritative payment-date reconciliation, paginated audit reads, historical split/multiple/partial coverage and safe recovery execution. Deferred to the implementation step after returning the revised results as requested; the existing executor must not be run as-is.
- [x] Daria-only historical recovery executed 2026-12-04: 354 relinks (€27,755) + 37 new invoices (€2,965); existing numbers/dates untouched, no emails.
- [ ] Daria: 81445eb4 €80 completion invoice 2026/09/16/0002 issued 2026-12-04. 5872bcf3 linked to 2026/06/0001, duplicate 0002 deleted (audited). Open: split-coverage model for 5 already documented payments.
- [ ] Post-recovery reconciliation/browser verification — waits on approved recovery; October now €0 uncovered (verified by query); browser check pending.

## Phone/tablet layout review — 29 November 2026
- [x] Scan authenticated main/admin and public informational pages at 394×852 and 768×1024 without writes; identify screen overflow.
- [x] Inspect first available client/group detail, five group tabs, saved form preview, six creation dialogs, mobile/tablet menu and signed-out landing; findings/exclusions in docs/mobile-tablet-review-2026-11-29.md. No UI changes or publication. Seven presentation gaps identified; full device/language coverage not claimed.

## Mobile home-screen support — 29 November 2026
- [x] Reuse existing icons/manifest and add six-language mobile/tablet installation offer, with browser-controlled installation and Apple instructions; no offline caching or native wrapper.
- [x] Verified six-language phone prompts, dismissal/reload, Android tablet button via simulated browser event, installed/desktop/client-page suppression and icon delivery; three tests pass, build OK. Privacy choice precedes the offer. Actual device installation awaits publication; changes remain preview-only.

## Groups corrections — 27 November 2026
- [x] Task 1: synchronize Calendar/group meetings and classify by end time in practice timezone; core creation/reschedule/completion checked.
- [x] Task 2: widen Applications and show complete historical responses; requested desktop widths/mobile/search/approval/bulk transfer checked.
- [x] Task 3: reuse rich-text editor for saved form descriptions with sanitization; saved/public rendering checked.
- [x] Task 4: isolated owner preview of saved forms without publishing; saved-only/fields/privacy/UA-EN-PL checked.
- [x] Task 5: executed 46 automated tests and browser regressions; partial acceptance results and remaining unverified scenarios documented in docs/groups/verification-2026-11-27.md.

## Керування терапевтичними групами — 21 листопада 2026
- [ ] Розширити наявні групи: тип, інструкції, ціна, ліміт, публікація, збереження історії при архівації/видаленні.
- [ ] Додати захищену реєстрацію, підтвердження, список очікування та атомарне перенесення/копіювання груп.
- [ ] Повторно використати календар і платежі; зберігати відвідуваність та активну роботу окремо для кожної зустрічі.
- [ ] Додати листи учасникам, матеріали за захищеними посиланнями та історію надсилань.
- [ ] Перевірити збереження після перезавантаження, правила оплати, приватність і ключові дії на телефоні.

## Remaining account email design — 21 November 2026
- [x] Apply the corrected light visual system to password reset, invitations, sign-in links, email changes and verification codes; preserve each message's purpose and secure links/codes, with all six languages including German.
- [x] Render/check 60 desktop/phone versions, preserve action destinations, leading-zero codes and old/new addresses in five regression tests; sample action opens the supplied destination in a new tab. Deploy the existing account-email handler.
- [ ] Verify delivered Gmail/Outlook/Apple Mail messages — native Send test and mailbox evidence required; no agent test-send action available.

## Welcome confirmation email — 21 November 2026
- [x] Replace font-dependent symbols with nine HTTPS PNG icons, compact hero/CTA/spacing and hide the instructions button until configured; deployed and checked 12 browser layouts.
- [x] Reproduce and fix multibyte corruption in the preview renderer; six-language Unicode regression test passes. SDK production rendering remains unchanged and delivered MIME still needs verification.
- [x] Replace only the signup confirmation design with a white/lavender/peach reference-based email, real localized product screenshot, six features, three benefits and footer; preserve SDK verification/delivery and other templates.
- [x] Render and visually inspect all six languages on desktop/mobile (12 cases), validate activation link/new-window behavior, run 13 tests and deploy the existing auth handler; unsigned live requests remain rejected (401).
- [ ] Send real test confirmation and verify account activation — recipient provided; native Send test must be used in More → Emails (no available agent send action); delivered MIME/Gmail/Outlook/Apple Mail require the original message or client access.
- [ ] Activate the setup instructions link — awaiting the owner's video URL; do not invent a destination.

## Facebook landing preview diagnosis — 21 November 2026
- [x] Compared 32 raw production responses: legacy ?lang=uk serves English without an HTTP redirect, while all six path pages return correct UTF-8 metadata; no user-agent differences or broken Cyrillic observed.
- [x] Replaced six generic brand cards with versioned 1200×630 captures of the real localized hero; all six images and initial preview metadata verified. Publication requested; production verification follows.
- [x] Confirm production publication: follow-up production checks now return the new versioned hero images for all six languages; every public image returns HTTP 200 at 1200×630. Both Ukrainian browser URLs reach the current /uk/ page.
- [x] Rechecked the uploaded P0 brief and Meta screenshot: screenshot references the old Ukrainian card; independently verified current production HTML and the rendered destination, without mistaking crawler probes for actual Facebook cache verification.
- [ ] Fix server-level legacy query redirects — blocked by static hosting query-routing support; Facebook refresh and actual card verification require an authorised Facebook session. Details: docs/facebook-preview-2026-11-21.md.

## Landing calendar client names — 21 November 2026
- [x] Localize remaining English/Ukrainian client names in screenshot assets; retain the existing German, Polish, French and Russian localized names and all real client data.
- [x] All six landing images loaded on desktop/mobile (12 checks), enlargement worked, and no horizontal overflow or runtime errors occurred; changes remain in preview.

## Public booking link localization — 21 November 2026
- [x] Preserve the active language in Copy/Preview links across Calendar, Dashboard, Profile and booking settings; keep all six public-page languages and existing booking behavior.
- [x] Seven link tests passed; selected a real available slot and opened the localized client form in all six languages without submitting requests; build OK, changes remain in preview.

## Genuine testimonial translations — 21 November 2026
- [x] Translate the existing approved user review into six languages without adding invented reviews or changing the stored original.
- [x] Verify all six languages display the real review and submitted name; two source-protection tests passed, build OK; changes remain in preview.

## Calendar screenshot names and titles — 21 November 2026
- [x] Localize names and meeting/group titles in German, Polish, French and Russian screenshot assets only; preserve Ukrainian/English and the real calendar.
- [x] Verify readable text, desktop/mobile display and enlargement in all four languages (eight browser checks); current build OK, changes remain in preview.

## Booking inbox localization correction — 21 November 2026
- [x] Verify published inbox page/panel in all six languages without changing requests.
- [x] Localize the panel, page, dialogs and notifications through shared app dictionaries; preserve all booking actions.
- [x] Verify signed-in preview with real requests and confirmation dialogs in all six languages; 18 tests passed, details in docs/booking-inbox-localization-2026-11-21.md.
- [ ] Publish corrected translations and recheck solo-bizz.com — awaiting owner publication permission.

## Published application localization QA — 21 November 2026
- [x] Check published deployment, signed-in booking inbox/panel, calendar, practice/About me editor, public review form and booking-link settings in all six languages; mobile booking/About me checked at 390×844. No production records changed; details in docs/published-localization-qa-2026-11-21.md.

## Multilingual landing SEO — 21 November 2026
- [x] Reuse the existing landing for /uk/, /en/, /pl/, /de/, /fr/, /ru/, keeping legal and application URLs unchanged.
- [x] Generate seven crawler-readable HTML files with reciprocal metadata and six new navy 1200×630 branded previews from shared components; production-emission test passed.
- [x] Preserve legacy query links through client navigation and retain campaign parameters/section anchors; OAuth callbacks are not rewritten.
- [ ] HTTP 301/308 legacy query redirects need request-level hosting support; current static hosting cannot route by query, so legacy social crawlers still see the English fallback before JavaScript.
- [x] Validate six-language raw HTML and browser layout, 390/768 widths, URL switching, image dimensions/access and sitemap; 24 tests passed. All nine acceptance statuses documented.
- [x] Confirm deployment and verify all six production language pages — all six localized landing pages opened successfully on solo-bizz.com during subsequent signed-in localization QA. Basic security checks passed; social-platform validators remain a separate follow-up.

## Unpaid Payments mismatch
- [x] Use the same participant-level debt rows for the Unpaid list, count, filters and expected total; signed-in view now shows 1 participant owing €100 rather than 60 group parents; 7 tests passed, no real payment recorded.

## Pre-marketing corrections — 20 November 2026
- [x] Replace patched calendar screenshot text with aligned high-resolution lettering across six languages; retain existing grid and meeting positions without changing the working calendar.
- [x] Replace fictional-franchise names in six existing calendar screenshots, set their unpaid counter to 3, translate controls/meeting labels and Ukrainian month abbreviation; interactive demo now starts with exactly 3 outstanding meetings (tested), without production-calendar changes.
- [x] Translate registration home link, warm up introductory copy in six languages, correct Solo feature wording and use a brand mission in the footer.
- [x] Remove only q45265656 and replace PSU with the requested professional title in the owner's draft/published profile through the authenticated owner API; public read-back verified.
- [x] Add owner-confirmed Instagram https://www.instagram.com/olga_solobizz/ and verify its footer link.
- [x] Add owner-confirmed Threads https://www.threads.com/@olga_solobizz alongside Instagram.
- [ ] Add genuine approved testimonials, photos and featured public profiles — awaiting owner content/consent; do not invent endorsements.
- [x] Replace fictitious landing specialist with the existing published Olga profile and actual permitted photo; center the lone approved review instead of fabricating additional endorsements.
- [x] Confirm EU database region from hosted project information and add narrow client-record storage statement linked to Privacy; no blanket GDPR compliance guarantee.
- [ ] Honest public usage statistic awaits a reliable active/non-test definition and owner approval; raw account/appointment totals are not a trustworthy marketing number.
- [x] Audit existing six language-specific query URLs, reciprocal hreflang and page metadata; preserve these indexed links and existing sitemap mechanism (lastmod is profile published_at, not build time).
- [ ] Same-domain personalized therapist/booking crawler previews remain a separate server-rendering stage; landing-only static rendering and /uk-style paths are now requested for 21 November.
- [x] Prepare six 1200×630 brand preview assets, connect them to rendered metadata, and add consent-respecting registration UTM retention with 5 tests; campaign URLs documented in docs/pre-marketing-2026-11-20.md. Actual registration was not submitted.
- [x] Verify six-language metadata/images/profile preview, signup return link, localized demo modes/dialog and desktop/mobile layout; 17 unit tests passed and current build OK. Vite lacks asset proxy, so browser validation resolved immutable assets through published asset handler. Frontend not published; owner profile correction already live.

## Consolidated QA — 17 November 2026
- [x] Localized 404 recovery, booking labels/errors and German cookie notice; existing synthetic calendar language interactions checked. Exact authenticated-calendar reuse remains blocked on separate draft; static booking screenshot is not localized.
- [x] Reconciled operator identity across five legal translations and preserved refund terms; missing jurisdiction details remain operator/legal input below.
- [x] Deduplicated rendered metadata, aligned marketing/legal canonical/hreflang and current social previews; external social-crawler/cache checks await publication authorization.
- [x] Shared crawler rules and 42 canonical sitemap URLs verified in preview; production verification awaits approved publication. HTTP 404 status is unavailable in this client-side SPA hosting architecture.
- [x] Executed available REG-01–15 checks and 32 tests; scope/evidence/partial results in docs/qa-fixes-2026-11-17.md. No deployment or customer/billing/security changes; cross-tenant authentication checks not exercised.

## Legal content consistency
- [x] Correct Terms in EN/UK/PL/FR/RU: unlimited clients for both plans, remove unfinished governing-law clauses and use the owner-confirmed name; all five preview pages verified, 10 plan-feature tests passed, no billing changes. Required analytics disclosures included; not published.
- [ ] Operator/legal owner must supply approved explicit governing-law and competent-court wording, full registered address and any required registration identifier. The name alone does not confirm these details; do not invent them or publish placeholders.
- [x] Privacy controller identity reconciled with owner-confirmed Terms name in five languages; no new registration or jurisdiction details invented.

## Real public product experience
Implementation delegated to the separate “Real interactive product experience” draft; main-app changes await draft completion and review.
- [ ] Reuse actual Calendar, Clients/Profile, Payments, Dashboard and Public Booking screens with isolated server-backed visitor workspaces.
- [ ] Remove hero screenshot, preserve headline/benefits and connect five module entry points to the full workspace.
- [ ] Preserve production behavior, block external notifications/payments, implement session expiry and visitor-only reset.
- [ ] Verify the complete client → meeting → payment → dashboard → booking → reset flow and cross-visitor/production isolation before marking complete.

## Landing hero refinement
- [x] Replace the main headline and subtitle in all five languages; restore the centered dark-blue presentation.
- [x] Preserve the current single calendar screenshot and add three concise benefits with orange icons and responsive separators.
- [x] Verify the Ukrainian hero and screenshot enlargement at 1280×1800, 1014×634 and 390×844; no horizontal overflow or runtime errors, 7 demo regression tests passed.

## Public interactive demo
- [x] Replace only the main landing image with the supplied calendar screenshot, preserving layout and enlargement.
- [x] Add visitor-local Calendar, Clients, Payments and Dashboard demo modules using shared production UI, linked synthetic records and reset/expiry.
- [x] Replace static feature previews with module entry points; preserve registration, billing and production data.
- [x] Verify client → meeting → payment → dashboard, pending-status recalculation, reload, reset, visitor isolation and desktop/mobile overflow; 17 tests passed. No client/meeting/payment writes or integrations. Demo uses shared presentation components rather than mounting full authenticated pages; standard trial activation remains part of the earlier unverified subscription work.

## Subscription rules and landing redesign
- [x] Agree the safe rollout of Solo/Pro entitlements and a 14-day full-feature trial before changing subscriptions.
- [x] Add versioned access, confirmation-triggered trial, restricted write triggers and new-account plan presentation; 31 regression tests passed.
- [x] Add localized landing, product previews, image enlargement, two pricing cards, comparison, FAQ, updates and analytics.
- [x] Verify desktop/mobile landing tabs, enlargement, comparison, FAQ and registration navigation without runtime errors or horizontal overflow.
- [ ] Complete authenticated new-account signup/confirmation, expiry/write-denial and paid-plan checks; these flows have not been exercised end-to-end.
- [ ] Finish screenshot refresh/localized samples and verification of social accounts; Instagram URL has not been supplied or verified.
- [ ] Review all privileged payment/booking paths and server-side plan enforcement before publishing the changed offer.

## Referral end-to-end test
- [x] Sign up through the owner's referral link and confirm the test email.
- [x] Verify automatic attribution and registered/€0 row in the owner's referral page; approve a temporary €10 payout to Processing and read back in both admin and owner history. Remove test account, referral, payout and test approval audit. No paid subscription or money transfer tested.

## Admin referral payouts
- [x] Add admin-only recipient bank details for each payout; 10 tests passed and authenticated saving/read-back verified on desktop and phone. Temporary payout removed; no transfers.
- [x] Add admin-only payout review, approval, rejection and external-transfer confirmation.
- [x] Verify approval → Paid, rejection, required transfer confirmation, terminal-state protection, anonymous denial and referral history read-back with temporary records; clean all test payouts. No money transferred.

## Invoice register
- [x] Add Finances → Registers → Invoices, preserving existing records and numbering.
- [x] Automatically create invoices for successfully saved payments with or without a meeting; remove meeting-level creation.
- [x] Verify 16 unit tests plus authenticated invoice integration tests; verify manual payment → register → PDF in the browser and clean temporary records. Physical printing and meeting-completion UI are not end-to-end verified.

## Excel client import
- [x] Add editable multi-row Excel paste with validation and localized feedback.
- [x] Save clients and opening balances atomically while preserving plan limits and export.
- [x] Run 10 regression tests; verify authenticated import, validation, opening balances and test debt payment; remove test records.

## Meeting duration correction
- [x] Synchronize new meeting times and preserve custom duration in all save paths.
- [x] Allow clearable service duration and price fields; group meetings use the shared duration control.
- [x] Run duration regression tests and verify authenticated form entry and service initialization; saving/reopening real meetings remains unverified.

## Calendar synchronization and interface language
- [x] Diagnose and correct shared calendar/dashboard data, dates and updates.
- [x] Preserve language choices and offer all languages before registration and in setup.
- [x] Run regression tests and verify available browser flows.

## Support Ukrainian Psychotherapists campaign (50% off Solo & Pro)
- [x] Campaign source of truth (`src/lib/supportUkraine.ts`) + eligibility hook
- [x] Analytics events
- [x] Banner, price display, promo input components
- [x] Landing page banner + discounted pricing
- [x] Plans page pricing, promo panel, checkout hint, tracking
- [x] Server-side eligibility + coupon applied once in `create-checkout` (no stacking)
- [x] Billing settings campaign block (status, plan, discounted renewal, notice)
- [x] Conversion tracking on purchase success
- [x] Stripe coupon + promotion code (live), `promotions` row registered

## Other
- [x] BETA label next to SoloBizz in the sidebar

- [x] Session payment: allocate payment to the closed session first, then older debts
- [x] Group session closing flow/UI matches single-session one-click bar

## Hero slider (landing)
- [x] Arrows overlaid on left/right edges of the screenshot (no arrow row below)
- [x] Remove small preview thumbnails from the overview slide
- [x] Tabs, arrows, dots and counter drive one shared slide state
- [x] Fluid hero layout (no fixed px), aspect-ratio screenshot, no horizontal scroll

## Paddle billing migration (replaces Stripe)
- [x] Store Paddle credentials (sandbox API key, client token, webhook secret)
- [x] Recreate plans/prices in Paddle and map to `plan_prices.paddle_price_id`
- [x] Replace `create-checkout` / `check-subscription` / `customer-portal`; `stripe-webhook` → `paddle-webhook`
- [x] Support Ukraine 50% discount ported (`SUPPORTUA50`); no trial (already removed)
- [x] `/checkout` overlay page, billing settings + e2e test on Paddle
- [ ] Switch `PADDLE_ENVIRONMENT` to `production` and rerun `paddle-setup` after Paddle verification

## Billing periods (Month / Quarter −10% / Year −20%)
- [x] New quarterly/yearly prices in database and Paddle; old prices kept for existing subscribers only.
- [x] Home page switch with total, crossed-out price, savings and monthly equivalent; plans page defaults to Month and keeps the period chosen before sign-up.
- [x] Subscription screen shows renewal amount.
- [ ] In-app plan/period change applied at next renewal (approved policy) — needs a scheduled renewal-time switch; not built yet.
- [x] Groups spec: type, instructions, capacity, price, absence rule, publication link, applications/waitlist/transfer, copy, archive, logical delete, supervision participation, participant emails (6 languages).
- [ ] Groups: file uploads for materials (currently https links only); "application received" email to anonymous applicants not sent (abuse risk) — on-screen confirmation instead.

## Dashboard reference styling — December 14, 2026
- [x] Apply the supplied reference’s two-column proportions, light cards, typography and orange accents without changing calculations.
- [x] Check signed-in laptop, compact desktop, phone and tablet views; retain all six language dictionaries.

## GCAL-01 Google Calendar integration
- [x] Foundation, privacy-safe event builder, booking exclusion of external busy time (migration 0044).
- [x] 2026-12-16: client linked with offline access; approved migration 0045 (privilege hardening, change queue + triggers, open-warning de-duplication); 15-minute schedule `google-calendar-reconcile-15min`.
- [x] Server: `google-calendar` (owner actions), `google-calendar-cron`, `google-calendar-webhook`, engine in `_shared/googleCalendarSync.ts`. UI: Settings > Integrations card (six languages), busy blocks in the Calendar hour grid.
- [x] Isolated acceptance: 12 simulated-Google engine tests, 15 unit tests, live trigger/queue, booking exclusion and six-way concurrent booking on a temporary account, browser check of card, consent window, calendar and phone width. Details: docs/google-calendar/acceptance-2026-12-16.md.
- [ ] Real Google round trip (consent, export, import, push, restore) — needs the owner to connect her Google account in preview; not possible from the agent.
- [ ] Open items needing owner decision: Google OAuth verification for the sensitive calendar scope; atomic busy-time replace under the booking lock (new database function, needs approval); email notification of conflicts.
- [x] 2026-12-16 UAT fix: busy time loads on every Calendar visit and right after Save (import first), month view, beside meetings; see acceptance report.
- [x] 2026-12-16 audit: public booking link respects Google busy time (live read-only 132=132 slots, submission recheck refuses busy time; mocked suites pass). Fixed the "time just booked" wording. Details in docs/google-calendar/acceptance-2026-12-16.md.
- [ ] Waits on owner approval (deployment/database): daily full re-read of the import window; live Google check at submission; busy-time replacement under the booking lock; decision on buffer around Google events.
- [ ] Owner approval before publishing. GCAL-02 (Google Meet) not started.

## MP-11/12/13/16/17 Group application alerts (pre-marketplace)
- [x] 2026-12-16: organizer email code + template (6 languages), notify step on the public form, Dashboard "Group applications" row; tests with stand-in email (9 Deno, 9 Vitest) and a stubbed browser check.
- [ ] Waits on owner approval: deploy `send-group-application-notification` to the shared backend (not deployed; preview and live send no organizer email until then), then one real application on a test group.
- [x] 2026-12-16 owner decision: MP-12 standalone Notification Center (bell, unread state, notification table) deferred to the future feature backlog, not MVP. Do not implement without a new approval.
- [x] 2026-12-16: Calendar header counter "Group applications · N" with a list (same query/helper/wording as Dashboard; hidden at zero). The old Calendar side panel is not displayed since 2026-10-09 and was not restored. Fixed the shared pending-applications read (ambiguous groups relation failed with real data, so the Dashboard row never appeared). Browser checks with stubbed data + read-only real read; 11 Vitest.
- [ ] Not verified: a real confirm/reject refreshing the Calendar counter in place (no real records were changed); real email delivery (function still not deployed).
- [ ] Optional, needs approval (migration): database trigger on group_registrations so the email does not depend on the applicant's browser.
- [ ] Not ours, found failing before this work: 4 tests in authEmailI18n and pricingCopyAlignment.

## PAY-01 Register payment (plan only, not approved)
- [ ] Plan saved in docs/payments/PAY-01-plan.md (screenshot in Files: pay-01-register-payment-current.png). Waits on owner decisions A–E and, for atomic/duplicate-proof saving, approval of a live database change. Do not implement allocation changes before approval.

## CAL-UX-02 Tabbed meeting card (preview only)
- [x] 2026-12-16: SessionDetailSheet (Calendar and client page) rebuilt into tabs: Meeting & payment (default), Appointment, Attendance (group meetings only); persistent compact header; six languages.
- [x] Cancellation rule in one helper: client at or before the notice = no charge; late or no-show = ask; therapist = no charge; reason code saved in the existing field. 18 unit tests, 63 browser checks with synthetic data and intercepted saves.
- [ ] Blocked, needs approval of database fields: editable cancellation-notice hours (24 h default used), calendar colour per meeting, client-facing message, online link controls and link in emails (GCAL-02).
- [ ] Owner decisions: confirm 24 h default; whether a charged cancellation should offer Register payment (now Edit payment); visual refinement.
- [ ] Not verified: real saves against the database (all writes intercepted), pair meetings, group supervision with real data.

## CAL-UX-02B Meeting card refinement (preview only)
- [x] Default tab wording, one-line payment lead, collapsed debt details and notes, inline completion result, prepayment states, cancellation fee, concise group line (screenshots in Files: cal-ux-02b-*.png).
- [ ] Blocked, needs owner approval of a database function change: partial payment of a cancellation fee and linking a cancellation fee through the normal payment window (recalc_appointment_payment_status resets cancelled meetings to not_applicable).
- [ ] Owner decision: "Сесія" wording in the other five languages and in the rest of the Ukrainian app ("Скасувати зустріч", "Нотатки сеансу" still come from the shared dictionary).
- [ ] Owner decision: keep or remove the group "Participant billing" step, which still offers one paid/awaiting choice for all participants.
- [ ] Known weakness left as is (no new write path allowed): the existing payment correction used for a cancellation fee is not atomic.

## CAL-UX-03 Completion labels, closing behaviour, session payment (preview only)
- [x] Outcome-specific Complete labels; card closes after successful completion/payment; shared Add payment window with fixed client and meeting, receipt applied to the opened meeting first (screenshots in Files: cal-ux-03-*.png).
- [ ] Blocked on owner approval of docs/calendar/CAL-UX-03-proposed-migrations.sql: part 1 per-meeting calendar colour (no colour is stored anywhere today), part 2 cancellation fee through the standard window, part 3 all-or-nothing duplicate-proof receipt saving (not production-ready without it).

## FIN-UX-01 — finance overview, client source, public page (mockups delivered 2026-12-16)
- Done: audit, specification `docs/finance/FIN-UX-01-spec.md`, preview-only mockups at `/mockups/fin-ux-01/*` with fictional data, tests.
- Waiting on owner: decisions D1–D10 in the specification and approval of the mockups; nothing is wired to the live finance pages, client forms or tracking yet.
- After approval: remove the mockup route once the real screens replace it.


## FIN-UX-03 scope correction (16 Dec 2026, owner)
- [x] Public page analytics: steps 1 and 2 applied (0046, 0047), tracking switched on in code, permissions tested. Counting starts only after the app is published.
- [x] Finance: no formula changes; explanations of current formulas, UI removals, month cards from the existing annual calculation, visual coverage card.
- [ ] Later, separate fix, waits on owner approval (docs/finance/FIN-UX-03-notes.md): quarterly tax shown in payment month; future prepaid/partly paid meetings at full price; future expenses = repeating only; group price meaning; tax "on profit" ignored.

## ENG-01 Celebrate your growth (preview only, 16 Dec 2026)
- [x] Break-even card redrawn (semicircle, real percentage above 100, milestones, praise, surplus before tax); dashboard greeting line and "My achievements"; short messages, achievement notice, major celebration; switch-off; six languages; spec in docs/growth/ENG-01.md; preview states at /mockups/eng-01.
- [ ] Waits on owner approval: docs/growth/ENG-01-proposed-migration.sql (duplicate-proof recording across devices; today the existing profile settings field is used).
- [ ] Blocked: "own income goal reached" — the app stores no income goal of the owner's own (D10); needs a decision where it is set.
- [ ] Visitor achievements start only after publishing (public page counting).
- [ ] Owner to confirm: "personal record" = highest received money among finished months, at least three earlier months with income.
- [ ] Not verified: real saves (intercepted in tests), short message from a real payment/completion/new client in the running app, Safari/iPhone, dark theme.

## Public page analytics test findings (16 Dec 2026)
- [x] Owner card "Visitors" counted one person two or three times (5 for 3 browsers): fixed in the app in CRIT-FIX-01; exact figure needs the database step below.
- [ ] Origin label can be lost if the tab closes the instant the booking confirmation appears.

## CRIT-FIX-01 (preview only, 16 Dec 2026) — report in docs/CRIT-FIX-01.md
- [x] Booking page: chosen-time line names the practice zone instead of "UTC"; no hour conversion.
- [x] Visitor count no longer adds page groups; shows a lower bound marked "≥" until the totals function exists.
- [ ] Waits on owner approval: docs/analytics/CRIT-FIX-01-visitor-totals.sql (one read-only function; not applied).
- [ ] Waits on owner answer: group meeting price is per participant or for the whole meeting? No code or record changed until answered.
- [ ] Manual: real booking from a phone in another time zone on the published site; Safari/iPhone.

## BOOK-DUR-01 (preview only, 17 Dec 2026) — report in docs/booking/BOOK-DUR-01.md
- [x] App: public booking without a service follows Calendar Settings default duration; saved availability value is brought in line on save and on the owner's next sign-in; break kept separately.
- [ ] Waits on owner approval: docs/booking/BOOK-DUR-01-migration.sql (five booking functions read the calendar default; no table or row change; not applied). Until applied, a practice whose owner has not opened the app since the update still shows the old duration.
- [ ] Manual after release: one real booking on the published link (label, start times, request, confirmed meeting).
- CAL-BREAK-01 — «Перерва між сесіями» in Calendar Settings: done in Preview (docs/booking/CAL-BREAK-01.md). Waiting: owner check, publish. Open: phone layout of «Робочий графік» rows overflows at 390 px (older issue, not in scope).
- LANG-01 — remembered interface language after logout (home, sign-in, first paint): done in Preview (docs/i18n/LANG-01.md). Waiting: owner check, publish. Accounts already switched to English by the old behaviour are not restored automatically — the owner picks Ukrainian once.
- MAIL-01 — manual booking confirmation email failure: code and isolated tests done in Preview (docs/email/MAIL-01.md). Waiting: owner approval to publish and to deploy send-booking-confirmation-email; cause is inferred (sign-in could not be verified), logs for the incident window were gone.
- MAIL-02 — truthful results for reminder, agreement, decline, cancellation, group decision and review emails: code and isolated tests done in Preview (docs/email/MAIL-02.md). Waiting: owner approval to deploy six email functions, publish. Open ideas: resend button and stored status for declined/cancelled/decision emails (needs approval; stored status needs a database change).
- AGR-06 (Preview): agreement starter catalogue UA/PL built and tested; waits on publishing and on deploying three agreement functions (owner approval).

- CAL-YEAR-01 (rolled out live 2026-12-22): 3 repeating series are held, each with a single moved meeting — waits on the owner: continue at the series time, or at the moved time. Details in docs/calendar/CAL-YEAR-01/README.md.

- FIN-INCOME-CLIENT-01 (Preview): Client column and whole-period filter/search/sort in Confirmed income done and tested on made-up data; waits on owner approval to publish.

- CHILD packages 3+4 (draft only): Parents tab, child / parents / joint views, private parent-work notes, per-guardian parent-meeting reminder (any N) + Needs attention built and unit/access tested (docs/children/CHILD-07/README.md). Waiting: owner's manual review (14 steps), separate approval of the data change, refresh against the merged Groups work, accept/publish. Deferred on request only: guardian messages, payer on invoice, time-based reminder.

- CHILD refresh 29 December: latest app changes reconciled in this draft only; no acceptance, deployment or live data changes. Local Groups history RPC remains unavailable; generated type annotation could not be merged without regeneration. Calendar attention panel, prepaid-label/pagination/forecast findings remain outside scope.
