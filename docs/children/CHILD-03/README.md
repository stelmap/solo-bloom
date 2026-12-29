# Package 2 — who a meeting on a child's card is for (CHILD-03, simplified plan)

Draft «CHILD-01–12 · Батьки та опікуни» only. Nothing live was read or changed, nothing was sent, nothing merged or published.

## What changed
- **Picker** (create and edit a meeting): under each child, every active guardian is its own searchable line —
  `Олена Коваль` / `мати · дитина: Софія Коваль`. Search finds it by the guardian's or the child's name. A guardian linked to two
  siblings has one line per child. Lines come only from explicit links, so an adult client with the same name stays a separate client.
- **Several people**: for a child with guardian contacts a tick-list «Хто бере участь» appears under the picker
  (child + each guardian). The last person cannot be unticked.
- **Saving**: always ONE meeting on the child's client card, with the Service's price as before. Two new fields on the meeting and on
  the series record the people. No group, no extra client, no per-person charge, no new tariff.
- **Series**: creating a series, turning a one-off into a series, "this / this and following / all" edits and the nightly
  continuation all carry the people. A series whose guardian was removed from the child's card is not continued automatically
  (reason `participant_removed_needs_decision`) until the owner chooses the people again.
- **History**: a guardian removed from the card stays on meetings already recorded (shown with «в архіві»), cannot be newly chosen.
  People are written on edit only when the owner changed them or moved the meeting to another client.
- **Calendar, agenda, Today on Dashboard, meeting card**: `Софія Коваль · мати`, `Софія Коваль · дитина + мати, батько`;
  the card lists full names. Two or more people use the existing pair-meeting colour. Child alone looks exactly as before.
- **Google Calendar**: unchanged — the existing generic title, no names.
- **Messages**: nothing new is sent and no code reads guardian contacts for sending. Reminders behave as today (the child card's own
  contact and setting; marking a client as a child switched the email invitation off in package 1).

## Database (draft only): `drizzle/migrations/0051_child_03_meeting_participants.sql`
Source and comments: `migration.sql`; undo: `rollback.sql`.
- `appointments`, `recurring_rules`: `includes_child boolean default true`, `guardian_link_ids uuid[] default '{}'`.
  Existing rows and adults = client alone; nothing backfilled.
- Trigger `ab_family_participants` on both tables: refuses an empty selection, duplicates, a link of another practice or of another
  child (also after moving the meeting to another client), and a newly chosen archived link.
- `extend_recurring_series`: copies both fields; pauses a series with a removed guardian. Nothing else in it changed.
- Accepting the draft would bring this into the app — separate owner approval.

## Checked
- `access-check.py` 29/29 on the draft backend with invented accounts (run: `DEMO_PW=… python3 docs/children/CHILD-03/access-check.py`):
  one meeting/one price/no payment or group rows, refusals (empty, sibling's link, other practice, duplicate, archived),
  other practice and anonymous cannot read or change, history kept, series + nightly continuation (copies people, no duplicates,
  pauses on removed guardian), clean-up.
- `src/test/familyParticipants.test.ts` 10/10; `recurringSeries` 22/22; `childGuardians` 8/8; typecheck clean.

## Not checked
- No browser walkthrough (owner's choice) — the screens below were not opened by a script.
- No full regression run; payments, invoices, groups and Google export were not re-tested (their code was not changed).
- The "change weekdays of a series" path with a removed guardian is guarded in code but was not exercised.

## Manual checklist
1. Clients → open a child with two guardian contacts (or mark a client as a child and add mother and father).
2. Calendar → new meeting → client picker: type the mother's name → her line shows relation and child; pick it.
   The field shows «… — мати · дитина: …»; the tick-list shows only her ticked. Save. One meeting appears as `Child · мати`.
3. Open it: title `Child · мати`, row «Хто бере участь» with her full name; price = the Service price; payment block as usual.
4. New meeting → pick the child → tick mother and father too → save. One meeting `Child · дитина + мати, батько`, pair colour,
   one price. Payments → Unpaid / the child's card show one meeting, not three.
5. Try to untick the last person — not possible.
6. Edit the meeting from step 2: add the father, save → label updates; other meetings unchanged.
7. New meeting with «Повторювати» for mother only → every meeting of the series shows `· мати`.
8. Edit one meeting of the series: change people → "only this" changes one; "this and following" changes the later ones only.
9. Turn the one-off from step 4 into a series in Edit → later meetings keep the same people.
10. Child's card → remove the father. The meeting from step 4 still names him with «в архіві»; in a new meeting he is not offered.
11. A second child linked to the same mother: the picker shows her twice, once per child; each saves on its own child.
12. An adult client: picker, form, calendar and card look and save exactly as before; group meetings unchanged.
13. Dashboard → Today shows the same label. Google Calendar (if connected) still shows the generic title.

## Known limits
- The label uses the relation word («мати»), not a declined phrase («мама Софії»), to stay correct in six languages.
- Client history list on the child's card does not yet show the people per meeting — that is package 3 (sections).
- Quick-create paths outside the calendar form (booking requests, supervision) still create meetings for the client alone.
- If a client stops being marked as a child, earlier family meetings keep their people; new ones are offered while links stay active.
- Account export/deletion lists still do not name the guardian tables (open since package 1).
