# FIN-INCOME-CLIENT-01 — Client column and whole-period filtering in Confirmed income (Preview)

- Client source: `income.client_id` → `clients` (FK `income_client_id_fkey`, ON DELETE SET NULL; filled from the meeting by trigger `populate_income_client_id`). Fallback to the meeting's client only when no link is stored. Never from the description. Unlinked rows show «Без клієнта».
- Live read-only counts 2026-12-22: 3,280 income rows, 2,905 with a client link, 0 linked only through a meeting, 375 without any client, 0 cross-owner links, largest owner 522 rows.
- List: `useIncomeRegistry` reads every row of the chosen period page by page (date, created_at, id), owner scope by RLS; `lib/incomeRegistry.ts` filters, searches (client name + description as shown), sorts (name with unlinked last, deterministic tie-breakers) and only then pages by 50. Counts and CSV follow the filtered result; CSV gained a Client column.
- Unchanged: amounts, period total (`useIncomeSum`), payment/fee/invoice logic, database, expected payments tab.
- No database change. If a practice grows to many thousands of rows per period, move filtering into a security-invoker RPC (needs approval).
- Tests: `src/test/incomeRegistry.test.ts` (17). Browser check on stubbed synthetic data, desktop and 390 px: screenshots in Files `fin-income-client-01/`.
