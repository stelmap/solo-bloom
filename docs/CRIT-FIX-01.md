# CRIT-FIX-01 — targeted fixes (Preview only, 16 Dec 2026)

Nothing was published. No live record was written, no live database change was made. Tests used fictional
practices only: a browser with every backend call intercepted, and a disposable local database.

## BUG-01 / BUG-02 — booking time zones (Warsaw practice)
Reproduced first. Confirmed mismatch: only the "Your meeting" line after choosing a time, which read
"… 06:00 PM UTC" for a Europe/Warsaw practice. The slot list, the value sent with the request and the Calendar
were already consistent (the owner's "Poland flow works" is confirmed).

Fix: the line now reads "Thursday, December 17 at 06:00 PM (Europe/Warsaw)". No hour is converted anywhere;
the practice clock stays the single clock and the practice zone is the one that is named
(`src/lib/bookingSlotLabel.ts`, used by `PublicBookingPage.tsx`).

| Case | Expected | Actual | Result |
|---|---|---|---|
| Visitor device Warsaw / Kyiv / UTC / New York: slot list | 06:00 PM, 07:00 PM | same in all four | Pass |
| Slot list zone label | Time zone: Europe/Warsaw | same in all four | Pass |
| Selected-time line | … at 06:00 PM (Europe/Warsaw), no "UTC" | same in all four (before fix: "… 06:00 PM UTC") | Pass |
| Value sent with the booking request | exactly the offered value `…T18:00:00+00:00` | same in all four, one request each | Pass |
| Owner Calendar, device Warsaw / Kyiv / UTC / New York | meeting drawn in the 18:00 row | 18:00 row in all four | Pass |
| 28 Mar 2027 (spring change), visitor Warsaw and Kyiv | 01:30, 03:30 unshifted; line names Europe/Warsaw | same | Pass |
| 31 Oct 2027 (autumn change), visitor Warsaw and Kyiv | 02:30, 03:30 once each | same | Pass |

Not changed (by design, as instructed): a Kyiv visitor of a Warsaw practice sees 18:00 labelled Europe/Warsaw,
not 19:00 local. The confirmation e-mail text carries the same hour without a zone name (unchanged).

## BUG-05 — group pricing: audit only, no change made
Rule the app applies today when a group meeting is completed: every billable participant is charged the
participant's own price if one is set, otherwise the meeting's price — i.e. the meeting price is per person.

Live read-only figures (real groups, no demo rows, no names):
- 111 completed group meetings with participant charges: in 111 of 111 the charge equals billable participants × meeting price.
- In 26 of them the money received or still owed matches that per-person total.
- In 67 of them several participants were charged, yet the money received plus the money still owed is at most ONE meeting price
  (example shape: a 2-person meeting at €260 — €520 charged, €260 received, nothing owed).
- 12 upcoming group meetings: finance screens count each once at its meeting price = €2,040; per person it would be €4,980.
- The field on the group form is labelled "Price per meeting"; only 2 of 127 groups have it filled; 6 participants have an own price.

Aggregation code checked (Practice Overview, forecast, year overview, Dashboard, unpaid lists): no duplicate was found.
Received money comes from payment rows once; owed money comes from the participant-level list once.
The one inconsistency — an upcoming group meeting counts once, a completed one counts per participant — cannot be
corrected without knowing which meaning is intended, so nothing was changed and no historical record was touched.

Question for the owner: is the group meeting price per participant, or one price for the whole meeting (e.g. a pair)?

## BUG-06 — unique visitors on "My public page"
Reproduced: three browsers, card showed 5 (2 + 1 + 2 from three page groups). Cause: the app added the per-page
visitor groups, and the same browser sits in several of them.

Fix in the app: the visitor figure is taken from one totals row that counts each practice-scoped anonymous browser key
once. Page views and Book clicks are unchanged. Consent rules, what is stored and owner scoping are unchanged.

Requires one database step that is NOT applied: `docs/analytics/CRIT-FIX-01-visitor-totals.sql`
(adds one read-only function `get_my_public_page_totals`; no table change, nothing removed). Until it is approved and
applied, the card shows a safe lower bound marked "≥" instead of the overstated sum.

| Case | Expected | Actual | Result |
|---|---|---|---|
| Before the fix, 3 browsers | (defect) 5 | 5 / views 6 / clicks 1 | Reproduced |
| After, function installed (local) | 3 | 3 / views 6 / clicks 1 | Pass |
| After, function not installed (as live today) | never above 3, marked not exact | "≥ 2" / 6 / 1 | Pass |
| Other owner | only own page: 1 / 1 / 0 | 1 / 1 / 0 | Pass |
| Anonymous caller of the new function | refused | permission denied | Pass |
| Owner with no visits; outside date range | 0 / 0 / 0 | 0 / 0 / 0 | Pass |
| Function accepts only dates (no owner id) | p_from, p_to | p_from, p_to | Pass |
| Existing per-page function and stored rows | unchanged | unchanged (7 rows, same output) | Pass |
| Same browser key across two practices | different stored value | no shared value | Pass |

## Tests
- `src/test/critFix01.test.ts`: 22 rule tests (time label in five device zones, clock-change days, visitor count, fallback, database step is read-only).
- Browser, booking: 24/24. Browser, calendar: 4/4. Browser, owner card: before / not installed / installed. Local database: 9/9.
- Full suite: 803 pass, 4 fail — the same four as before (two sign-in e-mail language expectations, two landing/plans wording).
- Live after the run: 0 visit rows, 0 origin labels, new function not present.

## Not verified / manual checks remaining
- A real booking on the published site from a phone set to Kyiv time, then the same meeting in the owner's calendar.
- Safari and iPhone.
- The visitor figure with real visits (only possible after publishing and after the database step).
- The earlier isolated analytics run is not re-run in full; only the visitor count paths were.
