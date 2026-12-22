# src/hooks

- Calendar busy time from Google is one self-contained, range-keyed query (connection switch + blocks) refetched on every Calendar mount and each minute; never gate it on another query's cached connection state, and Save imports before exporting, so blocks cannot be hidden by a stale cache or a long first export.
- Pending group applications have one query (usePendingGroupApplications) and one helper module (src/lib/groupApplications.ts) shared by Dashboard and Calendar; embed groups through the explicit group_id foreign key, because group_registrations has more than one relation to groups and an unnamed embed fails.
- usePracticeLiveUpdates opens one channel per table, because the server refuses a whole channel when any of its tables is not enabled for live updates; booking-request lists also poll, so a waiting request never depends on the live connection alone.
