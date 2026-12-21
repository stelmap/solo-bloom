# CHILD — Child & Guardian Management: discovery and plan

Status: plan only. Read-only inspection of code, schema, policies and functions. Nothing edited, migrated, deployed or written; no client rows read.

## As-is (verified today)

| Area | Evidence | Meaning for CHILD |
|---|---|---|
| Client | `clients` (38 columns: name, email, phone, telegram*, notification_preference, confirmation_required, billing_*, status/archived_*, communication_language). No child, birth-date or contact-person field. Policy `Users manage own clients` (`auth.uid() = user_id`, ALL) | Child flag and guardians are new |
| Client form | Create dialog inside `src/pages/ClientsPage.tsx` (l. 272–315) and edit in `ClientDetailPage.tsx`; writes via `useCreateClient`/`useUpdateClient` (`useData.ts` 95–155) | Two call sites to extend |
| Meeting | `appointments.client_id` and `service_id` NOT NULL; no participant column. "Pair" is guessed from service name/notes text (`calendarVisuals.ts` 89–96); group = `group_session_id` | Subtype must be a new stored field, independent of service |
| Recurring | `recurring_rules` (client_id, service_id, time, interval_weeks, days_of_week); individual series are deleted and regenerated on edit (`useEditRecurringAppointments`, 2701) | Guardian choice must live on the rule too, or edits lose it |
| Google Calendar | `_shared/googleCalendarEvent.ts`: generic title only, no names; sync reads fixed column lists | Already safe; keep, add a test |
| Reminders | `send-session-reminders/index.ts` l. 69, 167 and reminder/cancellation handlers send to `clients.email` / `telegram_chat_id` directly | No recipient routing exists |
| Confirmation link | `get_session_confirmation` returns `c.name` as client_name | A parent-only meeting would show the child's name to whoever holds the link |
| Money | `income.client_id`, `expected_payments.client_id`, `client_credits`, prepayment ledger keyed by client; `_issue_payment_invoice` copies client name, email, phone and billing_* into `invoices` snapshot columns | Client linkage is sound; payer is not modelled |
| Documents | `agreement_invitations.email_bound` typed by owner (`ClientAgreementsCard.tsx` 420); acceptances store `typed_name`; revisions immutable (trigger); buckets `agreement-documents`, `client-attachments` private, owner-folder policies | Signer identity/role not stored |
| Public booking | `public_create_booking_base` links a request to an existing client when email **or phone** matches; `decide_group_registration` matches by email, else creates a client | A parent's email shared by siblings picks one child arbitrarily |
| Dashboard | `useNeedsAttention.ts` builds keys pending, unpaid, debt, prepaidLow, prepaidEmpty, noNext, lost; shared by Dashboard and Calendar | One new key fits the pattern |
| Search | `ClientPicker.tsx` l. 71 and Clients page search name/email/phone in the browser | Guardian names not searchable |
| Delete / export | Client delete cascades to meetings, notes, agreements; income and invoices keep rows with client_id set null. `gdpr-export` uses a fixed table list; `admin_delete_user_and_data` likewise | New tables must be added to both |
| Limits | `enforce_free_starter_client_limit` counts `clients` rows | Guardians must not be client rows |
| Feature switch | Only PostHog flags (`useFeatureFlag`) and constants in `featureVisibility.ts`; no per-account switch | Use a constant, off by default |
| Languages | Six dictionaries (uk, en, ru, pl, fr, de) | Request names four; saved rule says six |

Not verified: live row counts, the Telegram path in detail, whether the published functions match the repository (MAIL-01/02 changes and eight functions are still undeployed; BOOK-DUR-01 and CAL-UX-04 SQL unapplied).

## Gaps and risks

| ID | Gap | Main risk |
|---|---|---|
| 01 | No child flag/DOB | Low; additive |
| 02 | No guardians | Role flags inferred from relationship; cross-account link |
| 03 | No participant type; series regenerate | Losing guardian choice on series edit; history rewrite |
| 04 | Titles use client name only | Leaking guardian name outside the app |
| 05 | No payer | Altering issued invoices; breaking prepayment/refund maths |
| 06 | Single recipient = client email | Wrong recipient, duplicates, sibling mix-up — highest risk |
| 07–08 | No cadence, no alert | Counting booked/paid instead of completed |
| 09 | No signer role | Presuming legal authority |
| 10 | — | Silent merge of two people with one email |
| 11 | Counts by client and meeting | Double counting joint meetings |
| 12 | — | Guardian keeps receiving messages after adulthood |

## Proposed data model (all additive; existing rows become adult, client-only)

- `clients` + `is_child boolean not null default false`, `date_of_birth date`, `became_adult_at timestamptz`, `parent_meeting_interval_weeks int`, `parent_meeting_start_date date`, `parent_meeting_counts_joint boolean not null default false`.
- `guardian_contacts`: id, user_id, full_name, email, phone, communication_language, notes, archived_at, timestamps. Index `(user_id, lower(email))`, not unique.
- `client_guardians` (per-child link): id, user_id, client_id, guardian_id, relationship (mother/father/grandparent/guardian/other + free text), is_primary, is_payer, receives_reminders, is_verified_representative, verified_at, verified_note, archived_at, archive_reason, timestamps. Unique active pair `(client_id, guardian_id)`; one active primary per child; trigger: both sides belong to the same `user_id` and the client is a child.
- `appointments.participant_mode text not null default 'client'` (client / guardian / joint) with check; same column on `recurring_rules`.
- `appointment_guardians` (appointment_id, client_guardian_id, user_id) and `recurring_rule_guardians` (rule_id, client_guardian_id, user_id).
- `income.payer_guardian_id` (nullable); `invoices.payer_guardian_id` + `service_recipient_name` snapshot. Existing invoice snapshot columns carry the payer's details when a payer is chosen; issued invoices untouched.
- `agreement_instances` / `agreement_invitations` / `agreement_acceptances` + `signer_guardian_link_id`, `signer_role`; signer name and role snapshot inside the immutable revision.
- RLS on every new table: one policy per command, `TO authenticated`, `user_id = (select auth.uid())`; indexes on each foreign key and `(user_id, client_id)`; no anonymous access; no new public RPC in MVP.
- Rollback: drop new tables and columns; nothing existing is renamed or backfilled. `participant_mode` default keeps Google sync, ledgers and reports unchanged.

## Work packages

| WP | Scope | Touches | Depends | Credits (my estimate) |
|---|---|---|---|---|
| 0 | Decisions, spec, test fixtures | docs | — | 2–4 |
| 1 | Schema + RLS + off-by-default switch; child checkbox, DOB/age (CHILD-01) | migration, `ClientsPage`, `ClientDetailPage`, `useData`, 6 locales | 0 | 10–16 |
| 2 | Guardians card: add, roles, primary, archive, reuse for siblings, search (02, 10) | new card on client page, `ClientPicker`, new hook | 1 | 14–22 |
| 3 | Participant mode + guardian choice, one-off and series, occurrence/series edit (03) | `CalendarPage` form, `SessionDetailSheet`, `useCreateRecurringRule`, `useEditRecurringAppointments`, `recurringSeries.ts` | 2 | 18–30 |
| 4 | Titles and subtype in calendar, history, Today; Google export test (04) | `CalendarEventCard`, `UnifiedDashboard`, `dashboardSchedule.ts`, sync test | 3 | 8–14 |
| 5 | Cadence + Needs Attention row (07, 08) | new pure module + tests, `useNeedsAttention`, client page | 3 | 10–16 |
| 6 | Recipient routing for reminder, confirmation, cancellation, booking emails, Telegram (06) | new `_shared` resolver, 5 functions, `get_session_confirmation` | 2, 3, MAIL-02 deployed | 16–26 |
| 7 | Payer on payment, invoice snapshot, paid/free parent meeting (05) | `_issue_payment_invoice`, payment dialogs, `invoicePdf.ts` | 2, 3 | 14–24 |
| 8 | Signer and role on documents (09) | `ClientAgreementsCard`, agreement functions, signed PDF | 2 | 10–18 |
| 9 | Analytics breakdown, become-adult action, export/delete coverage (11, 12) | `finUxAdapter`, `growthFacts`, `gdpr-export`, `admin_delete_user_and_data`, assistant tools | 3 | 8–14 |
| 10 | Public booking "booking for a child" (optional) | `PublicBookingPage`, booking RPC list+submit, inbox | 2, 6 | 8–16 |

Totals: MVP (WP 0–5) about 62–102 credits; everything about 118–200. Basis: recorded costs of earlier work here — CAL-BREAK-01 7.8, LANG-01 14.9, MAIL-02 22.6, FIN-UX-01 33.5, GCAL-01 28.6 for its main step. These are my estimates, not measurements; uncertainty roughly ±40%, highest for WP 3, 6, 7. Recorded for this discovery request so far: 1.00 (not final). Last balance seen: about 230 credits. Human effort (rough, one developer): MVP 10–16 days, full 25–40 days.

## Phases
1. MVP (WP 0–5): child, guardians, meeting subtype, display, cadence alert. No external message changes — reminders keep today's behaviour.
2. Messages and documents (WP 6, 8).
3. Money (WP 7), then WP 9, optional WP 10.

Rollout: built in Preview behind the switch; each migration shown for approval before it is applied (one backend serves Preview and the published app, so even additive SQL is a live change); functions deployed only on explicit go.

## Acceptance and manual regression (synthetic data)
- Two accounts: account B cannot read, link or pick account A's guardians (direct API call refused).
- Two siblings, one mother: one contact, different roles per child; archiving a link keeps past meetings and signed documents.
- Separated parents: only the chosen parent appears on a meeting and receives its messages; the other gets nothing.
- Parent meeting booked, paid, cancelled / no-show: cadence date unchanged; completed: date moves; joint counts only when configured; one alert per child; archived child shows none.
- Series: edit one occurrence vs whole series keeps guardian selection and meeting IDs' payments.
- Cancellation with and without fee; prepayment, partial payment, refund totals identical to before.
- Adult client: forms, calendar, payments, invoices, reminders pixel- and value-identical with the switch on and off.
- Public booking and group registration unchanged for adults.
- Google event contains no name or subtype.

## Decisions needed (my default in brackets)
1. Child's own email/phone allowed alongside guardians? [yes, optional]
2. Reminder with several authorised recipients: all or primary only? [all flagged recipients of that meeting, one message each]
3. Parent-only meeting title [child name + "Зустріч з батьками"]; guardian names only inside the card.
4. Parent meeting price [normal service price, editable, zero allowed].
5. Cadence unit [weeks, 1–52].
6. Does a joint meeting count toward cadence? [off by default, per child]
7. Becoming adult: [manual button; all guardian message and representative rights switched off, links kept as history; payer kept only if re-confirmed].
8. Languages [all six].
9. Public booking for a child in MVP? [no; match never auto-links to a guardian, owner links in the inbox].
10. Invoice addressed to payer with child named as service recipient? [yes, optional line].
