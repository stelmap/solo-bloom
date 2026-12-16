# GCAL-01 acceptance — 16 December 2026

Nothing was published. No real practice or customer rows were read for testing or changed. Live checks used one temporary test account whose rows were created and removed by exact id.

## What was verified

| Area | Evidence | Result |
| --- | --- | --- |
| Client link and offline access | Connector listing: linked, offline access on | Pass |
| Connect window | Browser: button opens Google sign-in with scopes `userinfo.email`, `calendar.calendarlist.readonly`, `calendar.events`, offline access, gateway callback | Pass |
| Access hardening | Privilege query on 7 tables: anonymous none; signed-in read only on connection status, busy blocks, warnings | Pass |
| Change queue (live database) | Test meeting created, moved twice, note edited; demo meeting; unavailable time → one queue entry per item (meeting version 3, note edit ignored, demo ignored); 0 entries for all other practices | Pass |
| Queue idempotency | Simulated: 12 changes, two workers at once → 12 events, 12 writes; change during export stays queued | Pass |
| One event per meeting, no duplicates | Simulated: repeat export skipped; lost link → same event updated | Pass |
| Reschedule / cancel / delete | Simulated: same event id updated; removed on cancel and on delete | Pass |
| Group meetings, unavailable time, days off | Simulated: generic titles only; old history not back-filled | Pass |
| Privacy | Simulated: event holds only id, generic title, start, end, busy, private, source marker; client id, note text, price absent. Import request asks Google only for times and status, never titles | Pass |
| Time zones and DST | Unit + simulated: Warsaw winter/summer meetings keep local hour | Pass |
| External busy time import | Simulated: timed and all-day stored as time ranges only; free, cancelled, declined and own events ignored; moves and deletions followed | Pass |
| Public booking exclusion (live database) | Slots 10:10 and 11:20 and the all-day date disappeared; forced booking refused with "Slot no longer available"; paused connection restored the slots | Pass |
| Concurrent bookings (live database) | Six simultaneous requests for one slot → 1 accepted, 5 refused | Pass |
| Managed event moved or deleted in Google | Simulated: one warning each, original time restored, meeting row unchanged | Pass |
| Overlap warning | Simulated: one warning, meeting stays scheduled, warning clears when overlap ends | Pass |
| Retries | Simulated Google outage: change kept, attempt 1, retry delayed, later succeeds | Pass |
| Token lifecycle | Simulated expired grant: connection flagged for reconnect, change kept. Browser: card shows "Reconnect" | Pass |
| Disconnect | Browser on test account: connection, busy blocks, queue removed; 2 meetings and 1 unavailable block untouched | Pass |
| Calendar display | Browser: neutral "Busy" block drawn in the week grid | Pass |
| Phone width | Browser 390px: no horizontal overflow | Pass |
| Periodic reconciliation | Scheduler run at 12:30 UTC authenticated and completed (0 practices connected) | Pass |
| Push receiver | Forged notification → 401 | Pass |
| KPI isolation | Busy time lives only in its own table, which no dashboard, finance or client query reads | By design |

Automated: `supabase/functions/google-calendar/sync_test.ts` (12), `src/test/googleCalendarImport.test.ts` (10), `src/test/googleCalendarEvent.test.ts` (5).

## Not verified

- A real Google account round trip: consent completion, real event creation, real import, push delivery, restoring a real moved event. The engine was exercised against a simulated Google Calendar only.
- The settings card in the five non-English languages in a browser (texts exist and are type-checked for all six).
- The connected state of the card with a real calendar list; dragging in the Calendar next to busy blocks; month view (busy blocks are drawn in the hour grid only).
- Regression of Groups, Payments and Notifications beyond the unchanged build and the fact that triggers only add a queue entry for connected practices.

## UAT fix — busy time missing on normal Calendar navigation (16 December 2026, 13:05 UTC)

Root cause: after Save the server exported all upcoming meetings first and imported busy time afterwards, in the background, after Save had already answered. The Calendar read the still-empty result, kept it for a minute and only checked again every five minutes while open; the read also depended on a separately cached "is syncing on" answer kept for five minutes. Busy time therefore appeared only on a later visit, such as the one from the Settings warning.

Fix: Save imports busy time first and waits for it (up to 25 s) before answering; the app reloads Google data straight away and again 5, 15, 30, 60 and 120 s later even after leaving Settings; the Calendar reads the connection switch and the busy time for the visible window in one request on every visit, on window focus and once a minute. Busy time now also shows in month view, and sits beside a meeting at the same hour instead of on top of it.

Evidence (owner account, read-only, all writes and sync calls blocked; first Save simulated with stubbed responses):

| Check | Result |
| --- | --- |
| Cold reload of /calendar, week | 13 busy blocks |
| Day view | 3 |
| Month view | 14 days marked |
| Clients → sidebar → Calendar | 13 |
| Settings → Integrations → warning → Open calendar | 13 |
| Next week | 19 |
| Reload | 13 |
| First Save with import finishing 8 s after Save returned | 0 blocks right after Save, block appeared by itself 15 s after Save |
| Phone width 390, day view | 3 |
| Busy time beside a meeting and two overlapping busy blocks | both visible (screenshot) |

Automated: `src/test/googleCalendarImport.test.ts` 11/11, `sync_test.ts` 12/12. Not verified: a real first Save against Google (the long-import case was simulated).

## Public booking link vs Google busy time — audit, 16 Dec 2026 (15:30 UTC)

Finding: no defect in slot filtering or in the server-side recheck. One wording defect fixed in the app (see below).

How it works (read from the live database routines and the import code):
- `public_get_available_slots` = base slots (working hours on the duration+buffer grid, minimum notice, horizon, non-working days, manual blocks, every non-cancelled meeting incl. group meetings, pending/needs-linking/confirmed requests) minus any slot whose own duration overlaps stored Google busy time of an enabled connection.
- `public_create_booking` repeats the Google check under the same per-practice lock as the base routine, then the base routine re-checks everything else before saving. Visitors cannot call the base routines directly (no execute right).
- Import stores times only; free, cancelled, declined, working-location, birthday and Solo .Bizz's own exported events are skipped; recurring events arrive as single occurrences; all-day busy covers whole practice days.

Live, read-only (owner's own practice, real imported data; nothing written):
- Offered slots vs an independent recomputation from working hours, 87 meetings (13 group), 516 busy ranges: 132 = 132, 0 differences. 77 slots hidden only by Google (44 by partial overlap); 0 offered slots overlap Google, meetings or requests.
- Submission on a Google-busy time with consent withheld -> "Slot no longer available"; on a free time -> "Consent required" (so nothing can be saved either way); request count 30 before and after.
- Public page: 12 days / 43 times shown exactly as served; 19 Google-busy times absent; no "Busy"/"Google" text.
- Not covered by live data: manual blocks, non-working days and open requests (none upcoming on this practice).

Mocked (no Google, no email, no saved records):
- Vitest `googleBusyPublicSlots.test.ts` 9/9; `googleCalendarImport` 11/11; `googleCalendarEvent` 5/5; `publicSlots` 14/14. Deno `sync_test.ts` 12/12; group application handler 9/9.
- Browser with stubbed responses: time taken while the form is open -> refused, message shown, list refreshed, no email requested; free time -> confirmation, owner notification and visitor email each requested once.

Fixed: the "time just booked" notice showed "Something went wrong" under its title instead of "Please pick another available time" (`PublicBookingPage.tsx`).

Open, needs approval (function deployment or database change) — nothing applied:
1. The 180-day import window is re-read only when a calendar changes; add a daily full re-read (also picks up a changed practice timezone).
2. A Google event created minutes before a submission is unknown until the next push or 15-minute pass; a live Google check at submission would close this.
3. Busy-time replacement is not done under the booking lock (proposed earlier, still not applied).
4. Buffer minutes space the slot grid only; they are not kept free around Google events or meetings (existing rule).
5. If Google access needs reconnecting, the last imported busy time keeps blocking but new events are not seen.
Not verified: Google itself (5 of 6 selected calendars hold no busy ranges; push deliveries have no log entries), a real saved booking, real emails.
