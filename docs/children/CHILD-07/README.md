# Packages 3+4 — Parents tab, child / parents / joint views, parent-meeting rhythm (CHILD-07)

Draft «CHILD-01–12 · Батьки та опікуни» only. Nothing live was read or changed, nothing was sent, nothing merged or published.
Packages 1 and 2 are kept. No new tariff, payment ledger, group, client or message route.

## What changed
- **Tabs**: a child's card gets a sixth tab «Батьки». Adult cards have the same five tabs and layout as before.
- **Overview (child)**: «Майбутні сеанси з дитиною» / «Останні сеанси з дитиною» list only meetings with the child alone
  (therapy-group meetings of the child included). Parent-only and joint meetings are not shown there.
- **Sessions (child)**: every row names the people («· мати», «· дитина + мати»); buttons Усі / Дитина / Батьки / Спільні with counts.
  Default is «Усі», so the list still matches the counters above it. Each meeting is in exactly one of the three kinds.
- **Finance and the four money tiles**: unchanged, across all meetings of the card.
- **Parents tab**
  - Tiles: parent meetings held, fully paid, partly / not paid, paid amount, outstanding amount, joint meetings held.
    Money = the meeting's own recorded price and the payments already linked to it (plus the card's existing prepayment
    coverage). It is a view of the same balance, not a second account. Joint meetings are counted separately.
  - Meetings: «Батьки» / «Спільні» switch, search (guardian name or service), filter by guardian, status and from-date. Rows are
    the card's existing rows: date, people, service, price, payment and meeting status; a click opens the existing meeting card.
  - Last and next parent meeting.
  - «Запланувати зустріч з батьками» opens the existing new-meeting form with the child and guardians ticked (the rhythm's
    guardians, else all active ones). Service, date and price are chosen there as usual.
  - Private block «Робота з батьками: цілі та домовленості» with Save and an "unsaved changes" mark. Kept apart from the
    child's notes; not read by any email, reminder, export or sync code.
  - «Ритм зустрічей з батьками»: progress of every guardian who has a reminder, e.g. «3 з 5 зустрічей з дитиною», the planned
    date if one exists, and the last held meeting. Nothing is configured here.
- **Guardian contact block (Overview → «Батьки та опікуни» → edit a contact)** — owner's correction of 29 Dec 2026: below the
  permissions there is a separate, differently coloured section «Нагадування для вас»: switch «Нагадувати мені про зустріч із цим
  контактом», any whole number N from 1 to 104 (no default — it must be typed), «Рахувати від дати» (today when switched on) and
  «Спільна зустріч також зараховується». It is the practitioner's own Dashboard reminder, not the «Може отримувати нагадування»
  permission, and sends nothing. The contact row shows a small «Зустріч кожні N» mark. The setting belongs to this child and this
  contact, so a contact shared by siblings can differ per child.
- **Needs attention (Dashboard + Calendar, one shared list)**: one row per active child whose parent meeting is due,
  «Час зустрітися з батьками: {ім'я}», naming each guardian who is due with the count («Олена Коваль 5/5; Іван Коваль 2/2») and
  linking to the Parents tab. If a meeting with that guardian is already in the calendar, its date is shown and the row stays
  until the meeting is actually held.

## Rules of the reminder (lib/parentWork.ts, tested)
- "Held" = the meeting's saved status "completed". Recording a payment does not complete a meeting in this app, so payment,
  prepayment, booking, cancellation and no-show never count. No extra marker was needed.
- Each guardian has an own count: individual meetings with the child alone, held after the last held meeting that included this
  guardian and on/after the "count from" date. A meeting with both parents resets both; one with the mother resets only her.
- A joint meeting counts for a guardian only if ticked for that guardian, and is never a child meeting.
- Therapy-group meetings are not counted. Everything is derived on each view: cancelling or reopening a meeting corrects the
  count; nothing is stored or booked.
- Archived child or archived contact: no reminder.
- The weeks/months variant built in the first pass was removed with the per-child setting, so there is one mechanism only.

## Database (draft only): `drizzle/migrations/0052_child_07_parent_work.sql`; undo: `rollback.sql`
- New table `child_parent_work`, one row per child: notes, rhythm on/off, unit, number, guardians, start date, joint opt-in.
- Owner-only access rules; visitors have none; paid-access write check and change log as on the other child tables.
- Trigger: own child client only, record cannot move, chosen guardians must be this child's links of the same practice.
- `0053_child_07_parent_meeting_per_guardian.sql`: three fields on the child–guardian relation (number of meetings, count-from
  date, joint counts). The per-child rhythm fields of 0052 stay in place, unused and marked as deprecated; the table now holds
  the private notes only.
- No change to meetings, payments, clients or groups.

## Checked
- `src/test/parentWork.test.ts` 14/14 (kinds, money, totals, every 1st/2nd/5th, 3/5 → 5/5, held-only, planned/cancelled/no-show
  do not reset, held resets, cancellation afterwards restores, mother only vs both parents, siblings sharing a contact, joint
  opt-in, count-from date, pre-ticked guardians).
- `access-check.py` 22/22 on the draft backend with invented accounts
  (run: `DEMO_PW=… python3 docs/children/CHILD-07/access-check.py`).
- Earlier child tests still pass; build clean.

## Not checked
- No browser walkthrough (owner's choice): tab layout, phone width, the pre-filled new-meeting form and the Needs attention row
  were not opened.
- No full regression run; payments, invoices, groups, Google export not re-tested.

## Manual checklist
1. Adult card: five tabs, Overview titles and lists exactly as before; Sessions has no new buttons.
2. Child with guardians: tab «Батьки» appears; on a phone the tab row scrolls sideways.
3. Create with existing Services: 5 meetings with the child, 1 with a parent, 1 joint. Complete them; pay one fully, one partly,
   one from prepayment, leave one unpaid, one free service.
4. Overview: only the child's meetings under «Майбутні / Останні сеанси з дитиною».
5. Sessions: labels on parent and joint rows; Усі = Дитина + Батьки + Спільні.
6. Parents tab tiles match what you recorded; joint is in its own tile and list; the card's four money tiles and Finance are unchanged
   and reconcile with the sum of all meetings.
7. Click a row: the usual meeting card opens.
8. «Запланувати зустріч з батьками»: new-meeting form opens with the child and the guardian ticked, child unticked.
9. Overview → edit the mother: «Нагадування для вас» is visually apart from the permissions; switch on, type 5, Save. Edit the
   father: type 2. Parents tab shows «3 з 5» for her and his own count. Leaving the number empty or 0 is refused.
10. At 5 held child meetings: «Час зустрітися з батьками» on the tab and ONE row for the child in Needs attention on Dashboard and
    Calendar, naming who is due; the row opens this tab.
11. Schedule a meeting with the mother for a future date: the date is shown, she stays due. Cancel it, mark no-show, or record a
    payment only: still due. Complete it: her count returns to 0, the father's does not. A completed meeting with both resets both.
12. Joint meeting completed with «Спільна зустріч також зараховується» off: nothing changes; tick it for that contact: it counts.
    A contact linked to a sibling keeps a separate setting on the sibling's card.
13. Notes: type, see "unsaved changes", Save, reload — text is there. Sign in as the second example account: no access to this child.
14. Archive the child: the Needs attention row disappears.

## Open / deferred
- Sessions default is «Усі», not «Дитина» — say if child-only should be the default.
- Two Ukrainian titles use «сеанси» as requested; everything else keeps «зустріч».
- Time-based reminder (weeks / months) — removed for now; say if you want it back per guardian.
- Guardian messages, payer on invoice, public booking, analytics, adult transition: not started.
- Groups were merged into the app separately: `ClientDetailPage`, `CalendarPage`, `useNeedsAttention` and `useData` are touched
  here and likely there, so refreshing this draft may need conflicts resolved by hand. Nothing was refreshed or merged now.

## Correction (P0): paid and prepaid parent meetings on the Parents tab

Cause: the tab's totals skipped every meeting that was not yet held, so a parent meeting paid or part-paid in advance showed 0 in every tile.

Rules now (`src/lib/parentWork.ts`, `kindStats`, `meetingMoney`, `receiptsByMeeting`):
- "Held" and the reminders count only completed meetings. A payment never makes a meeting held.
- "Fully paid", "partly paid" and "Paid" include parent meetings that are booked and not held yet; each tile says how much of it is in advance.
- "Outstanding" is owed for held meetings only. The remainder of a part-prepaid future meeting is shown as "not a debt"; an unpaid future meeting is not counted at all.
- A meeting not held yet is paid only by money linked to it. Its saved label and unassigned family prepayment do not count.
- Cancelled / missed meetings add only money linked to them and no debt here; the card's own balance is unchanged.
- One receipt split over several meetings is counted once per part; legacy receipts saved straight on a meeting are included.
- The tiles show "…" while meetings or payments load and a message if loading fails.

Checks: `src/test/parentWork.test.ts` (18) and `ui-check-paid.py` (signed-in screen check on a throwaway invented account in this draft; it needs `lovable auth-session --json --create-test-user` first and its user id in the script).

Known and not changed here (existing payment rule, outside this package): money linked to a meeting that is not held yet still counts as the client's prepaid balance. Completing another meeting "from prepayment" can take it, and the first meeting keeps its "paid in advance" label although no money is linked to it any more. The Parents tab then shows it as not paid.

## Correction (P0): parent-meeting reminder on the Dashboard

Cause: the due reminder was added only to `useNeedsAttention`, but the Dashboard builds its own attention categories and never read it, and the Calendar page no longer renders that list at all (its side panel is defined but not shown). So the reminder appeared on no screen.

Now: `dueParentMeetings` (`src/lib/parentWork.ts`) + `useParentMeetingsDue` (`src/hooks/`) are the one list. The Dashboard shows a "Батьківські зустрічі" category (one row per child, each due guardian with progress/N, the booked date if any, a link to the child's Parents tab; all rows listed, the block scrolls). `useNeedsAttention` reads the same hook. The Calendar screen is unchanged and still shows no attention list.

Checks: `src/test/parentWork.test.ts` (24) and `ui-check-dashboard-reminder.py` (signed-in screen check on a throwaway invented account).
