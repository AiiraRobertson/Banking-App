# Data Model Discovery and Proposed Additions

Discovery date: 2026-12-10

## Existing Entities

| Entity | Current fields/relationships | Feature relevance |
|---|---|---|
| `users` | Unique email, active flag, role (`user`/`admin`), nationality and timestamps | Sender/recipient identity; eligibility and authorization |
| `accounts` | Owner `user_id`, unique account number, checking/savings type, REAL balance, active flag, currency, savings maturity fields | Source and destination accounts; currency-specific customer balances |
| `transactions` | Source/destination account IDs, type, positive REAL amount, balance snapshot, unique reference, status, timestamps; additive currency, fee, destination amount, FX rate fields | Current transaction history, but not a balanced posting ledger |
| `currency_exchange_quotes` | User, source and destination account IDs, REAL source amount/fee/destination/rate, expiry and `used_at` | Existing five-minute, single-use development conversion quote |
| `wire_transfers` | Transaction, sender, external recipient/bank data, original amount, rate, converted amount, fee, total, status | Outbound wire history schema exists, but outbound execution endpoints are unavailable |
| `incoming_wire_transfers` | Recipient user/account, sender data, source amount, rate, credited/net amounts, status | Development-simulated incoming USD wire only |
| `beneficiaries` | User, account number, bank metadata, type, currency, usage data | Existing saved recipient records |
| `notifications` | User, title, message, type, read flag, optional reference | Transaction alerts; not an accounting record |

Existing schema definitions are in `server/db/schema.js`; account and transaction access is
implemented in `server/routes/accounts.js` and `server/routes/transactions.js`.

## Existing Relationships and Constraints

- `accounts.user_id` references `users.id`; account number is unique.
- `transactions.from_account_id` and `to_account_id` reference accounts; `reference_id` is unique.
- Exchange quote IDs are UUID strings; quotes are scoped to a user and have a `used_at` marker.
- Foreign keys are enabled in the shared SQLite connection.
- New user wallet rows for NGN and GHS are ensured during schema initialization; current app
  accounts are USD, NGN, or GHS.
- Existing account/transaction amounts use floating-point `REAL`; no currency decimal precision
  table, revenue account, journal, ledger posting, allowance window, reservation, or
  idempotency entity was found.

## Target Logical Entities (Proposed, Not Yet Implemented)

| Logical entity | Purpose | Important invariants |
|---|---|---|
| Fee policy version | Store approved fee rates, applicability, effective times and version | Immutable once used by a quote/transaction |
| Transfer quote | Persist user-bound normalized terms, fee breakdown, FX rate/source, destination, policy version, expiry and status | Confirmation recomputes/validates terms; expired quote cannot be confirmed |
| Idempotency record | Bind a unique key to user, canonical request hash and terminal/in-progress outcome | Same key + same request returns prior outcome; conflicting request is rejected |
| Allowance anchor/window | Represent a user's eligibility anchor and fixed 24-hour window | One user-wide allowance, no per-account/per-currency reset, no rollover |
| Allowance reservation | Hold one eligible free slot for a pending transaction in its original window | Unique reservation per transaction; success finalizes, definitive failure releases |
| Ledger account | Represent customer, revenue, FX clearing and other controlled accounts by currency | Account currency is explicit; revenue account is read-only from user/admin flows |
| Ledger journal/posting | Record immutable debit/credit postings for each transaction or reversal | Each journal balances independently within a currency; reversals append compensating entries |
| Transaction fee breakdown | Preserve principal, fee categories/rates/amounts, payer choice, currency, policy version and net amount | Values reconcile exactly to ledger entries and receipt |
| Revenue read model | Aggregate finalized ledger revenue by currency/category/status and date | Derived only from ledger entries; reconcileable and never hand-edited |
| FX rate quote metadata | Record rate source, observation time, quote expiry and approval mode | Development rates are flagged; unverified rates cannot authorize production settlement |

The names above are logical proposals, not committed table names or a claim that the existing
schema already provides a ledger. The implementation plan must select concrete schema names and
backfill behavior after approval of the remaining accounting decisions.

## Proposed Migration Boundary

1. Additive schema only for fee policy versions, quotes, idempotency, allowance state, fee
   breakdowns and ledger postings.
2. Do not rewrite or reinterpret existing transaction rows as fee revenue unless a deterministic
   backfill and reconciliation can be demonstrated.
3. Preserve existing `accounts.balance` and transaction fields as compatibility/read models
   during initial rollout; write new ledger entries atomically with new financial operations.
4. Any future migration from REAL balances to integer minor units must be a separate reviewed
   migration with before/after balance reconciliation and rollback evidence.
5. Internal transfers may be enabled first for sandbox data. External outbound and production
   cross-currency settlement remain disabled without provider and treasury approvals.
