# Child & Guardian — revised simplified scope and estimate

Estimate only. Package 1 stays unchanged in this draft. Nothing below is started, and nothing touches live data until you approve.

## Principle

A family meeting is an ordinary meeting on the child's client card. The child's card is the case anchor; the people chosen for the meeting only say who received the work. Price comes from the chosen Service as today, the price recorded on the meeting and the actual payments remain the source of truth, and old meetings keep their historical price.

Explicitly excluded: no child or parent tariffs, no new pricing settings, no price management of any kind. Example: "Child therapy" 150 and "Parent consultation" 200 are simply two existing Services.

## Choosing who the meeting is for

In the existing client picker of the meeting form, a child's family appears as separate searchable lines with real names and relationship:

```text
Софія Коваль
Олена Коваль — мама Софії
Андрій Коваль — тато Софії
```

- Search finds the lines by the child's or the guardian's name; a guardian linked to two siblings appears once per child, so the case is never ambiguous.
- Individual meeting: exactly one line, the child or one specific guardian.
- Family meeting with several people: the existing multi-person tick-list pattern, limited to this child and their guardians.
- Choosing a guardian never creates a client record. The meeting is saved on the child's card with a note of who took part.
- A guardian who is also a client in their own right keeps their own separate card for their own meetings.

## Why not existing group records

Confirmed in the current code: a group meeting needs a saved group, every member and attendance line must be a client, and each attendee gets their own charge. A child with two parents would mean three clients and three charges. So families reuse only the selection pattern and the group-style look, while the meeting stays one meeting with one price, one payment and one invoice. Existing groups are untouched.

## Child card: three views of one aggregate

Three sections in the existing child card: child meetings, parent meetings (filter by guardian), joint meetings. Each shows the number of meetings actually held, recorded charges, and paid / partly paid / unpaid amounts. All figures are derived from the existing meetings and their existing payment allocations; no separate ledgers. Every meeting falls into exactly one section, so the three add up to the card's single overall total and balance.

## Reused unchanged

Meeting editing, repeating series and their nightly continuation, payments, prepayments, debts, invoices, unpaid list, Google Calendar export, agreements, adult clients, therapy groups.
