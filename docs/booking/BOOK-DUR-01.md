# BOOK-DUR-01 — public booking without a service follows the calendar default duration

Preview only, 17 December 2026. Nothing published. No live row, function or setting was changed.

## Rule (owner decision)
- Duration of a meeting booked through the public link without choosing a service = Calendar Settings → default meeting duration (`profiles.default_duration`), when it is a whole number from 1 to 1440.
- The break between meetings (`booking_availability.buffer_minutes`) is separate: the saved value is kept, zero included; 10 minutes only on first setup.
- Next start = previous start + duration + break; a meeting must end inside the availability window.

## Cause
- Label, slot list and both booking functions read `COALESCE(booking_availability.session_duration_minutes, profiles.default_duration, 60)`, so the availability value always won.
- New accounts get availability rows at sign-up with the column default 60 + 10, and both app writers (`BookingAvailabilitySection.persist`, `syncBookingAvailabilityFromSchedule`) copied the old value forward. Saving Calendar Settings never passed the new duration on.

## App changes (in Preview)
- `src/lib/bookingDuration.ts` — the rule in one place.
- `src/lib/bookingAvailabilitySync.ts` — hours sync takes the calendar duration; new `syncBookingDuration` updates only the duration value of existing rows.
- `src/components/settings/CalendarSections.tsx` — Save passes the duration on; booking hours are rebuilt from the working schedule only when the schedule itself changed, so a duration-only save never resets custom hours.
- `src/components/practice/BookingAvailabilitySection.tsx` — first setup waits for the saved settings; every save writes the calendar duration and keeps the break.
- `src/hooks/useBookingDurationSync.ts` (mounted in `AppLayout`) — once per sign-in, reads first and corrects the saved duration only if it differs.

## Database change — PROPOSED, NOT APPLIED
- `docs/booking/BOOK-DUR-01-migration.sql`: one internal helper `booking_generic_duration(user)` and the five public booking functions reading through it. Every other line equals the live definitions (checksums of the local copies matched live before the change). No table, row, policy or trigger changes.
- `docs/booking/BOOK-DUR-01-rollback.sql`: restores the live definitions (verified locally: checksums equal live again).
- Why it is still needed: without it the fix depends on the owner opening the app once after the update. With it, every practice is correct at once and no stored value can override the calendar again.
- Live figures on 17 Dec 2026 (read-only): 4 practices have a saved value different from their calendar default (calendar 50 / saved 60 ×2, calendar 60 / saved 50, calendar 75 / saved 50). After the change their public link uses the calendar value.

## Tests
- Disposable local PostgreSQL 17 with the live function definitions, fictional practices: 3 reproduction checks before, 36 after (`/tmp/bookdur/db_test.py`; log and scripts in Files → booking-duration).
- Rule tests: `src/test/bookingDuration.test.ts`, 14.
- Real settings screens in an isolated browser with a stand-in backend: 8 checks.

## Not covered
- A real booking on the published link, the confirmation e-mail, Google Calendar busy time (stubbed as empty locally), phone browsers.
- Editing the working schedule itself still rebuilds booking hours from it (existing behaviour, unchanged).
