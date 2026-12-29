# CHILD-01 / CHILD-02 (+ foundation for CHILD-10) — package 1

Built 28 December 2026 in the draft «CHILD-01–12 · Батьки та опікуни». The draft has its own separate data
(confirmed in the drafts list and by the database address 127.0.0.1); nothing live was read, changed, sent, merged or published.

## What exists now
- Client: "Клієнт — дитина" mark and optional date of birth (age shown). Every existing client stays adult; nothing is backfilled.
  The child's name remains the client name and id; a child is one client for the plan limit.
- Guardian contacts: separate records (name, phone, email, language, note). Never created as clients, never matched or merged by email/phone.
- Per-child link: relationship (mother, father, grandmother, grandfather, guardian, other + free text) and four independent
  permissions — primary contact (max one per child), payer, may receive reminders, verified legal representative (+ date, note).
  No permission is ever derived from the relationship; a new link starts with all four off.
- Siblings: an existing contact is linked to another child only by explicit choice ("Наявний контакт"); permissions are per child.
- Archive: a link is archived with an optional reason and stays in history; it can be restored. A contact in use cannot be deleted.
- Screens: child section in the Add client and Edit client forms (shared component); child badge + age and "Батьки та опікуни"
  card on the client page; child badge and contact summary on client cards; client search also finds guardian names. Six languages.

## Safety
- Guardian data lives only in `guardian_contacts` / `client_guardians`, read only by `src/hooks/useGuardians.ts`.
  No reminder, email, Telegram, invoice, booking, export or Google Calendar code reads these tables, so nothing can be sent to a guardian.
  "May receive reminders" is stored only; the form says it takes effect after a separate update (CHILD-06).
- The child's own email/phone fields behave exactly as before. New clients already start with reminders off; marking an existing
  client as a child switches the email invitation off in the same form (the owner can switch it back on deliberately).
- Database: owner-only access for signed-in users, no anonymous access; a link must join a child and a contact of the same practice
  (foreign key + trigger, also for direct API calls); link ends are immutable; same paid-access write rule and change trail as clients.
- Switch: `CHILD_UI_ENABLED` in `src/lib/featureVisibility.ts` hides all of it without touching data.

## Files
- Database: `drizzle/migrations/0050_child_01_02_child_flag_and_guardian_contacts.sql` (draft only), `rollback.sql` here.
  The older `docs/children/CHILD-MVP-migration.sql` is superseded for these tables (relationship list and guards differ); its meeting parts wait for CHILD-03.
- App: `src/lib/childGuardians.ts`, `src/hooks/useGuardians.ts`, `src/i18n/childGuardianText.ts`,
  `src/components/clients/ChildFields.tsx`, `src/components/clients/GuardiansCard.tsx`,
  edits in `ClientsPage.tsx`, `ClientDetailPage.tsx`, `ClientRegistryCard.tsx`, `useData.ts` (two type lines), `featureVisibility.ts`.

## Checked
- `schema-check.py`: 33/33 against the draft backend with the two invented example accounts (adult default, anonymous refused,
  cross-practice read/edit/link refused in both directions, adult client refused, relationship list, no inferred permissions,
  one primary, duplicate link, immutable ends, archive + re-link, contact in use, client fields untouched). It cleans up after itself.
- `src/test/childGuardians.test.ts`: 8/8 (relationships, permissions, birth date, age, validation, summary, sibling reuse, six languages).
- Existing client-limit test 2/2; build OK.

## Not checked
- No browser walkthrough and no full regression run (owner's choice) — the screens were not exercised in the running app.
- Write refusal for an account without paid access (both example accounts are paid); phone layout; real accounts.

## Open points
- Quick-create paths (Calendar, booking inbox) still create an adult client, as today; a child is marked in the client form or card.
- Removing the child mark keeps guardian links and the birth date stored but hidden (needed for CHILD-12).
- Account export and account deletion lists do not name the two new tables yet (deletion of the account itself still removes them by cascade).
- Editing a shared contact changes name/phone/email for all linked children (the form warns).

## Manual acceptance checklist (draft preview, example accounts)
1. Clients → Add client: without the tick the form looks and works as before; an adult is created.
2. Tick "Клієнт — дитина": date of birth and one optional adult contact appear; no extra scrolling on desktop; one column on a phone.
3. Future or impossible birth date → refused with a message; empty date is accepted.
4. Create a child with a contact → card shows "Дитина" and "Name (relation)"; the contact has no permission badges.
5. Search the list by the guardian's name → the child is found.
6. Child page → "Батьки та опікуни": add a second contact; tick Payer only → only that badge.
7. Make the second contact primary → the first loses "Основний контакт" (never two).
8. Tick "Законний представник (перевірено)" + note → saved; untick → cleared.
9. Tick "Може отримувати нагадування" → the note says nothing is sent yet; confirm no email/Telegram appears anywhere.
10. Create a sibling → Add contact → "Наявний контакт" → pick the mother → permissions start empty for the sibling and differ per child.
11. Edit the shared contact's phone from one child → warning shown; phone changes for both, permissions do not.
12. Archive a contact with a reason → leaves the list and the card summary, shown under "В архіві: 1"; restore works.
13. Edit an existing adult → tick child → the email invitation switch goes off with a note; Save; untick → page returns to the adult view.
14. Second example account sees none of the first account's contacts.
15. Adult regression: create/edit/archive an adult client, book a meeting, record a payment — unchanged.
16. Switch the interface through all six languages on the form and the card.
