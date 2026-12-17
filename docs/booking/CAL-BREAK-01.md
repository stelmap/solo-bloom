# CAL-BREAK-01 — break between sessions in Calendar Settings

Preview only. Built on BOOK-DUR-01 (`639d1b71`). No database change, nothing published.

## What changed
- Calendar Settings → Календар: left column start, end, time format; right column default duration, then
  «Перерва між сесіями» (number field in minutes + chips 10, 15, 20, 25 min and 1 hour = 60). One column on phones.
- The field shows the saved `booking_availability.buffer_minutes` (zero and custom values included); 10 only when nothing is saved.
- Whole minutes 0–480. Blank, negative, fractional or larger input blocks Save with a message; nothing is written.
- Save writes the break only when the owner changed it, and only that column — hours, weekdays, intervals,
  notice, horizon and duration stay as saved, with inherit on or off. Differing saved breaks are left alone
  unless the owner changes the value.
- First setup (no availability yet): changing the break creates availability from the working schedule with that break.
- Minute / hour units are localized in six languages (also on the duration presets, which used "min").

## Release dependencies
- None for the break itself: the live public booking functions already read `buffer_minutes`.
- BOOK-DUR-01 database step is still awaiting approval (duration on the public page for stale rows).

## Tests
- `src/test/calendarBreak.test.ts` — 13
- Local disposable database with the public booking functions — 14/14 (`break_test.py`)
- Real settings screen on fictional data — 40/40 (`check.py`), desktop 1280 and phone 390
- Full suite 844 pass, 4 earlier failures unchanged

## Known, not changed
- On a 390 px phone the «Робочий графік» rows below this card are wider than the screen (existed before).
- Maximum break is 480 minutes — chosen here, not specified by the owner.
