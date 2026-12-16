# src/hooks

- Calendar busy time from Google is one self-contained, range-keyed query (connection switch + blocks) refetched on every Calendar mount and each minute; never gate it on another query's cached connection state, and Save imports before exporting, so blocks cannot be hidden by a stale cache or a long first export.
