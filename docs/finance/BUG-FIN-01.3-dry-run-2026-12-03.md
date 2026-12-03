# BUG-FIN-01.3 — Final payment-based recovery dry run, revision 2

**Account:** Daria Surova Bénédite — `aff21011-8d71-4310-aaba-3c09aa59ba25`  
**Snapshot:** 3 December 2026, approximately 14:25 UTC.  
**Status:** Read-only. No historical recovery, invoice generation, invoice edits, customer emails or recovery for another account were executed.

## 1. Updated reconciliation

Actual positive confirmed incoming transactions are eligible. Zero-value prepaid withdrawals and internal prepaid-balance movements are excluded. Pending, draft, cancelled transaction records and non-positive corrections are not treated as new receipts. Meeting cancellation is not an exclusion.

| Classification | Payments | Payment amount | Existing coverage | Additional coverage |
|---|---:|---:|---:|---:|
| Already linked by payment ID | 68 | €5,340 | €5,340 | €0 |
| Validated unique direct historical relinks | 346 | €27,155 | €27,155 | €0 |
| Relinks validated through explicit payment allocations | 8 | €600 | €600 | €0 |
| Fully covered by multiple historical invoices | 3 | €480 | €480 | €0 |
| Two payments covered by one historical €80 invoice | 2 | €80 | €80 | €0 |
| Partially covered historical payment | 1 | €160 | €80 | €80 |
| Covered payment with ambiguous choice of historical document | 1 | €80 | €80 counted once | €0 |
| Payments needing a new full-amount invoice | 37 | €2,965 | €0 | €2,965 |
| **Total** | **466** | **€36,860** | **€33,815** | **€3,045** |

**Safe one-to-one relink proposals:** 354 payments, €27,755 (346 direct + 8 allocation-validated).

Existing coverage here includes validated historical documents that are not yet linked in the application; it is not a claim that the current pages already display those relationships. The ambiguous €80 is financially documented but its canonical relationship remains unresolved. Its two €80 candidate invoices are never counted as €160 of payment coverage.

The earlier 347 direct matches are **346 validated + 1 ambiguous**, not 347 automatically executable matches. Payment `5872bcf3-b78c-4ee3-b027-e61b2f4fc741` (€80) has two unlinked invoices for the same client/meeting/amount: `2026/06/0001` (`ee785bce-8a10-42ec-8f50-ef76da6c03e6`) and `2026/06/0002` (`9b8d7d8b-af50-4a4e-9cb6-79c2f5d1281f`). Both were issued 3 June. No new invoice is proposed; historical document/correction evidence is needed before choosing a canonical relationship. The earlier ordering-based match concealed this ambiguity.

## 2. Reassessment of all seven former exceptions

| Payment ID | Payment | Existing coverage | Required action | Additional coverage |
|---|---:|---:|---|---:|
| `b0119c29-e698-43bb-9f00-7b07b15362bc` | €160 | €160 | Relate €80 each from `2026/06/08/0001` and `2026/06/15/0005`; explicit allocations and no competing receipt for these meetings | €0 |
| `8ca59fea-f08c-4a99-a50d-14ea42f4e157` | €70 | €70 | Allocate €70 of historical `2026/07/10/0003` | €0 |
| `64291f70-8341-4539-b299-83764b7382d0` | €160 | €160 | Relate `2026/07/06/0004` + `2026/07/20/0001`, €80 each; explicit allocations, no competing receipts | €0 |
| `4ca290e0-6031-4853-b1f2-3eacb871897b` | €10 | €10 | Allocate remaining €10 of `2026/07/10/0003`; do not count that €80 invoice twice | €0 |
| `fda2d6ac-4d0b-4121-88cb-0c28f5c67244` | €160 | €160 | Relate `2026/09/04/0001` + `2026/09/14/0002`, €80 each; explicit allocations, no competing receipts | €0 |
| `81445eb4-d6b6-4794-9c29-ebf1bcec2b8c` | €160 | €80 | Relate existing `2026/09/16/0001` (€80); propose an €80 historical coverage-completion document, not a duplicate €160 invoice | €80 |
| `c3824038-6c94-4ee4-b256-839cadd3502d` | €80 | €0 | Generate €80 retained-payment/cancellation-fee invoice; cancellation does not block issuance | €80 |
| **Total** | **€800** | **€640** | | **€160** |

The €70 and €10 are two actual payments. Their old €80 invoice was issued after both receipts, for their combined amount, with no other eligible receipt for that meeting. Preserve it and record split historical coverage rather than invoice the same money again. Future €70 and €10 payments must each generate separate invoices.

The €160 partially covered payment requires no customer decision merely because it covers two meetings: the rule is to complete only the uncovered €80 after recovery approval. This is a historical correction/coverage exception, not permission for the ordinary automatic flow to invoice anything other than the full received amount.

## 3. Reassessment of the earlier 44 missing invoices

Of the previous 44 payments (€3,485), 36 (€2,885) lack coverage and 8 (€600) already have coverage through explicit allocations. Adding the formerly excluded cancelled-meeting payment (€80) gives **37 full new invoices (€2,965)**. The separate partial-coverage completion is **€80**, giving **€3,045** of additional documentation in total.

| Already-covered payment ID | Amount | Existing invoice |
|---|---:|---|
| `b62a903b-82dd-43cc-86b7-2c83108b81a9` | €70 | `2026/08/12/0001` |
| `2ea98052-a6f2-4732-ab50-0b2f9a9299aa` | €70 | `2026/08/05/0003` |
| `0bacb263-d5a8-454e-bc48-0d1579ece1f2` | €70 | `2026/09/09/0002` |
| `7e902d2f-2a36-463c-a725-7b34b728885a` | €70 | `2026/10/14/0003` |
| `617a7274-c387-47a3-952c-9535af749db3` | €80 | `2026/07/22/0002` |
| `32960e68-d59a-4b67-b5af-dbb27f16446d` | €80 | `2026/07/29/0001` |
| `0cc0dede-af22-4089-8a73-e9c2ffa9683c` | €80 | `2026/08/05/0001` |
| `5085da90-72ad-4efd-9456-acac879039fd` | €80 | `2026/09/04/0004` |

These are not excluded because another invoice exists for the meeting: each proposal uses the specific payment's explicit allocation, the same client/currency, and reserves that invoice's amount once. A different payment for the same meeting without its own coverage remains invoice-eligible.

## 4. October 2026

| Item | Payments | Amount |
|---|---:|---:|
| Confirmed receipts | 72 | €5,690 |
| Existing coverage requiring direct relinks | 61 | €4,810 |
| New full-amount invoices required | 11 | €880 |
| Unexplained financial difference | — | **€0** |

**Current uncovered October amount is €880, not €0.** After approved and verified recovery, the projected coverage is €5,690 and uncovered amount is €0. AC-13 is not yet satisfied in production. Issue dates on the 61 existing documents must remain unchanged; the 11 new documents must use the real future issuance date, retaining October payment dates separately.

## 5. Validation and unresolved records

- All 68 current payment-ID links match payment amount, client and currency. No mismatched linked payment amounts were found.
- Direct matches use meeting identity, customer identity, currency and received amount; a meeting alone is never a coverage proof. Ambiguous matches are held.
- Allocation-based matches reserve historical invoice IDs once. The shared €80 invoice is apportioned €70 + €10, never €80 + €80.
- Existing invoices for prepaid consumption are related back to the original actual receipt; no new income or invoice is proposed for allocation movements.
- Historical coverage across several invoices, or one invoice covering several receipts, cannot be represented faithfully by the existing single `invoices.income_id` link alone. A separate amount-bearing historical coverage relationship is needed; do not modify issued totals/dates/numbers to force a fit.
- One payment (€80) has an unresolved choice of historical document; preserve both documents pending evidence/correction, without issuing another invoice.
- Two existing duplicated invoice-number pairs remain: `2026/06/01/0003` and `2026/05/18/0006`. They are not renumbered; amounts are reconciled by immutable document ID rather than number alone.
- Ledger evidence supports these proposals; it cannot prove facts absent from the ledger, such as deleted historical documents before audit logging existed. Revalidate the snapshot immediately before approved execution.

## 6. Implementation and regression status — separate from recovery

**Changes in this step:** documentation and saved business rules only, respecting “first return revised dry-run results.” No application, database or issued-document changes were made. No publication.

**Existing non-writing regressions:** 36 passed across payment-date filtering, payment linkage, audit filters and tax labels. This is baseline coverage, not proof of all 15 acceptance criteria. The current legacy meeting-fallback test still passes but contradicts AC-10; it must be replaced with payment-ID-only expectations in the implementation step.

**Implementation gaps confirmed from source:**
1. `invoiceForPayment` still falls back to an arbitrary unlinked meeting invoice; remove that fallback.
2. Factures offers payment-date filtering, but defaults to issue date and reads the invoice's stored payment date rather than the linked transaction date. The shared €80 historical invoice spans two payment dates and needs allocated-amount reconciliation.
3. Payment Audit loads invoices with pagination but income and allocations without pagination; account growth can hide records.
4. The existing recovery routine handles one-to-one relinks/full invoices only. It cannot safely execute split/multiple/partial coverage or the newly discovered ambiguous match; do not run it as-is.
5. The existing ordinary issuer uses payment amount, payment-ID uniqueness, current issue date and excludes prepaid withdrawals. Retained cancelled-meeting payments are eligible. Verify all entry points, allocation descriptions, retries/concurrency, preview/PDF and printing before declaring AC-01–AC-15 complete.

**Execution boundary:** revised results require approval before historical recovery. Proposed executable scope after implementation/verification is 354 one-to-one relinks, historical coverage relationships for 6 further payments (3 multiple-document, 2 split-document, 1 partial), 37 full new invoices (€2,965), and one €80 coverage-completion document. Hold the ambiguous €80 relationship; do not send recovered documents or recover other accounts.

