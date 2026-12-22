# CAL-YEAR-01 — repeating meetings stop at the year's end (2026-12-22)

## Cause (verified)
`src/lib/recurringSeries.ts` filled an open-ended series only to **31 December of its starting year**
(`maxDate = endDate || new Date(Date.UTC(sy, 11, 31))`). Nothing ever added later meetings.
Live counts on 2026-12-22 (counts only): 111 series, 103 open-ended, all started in 2026;
repeating meetings in December 2026: 319, in January 2027: 0.

Not affected (checked): calendar navigation and date pickers (no year limit), weekly working hours and
public booking availability (weekday rules without dates; public limit is the owner's "booking horizon"
in days), recurring unavailable time (fixed list of dates, default 3 months, already reaches March 2027).

## What changed in the app (not published)
- Open-ended series are filled to a rolling limit: at least 12 months ahead, from October the whole next year.
- "Delete this and following" writes an end date on the series (day before the first removed meeting).
- Moving or changing "this and following" / "all" also updates the series rule (time, weekday, price, duration, service, client).
- New open-ended series record how far they were filled (`generated_until`, best effort until the column exists).

## Prepared for the database (NOT applied)
- `migration.sql` — `recurring_rules.generated_until`, `recurring_series_horizon()`, `extend_recurring_series(dry_run, owner, today)`.
- `release.sql` — dry run, backfill, daily job (02:41 UTC, 1 run a day). `rollback.sql` undoes it.
- `test-schema.sql` + `test.sql` — isolated test on made-up data (local PostgreSQL only).

A series is continued only when: no end date; a non-cancelled meeting exists in its last cycle before the
watermark; those meetings match the rule (time, weekday, client); client active; group active; owner may write;
not demo. Only dates after the watermark are created, never a date that already has a meeting of the series.
New meetings are `scheduled` / `unpaid`; no income, debt, invoice or email is created. Group meetings get the
group link and attendance rows for current members, as in the app. Google export uses the existing queue
(one deterministic event per meeting).

## Live dry-run equivalent (read-only, 2026-12-22)
| Result | Series | Owners |
|---|---|---|
| Would continue through 31 Dec 2027 (≈3,094 meetings, 6 group series) | 47 | 10 |
| Stopped (no meeting from today on) | 47 | 6 |
| Last December meetings removed/cancelled, earlier future meetings exist — needs decision | 7 | 2 |
| Client archived | 1 | 1 |
| Meetings differ from the rule — needs decision | 1 | 1 |
Owner write access is checked when the job runs (not readable from here).
