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

## Rollout — 2026-12-22 (approved by the owner, steps 1–4)
Owner decisions: (1) a short break before the watermark (holiday break, up to 6 weeks) continues, the skipped
meetings are never re-created; (2) a series whose meetings differ from its rule continues on its latest actual
schedule; (3) apply the database change, dry run, backfill, daily job, publish.

Changes made to `migration.sql` before applying (isolated test: 42 of 42 passed):
- holiday break up to 42 days continues; a longer gap stays `last_meetings_removed_needs_decision`;
- `series_lapsed`: nothing for over 6 weeks never restarts on its own; no meeting is ever created in the past;
- `owner_without_group_access`: group series need the same access as the group tables' write trigger;
- the watermark backfill runs with the series write-access trigger off for that one statement (it would refuse
  rows of owners without access); the trigger was verified on again afterwards.

Applied as `drizzle/migrations/0049_cal_year_01_recurring_series_continuation.sql`. No other pending database change was included.

| Step | Result |
|---|---|
| Dry run (21:18 UTC) | 103 open-ended series checked; 40 to continue, 2,442 meetings (266 group); 0 already present |
| Backfill (21:18:52 UTC) | identical: 40 series of 5 owners, 2,442 meetings, 1 Jan – 31 Dec 2027 (197 in January) |
| Not continued | 47 stopped; 12 owner without write access (5 owners); 3 differ from rule (decision pending); 1 archived client |
| Checks | 12,661 → 15,103 meetings; no existing meeting changed; 0 duplicates in 2027 (11 older duplicates untouched); all new meetings scheduled/unpaid and equal to their rule; 266 group links, 642 attendance rows; 0 income, expected payments, invoices, emails or Telegram messages; Google export queue 1,739 entries for the 2 connected owners, no duplicate entries |
| Daily job | `extend-recurring-series-daily`, 02:41 UTC, job id 75, exactly one |

Held for the owner's decision (3 series): in each, only ONE meeting was moved, the rest follow the rule —
Saturday 15:00 series whose 26 Dec meeting is at 11:00; Tuesday 14:00 series whose only held meeting (22 Dec) was
at 17:00; Tuesday 17:00 series with one meeting moved to Saturday 19 Dec (its latest meeting matches the rule).

Rollback: `rollback.sql` (job, functions, column). Meetings added by the backfill are identifiable as
`recurring_rule_id IS NOT NULL AND created_at >= '2026-12-22 21:18:52+00' AND scheduled_at >= '2027-01-01'`.
