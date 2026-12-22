# REQ-VIS-01 — public booking request not visible to the practitioner

## What the client's "confirmation" is
In manual-approval mode the client gets the page text "request registered, you will get an email after the specialist confirms" and the `booking-request-received` email ("request received — awaiting confirmation"). Both follow a committed request row: the page shows them only after `public_create_booking` returned the new request id, and the email function looks the request up before sending. Nothing is auto-confirmed.

## Traced path (synthetic account and requests, this draft)
| Step | Result |
|---|---|
| Submit by public link | row saved in `session_booking_requests` with the link owner's `user_id`, requested time, 60 min, status `needs_linking` (new client) or `pending` (known client) |
| Slot | taken out of the public list; counted as busy in the calendar |
| Calendar after reload | request drawn in the grid and counted in "Запити на запис" |
| Calendar left open while the client books | **not updated** (defect 1) |
| Dashboard "booking requests" → inbox | **empty list for new clients** (defect 2) |
| Create client → confirm | one client, one meeting (`scheduled`, `confirmed`), request `confirmed`; no payment recorded |

## Defect 1 — open screens never refreshed
`src/hooks/usePracticeLiveUpdates.ts` listened to four tables on one channel. `income` and `group_sessions` are not enabled for live updates (read-only check: the live app's publication holds only `appointments` and `session_booking_requests`, same as this draft). The server answered: `Unable to subscribe to changes with given parameters … table: income`, and delivered nothing for the whole channel, so new requests and meetings reached an open Calendar or Dashboard only after a reload. The Calendar's request list had no periodic refresh and no refresh on returning to the tab.

Fix: one channel per table (`appointments` and `session_booking_requests` now subscribe successfully; the two others are still refused, as before, without affecting them); the request list also refreshes every 60 s and when the tab regains focus.

## Defect 2 — Dashboard opened a filter that hides new clients' requests
A request from a person who is not yet a client has status `needs_linking`. The Dashboard and the "needs attention" list count `pending` + `needs_linking`, but opened the inbox with `?status=pending`, which lists only `pending`: the count said N, the list was empty.

Fix: new inbox view "Потребують дії" (`open` = both statuses), used by both Dashboard links and the banner button; the other filters keep their meaning; old `?status=pending` links still work.

## Checks
- `src/test/bookingRequestVisibility.test.ts` 5/5. Full suite 1009 pass; the same 4 older failures.
- Browser: client books while the practitioner's calendar is open → counter and grid update without reload (1280×1800), counter updates (390×844). Dashboard → inbox opens with every waiting request → create client → confirm → meeting on the calendar: 1280×1800 and 390×844, with and without imitated page translation; no page errors. No duplicate clients, at most one meeting per time, no income rows.
- Email sending was stubbed in the browser runs; no email left the sandbox from them.

## Not changed, found on the way
- The public page limits requests to 5 per hour per "device fingerprint" (browser, language, screen size), counted across all practices. Clients with the same common phone can be refused with "too many requests" (they see an error, not a confirmation). Changing it needs a database function change.
- Live updates for payments and group meetings were never delivered (tables not enabled); enabling them is a database change.
- The public booking page's own live channel cannot receive anything for anonymous visitors; it already refreshes every 45 s and on focus.

## Other places a waiting request appears (read)
- Calendar grid, header counter and side panel, sidebar badge, Dashboard list, "needs attention", public-page figures: all count `pending` and `needs_linking`.
- Practitioner's notification email links to the Calendar, where the request is drawn.
- Both statuses hold the time slot in the public list and at submit; no job or function expires or removes a waiting request.
- Group applications already refresh every 60 s.

## Still affected, needs a database change (not made)
- Automatic-confirmation mode: a known client's request is marked confirmed and the client gets a confirmation, but if the practice has no service the meeting is not created, so nothing appears on the calendar.
- Lists load the 200 most recent requests of any status; an older waiting request beyond that would not be shown.

## Limits
Not checked on the published site or real devices; the live app's refusal of the shared channel is inferred from its identical configuration, not observed there. Takes effect after publishing; no database change needed.
