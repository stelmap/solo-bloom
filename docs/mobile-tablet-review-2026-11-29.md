# Phone and tablet layout review — 29 November 2026

## Scope and method
- Read-only browser review in preview, signed in as the current editor; no deliberate client, meeting, payment, publication or preference saves. Existing automatic page-view/background hooks still execute.
- Chromium touch viewports: phone 394×852 and tablet 768×1024. Screenshots, DOM width measurements and selected controls inspected; this is not physical-device Safari/Android validation.
- 88 initial route/view checks, followed by detail tabs, dialogs, menu and signed-out landing checks. Two initial entries were corrected: `/admin/emails` is not a route (actual `/admin/email-preview` checked later); signed-in `/uk/` redirects to Calendar (landing checked separately signed out).
- Existing saved account language overrides pre-login Ukrainian selection. Most authenticated follow-up views rendered English; initial phone views included Ukrainian. This is not a six-language acceptance test.
- Private screenshots remain temporary browser evidence, not committed or exported customer data.

## Inspected screens
- Calendar, Dashboard, Clients, client sources, first available client detail.
- Groups list and first available group's five tabs: Overview, Applications, Participants, Form Configuration, Analytics; saved owner preview of its registration form.
- Services, Payments, practice overview, financial overview, cost efficiency, expenses, financial goals, payment audit and invoice register.
- Booking inbox, Supervision, Referral program, Settings, practice editor, calendar settings, finance settings, agreement templates, Plans, Diagnostics.
- Available admin users, reviews, subscriptions, domains, analytics, tests, support, payouts, license requests, payment events, booking requests and email preview.
- Signed-out Ukrainian landing (top and middle), sign-in, Updates, About, Careers, practice guide and four Ukrainian legal pages.
- Opened creation dialogs: meeting, client, group, service, income and expense. No form submitted. Meeting footer reached by scrolling on both viewports.
- Mobile/tablet navigation opened and closed using the drawer's visible collapse button. Group Form tab reached by horizontal tab scrolling.

## Confirmed layout gaps
| Screen | Evidence | Impact |
|---|---|---|
| Calendar settings, phone | Document width 458px for 394px viewport; workday time controls exceed their row. Scrolling a time control into view also shifts the page horizontally. | Working schedule is not fully adapted. |
| Agreement templates, Ukrainian phone | Document width 429px at 394px; action row extends outside its card. English labels fit on the same screen. | Longer translated controls need wrapping. |
| Admin analytics, phone | Initial Ukrainian document width 537px; heading controls and a card exceed screen bounds. | Some analytics controls/content are off-screen. |
| Admin support, phone | Document width 433px; tab strip runs beyond the screen. | Page-level horizontal overflow. |
| Finance settings, tablet | Document width 776px at 768px; sticky save bar exceeds the page by 8px. | Minor page-level horizontal overflow. |
| Client detail, phone | Header actions leave a narrow contact column; an ordinary email wraps into multiple tiny fragments. | Fits technically, but contact information is difficult to read. |
| New meeting, phone | Type selector labels truncate to “Individu…” and “Group s…”. | Meeting types are less clear; other fields and bottom action remain reachable. |

## Findings that are not automatically bugs
- Wide data tables often use local horizontal scrolling. Elements outside the viewport inside those scroll areas are not counted as page overflow; table interaction/card alternatives were not exhaustively reviewed.
- Group tabs intentionally scroll horizontally. Form tab was reachable, but no complete all-tab accessibility audit was performed.
- Hidden off-canvas sidebar elements triggered measurement warnings; the visible drawer itself fits both tested sizes.
- Local browser landing screenshot and group-preview image did not render reliably. Asset delivery through the editor/published asset handler must be checked before declaring an actual missing-image bug; no assets were changed.

## Readiness and exclusions
Most inspected primary pages and the six creation dialogs fit the tested widths, with reachable meeting actions. The app is **not fully phone/tablet-ready** because of the confirmed gaps above.

Not verified: every client/group/data variation, every dialog/menu/popover, expanded recurrence/attendance/payment stages, all six languages, 320/360px phones, tablet landscape/1024px breakpoint, physical iOS/Android keyboards and safe areas, delivered emails, actual installation, checkout purchase flow, authenticated agreement editor, client-facing token flows with live submissions, or every page section below the first screenshot. Owner group preview was checked, not anonymous group registration submission.

No application functionality, CSS, database or business logic was changed. Publication was not performed. Follow-up should fix only confirmed presentation issues, then repeat the affected views and broader language/device checks.