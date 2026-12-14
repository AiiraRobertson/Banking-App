# Architecture and Technical Design: Transfer Fees, Allowances, FX and Revenue

**Status**: Proposed; pending decisions C1–C3 and the approvals listed in the specification  
**Mode**: In-place extension of the existing Kapita Bank application  
**Evidence baseline**: [Project structure](research/project-structure.md),
[technology stack](research/tech-stack.md), [data model](research/data-model.md)

## 1. Architecture Goals and Boundaries

### Goals

- Provide one backend authority for versioned fee calculation and quote confirmation.
- Apply three free Kapita-to-Kapita transfers per user-wide fixed 24-hour period, safely under
  concurrency.
- Support sender-paid and recipient-deducted fees with exact debit/credit disclosure.
- Support eligible recipient currency selection without silently creating accounts.
- Record each finalized fee in a currency-specific, auditable ledger.
- Provide read-only authorized admin revenue reporting.
- Preserve existing account data, auth, APIs, themes and non-financial journeys.

### Non-goals for the first enabled runtime

- Real-money movement, bank-provider integration or production FX settlement.
- External bank quote/send endpoints until an approved provider and settlement lifecycle exist.
- General revenue withdrawal or balance-edit functionality.
- Backfilling all historical transactions as fee revenue without a deterministic reconciliation.
- Migrating all current account balances from `REAL` to integer minor units in one unreviewed step.

## 2. Current Architecture (Observed)

```mermaid
flowchart LR
  U["Customer / admin browser"]
  SPA["React SPA<br/>Vite + React Router"]
  API["Express 5 API<br/>routes + middleware"]
  JWT["JWT auth / role guard<br/>validation / rate limit"]
  DB[("SQLite<br/>better-sqlite3 / WAL")]
  X["/api/exchange<br/>development-only quote/convert"]
  T["/api/transactions<br/>internal same-currency transfer"]
  W["/api/wire<br/>outbound unavailable;<br/>inbound dev simulator"]
  A["/api/admin<br/>user/transaction/account aggregates"]
  Rate["liveRates.js<br/>public rate fetch + fallback;<br/>no discovered call site"]

  U --> SPA
  SPA -->|Axios / JSON / Bearer JWT| API
  API --> JWT
  JWT --> T
  JWT --> X
  JWT --> W
  JWT --> A
  T --> DB
  X --> DB
  W --> DB
  A --> DB
  Rate -. "not wired into quote routes" .-> X
```

### Observed behavior and constraints

- The main transfer route is `server/routes/transactions.js`. It performs same-currency
  transfers, charges 0.1% to the sender, and executes account changes/transaction history within
  a SQLite transaction. Account-number transfers are allowed under the existing user and
  Nigeria/Ghana route checks.
- Cross-currency transfer requests are rejected by the main transfer route. Currency conversion
  is separate: `server/routes/exchange.js` uses a five-minute quote, 0.4% fee, development
  rates, and same-user accounts only; production quotes/conversions return unavailable.
- `server/utils/liveRates.js` calls `open.er-api.com` and can fall back to local currency data,
  but no current route uses it. It is not a verified settlement provider.
- `server/routes/wire.js` returns unavailable for outbound wire quote/send. Incoming USD is a
  development-only simulation, disabled in production.
- `server/db/schema.js` stores account balances and transaction snapshots as SQLite `REAL`.
  There is no general journal, ledger posting, revenue account, allowance window, allowance
  reservation, or transfer idempotency table.
- Admin routes use `authenticate` and `authorize('admin')`; the current role model is `user` and
  `admin`. Existing admin pages do not include a revenue wallet.
- The client has a customer Transfer page, a separate Currency Conversion page, and an admin
  layout. Theme tokens are defined in `client/src/index.css`.
- Client CORS configuration currently allows `Content-Type` and `Authorization`; an
  `Idempotency-Key` header would require an explicit CORS allowlist update.

## 3. Proposed Target Component Architecture

```mermaid
flowchart TB
  subgraph Client["React client"]
    TransferUI["Transfer flow<br/>allowance + recipient + quote + confirm + receipt"]
    AdminUI["Admin Revenue Wallet<br/>read-only balances/history"]
    ClientServices["API services<br/>transfer / allowance / revenue"]
    Theme["Existing theme tokens<br/>light + dark"]
    TransferUI --> ClientServices
    AdminUI --> ClientServices
    TransferUI --> Theme
    AdminUI --> Theme
  end

  subgraph API["Express API"]
    Auth["JWT authentication<br/>role authorization / validation / rate limits"]
    AccountResolver["Recipient resolver<br/>owner + eligible existing wallets"]
    TransferRoutes["Transfer / allowance routes"]
    AdminRoutes["Admin revenue routes"]
    QuoteService["Transfer quote service"]
    FeePolicy["Versioned fee policy service"]
    Allowance["Allowance window + reservation service"]
    FX["FX provider abstraction<br/>sandbox adapter only until approved"]
    Orchestrator["Transfer orchestration"]
    Ledger["Atomic ledger / account posting service"]
    Reporting["Revenue query / reconciliation service"]
    TransferRoutes --> Auth
    AdminRoutes --> Auth
    TransferRoutes --> AccountResolver
    TransferRoutes --> QuoteService
    QuoteService --> FeePolicy
    QuoteService --> Allowance
    QuoteService --> FX
    TransferRoutes --> Orchestrator
    Orchestrator --> FeePolicy
    Orchestrator --> Allowance
    Orchestrator --> Ledger
    AdminRoutes --> Reporting
  end

  subgraph Store["SQLite persistence"]
    Existing["Existing users / accounts / transactions"]
    Policy["Versioned fee policies"]
    Quotes["Transfer and FX quotes"]
    AllowanceDB["Allowance windows / reservations"]
    Idempotency["Idempotency records"]
    Journals["Immutable journals / postings"]
    Revenue["Currency-specific revenue accounts"]
    Existing --- Policy
    Existing --- Quotes
    Existing --- AllowanceDB
    Existing --- Idempotency
    Existing --- Journals
    Journals --- Revenue
  end

  ClientServices --> Auth
  QuoteService --> Store
  Allowance --> Store
  Orchestrator --> Store
  Reporting --> Store
```

### Ownership boundaries

- **Fee policy service**: selects the immutable effective policy version and calculates each fee
  from the original principal. It is the only backend source for fee rates and formulas.
- **Allowance service**: derives current fixed windows from a persistent user anchor, tracks
  used/reserved slots and atomically reserves/releases a slot against its original window.
- **FX service**: resolves a quote from a configured provider adapter and records rate value,
  source, observation time, quote time and expiry. Development adapter is sandbox-only.
- **Transfer orchestration**: validates quote ownership/expiry, idempotency, balances,
  account/currency eligibility and savings restrictions; coordinates allowance and ledger
  writes.
- **Ledger service**: atomically writes immutable balanced postings and maintains any approved
  account-balance projection.
- **Revenue query service**: derives read-only summaries/history from ledger records, never from
  fabricated counters or UI values.
- **Frontend**: presents server quote values and confirms by quote identity; it never calculates
  authoritative charges or rates.

## 4. Fee Calculation Contract

Let:

- `P` = original transfer principal, expressed in source-currency minor units.
- `I` = internal fee: zero while a free slot is valid, otherwise `round(P × 0.03)`.
- `E` = external transfer fee: `round(P × 0.04)` only for an integrated and approved provider.
- `X` = exchange fee: zero for matching currencies; otherwise `round(P × 0.06)`.
- `F = I + E + X`, with each fee rounded independently from `P` before summation.
- `R` = verified source-to-destination exchange rate.

For a supported internal transfer, `E = 0`. The initial external path remains unavailable.

| Fee payer option | Sender debit | Amount converted | Destination amount |
|---|---:|---:|---:|
| Sender pays | `P + F` | `P` | `round(P × R)` for FX; `P` for same currency |
| Recipient pays | `P` | `P - F` | `round((P - F) × R)` for FX; `P - F` for same currency |

Rules:

1. Internal and exchange fees are calculated independently from original principal; fees are
   additive, not compounded.
2. A free internal transfer waives only `I`; cross-currency `X` remains chargeable.
3. External bank transfers do not consume allowance.
4. Reject if recipient net is not positive, is not representable in destination minor units, or
   is below an approved per-currency minimum.
5. Post fee revenue in the currency in which each fee was charged (initially source currency).
6. Use integer minor units for new financial calculations and ledger postings. The proposal is
   `ROUND_HALF_UP` for the currently supported two-decimal currencies; approval is required.
7. Keep fee policy version, rates, fee payer, all fee components and quote IDs with the
   transaction for audit.

## 5. Quote and Confirmation Flow

```mermaid
sequenceDiagram
  actor Customer
  participant UI as Transfer UI
  participant API as Express API
  participant Resolver as Recipient resolver
  participant Quote as Quote / fee services
  participant Store as SQLite
  participant Ledger as Ledger service

  Customer->>UI: Enter source, recipient account number, currency, amount, payer choice
  UI->>API: POST transfer quote
  API->>Resolver: Resolve account owner and existing eligible wallet
  Resolver->>Store: Verify active account, owner, currency and corridor
  Store-->>Resolver: Account eligibility
  API->>Quote: Calculate policy, allowance, FX and totals
  Quote->>Store: Persist user-bound quote + expiry + policy version
  Quote-->>UI: Fee breakdown, rate provenance, allowance and expiry
  Customer->>UI: Review and confirm
  UI->>API: POST existing transfer confirmation + Idempotency-Key
  API->>Store: Begin atomic transaction; bind key and request hash
  API->>Store: Revalidate quote, owner, active status, policy and current balance
  API->>Store: Reserve allowance in the quote's fixed window
  API->>Ledger: Debit/credit customer, revenue and currency-clearing postings
  Ledger->>Store: Append balanced journal; update approved balance projections
  API->>Store: Finalize transaction, allowance and idempotency outcome
  Store-->>API: Commit
  API-->>UI: Confirmed reference, amounts, status and receipt data
  UI-->>Customer: Display success receipt only after committed response
```

### Confirmation transaction boundary

One SQLite transaction MUST contain all synchronous internal transfer effects:

1. Claim the idempotency key or return the existing outcome.
2. Confirm key payload hash matches.
3. Re-read active source/destination accounts and current balances.
4. Verify quote ownership, expiry, amounts, currencies, fee-policy version and FX status.
5. Reserve/consume allowance for the exact quote window; reject or requote if availability
   changed and free pricing is no longer valid.
6. Conditionally debit sender against total sender debit; credit recipient's selected account.
7. Append per-currency ledger entries, including fee revenue and FX clearing entries.
8. Persist final transaction fee breakdown/status, mark reservation consumed and record the
   idempotent response.
9. Commit before notifications or non-critical side effects; side-effect failure must not make a
   committed transfer appear failed.

SQLite serializes writers, but correctness MUST still use database constraints, conditional
updates and atomic transactions. The implementation must test multiple independent connections
and bounded handling of `SQLITE_BUSY`; in-memory mutexes alone are not sufficient.

For a future asynchronous external provider, do not hold the transaction open during network I/O.
Persist a pending transfer, reserve funds/allowance, call the provider outside the DB transaction,
then verify callbacks and finalize or release with idempotent state transitions.

## 6. Allowance Model

### Proposed rules

- Persist one anchor per eligible user. Compute each window as a 24-hour UTC interval from that
  anchor; do not make a new period on every login or account/currency change.
- A window stores `start_at`, `end_at`, `free_limit`, and immutable identity. Each reservation
  references the original window and transaction.
- Available free slots are `max(0, free_limit - consumed - active reservations)`.
- A synchronous internal transfer reserves and finalizes its slot inside the transfer transaction.
- Pending transfers retain reservation state; definitive failure/cancel/expiry releases the
  reservation against its original window. A late outcome must not alter another window.
- Calculate the active window on read/quote/confirm. A scheduled job is not required for renewal.
- Do not automatically restore a slot for a successfully completed transaction later reversed;
  that restoration needs a separately approved policy.

### Schema proposal (logical, names subject to implementation review)

- `allowance_anchors(user_id UNIQUE, eligible_since_utc, policy_version)`
- `allowance_windows(id, user_id, start_utc, end_utc, limit, UNIQUE(user_id,start_utc))`
- `allowance_reservations(id, window_id, transaction_id UNIQUE, status, reserved_at, finalized_at)`

At confirmation, create/lock the relevant window row and reserve using a conditional update or
unique reservation strategy within the same database transaction. Never rely on client timers or
browser storage.

## 7. FX and Currency Eligibility

- Current customer account currencies are USD, NGN, GHS. The quote service must use that
  allowlist unless a separately approved account-currency change is made.
- Preserve current Nigeria/Ghana nationality and currency corridor restrictions until business
  approves an extension.
- The current `liveRates.js` is not wired into the exchange route and is not an approved rate
  contract. Use an explicit `FxRateProvider` abstraction:
  - **Development provider**: clearly labeled test rates, enabled only outside production.
  - **Production provider**: disabled until a provider is approved, rate freshness/validity is
    defined, credentials are securely configured, settlement/treasury is supported, and
    reconciliation is verified.
- A rate quote must retain source, observation timestamp, quote expiry, currencies, rate and
  policy version. Rate changes after expiry require a new review.
- Existing `/api/exchange/quote` remains for own-account conversions unless the detailed design
  approves an API unification. The fee engine is shared; do not silently change its 0.4% behavior
  to 6% before the new policy is approved and regression tests updated.
- Currency conversion across two user-owned liabilities requires explicit source and destination
  currency clearing postings; source currency value must not be directly balanced against
  destination currency value.

### Account-number semantics decision

Current account numbers identify individual account rows; a user with USD, NGN and GHS has
separate account numbers. Candidate proposal: use an entered active Kapita account number only
to resolve its owner, return that owner's eligible currency choices with a masked display, and
bind a selected existing wallet to the quote. This needs explicit approval (C2) and privacy
review. Do not treat the number as a new master customer identifier without a product decision.

## 8. Proposed Logical Data Model and Constraints

| Logical record | Required properties / constraints |
|---|---|
| `fee_policy_versions` | Immutable version, classification rates, free-slot limit, effective UTC times, status and approver/audit metadata |
| `transfer_quotes` | Unique quote ID, user, source/destination account, original amount, fee components, payer option, currency pair, FX source/rate/expiry, policy version, status and request hash |
| `idempotency_records` | Unique `(user_id, idempotency_key)`, canonical request hash, transaction/quote link, state and stored outcome |
| `allowance_anchors` / `allowance_windows` | One stable user anchor; unique user/window; UTC start/end and fixed limit |
| `allowance_reservations` | Unique transaction association, original window, pending/consumed/released status and timestamps |
| `ledger_accounts` | Account type and currency; unique currency-specific revenue and FX clearing accounts |
| `ledger_journals` | Unique transaction/reversal reference, status, policy version and UTC timestamps |
| `ledger_postings` | Journal, ledger account, currency, positive integer minor amount and debit/credit direction |
| `transaction_fee_breakdowns` | One immutable breakdown per transaction, principal, fee types/rates/amounts, payer, quote, policy version and net amounts |
| `revenue read model` | Derived query/optional materialized aggregate; never editable independently of ledger |

Database constraints should enforce uniqueness of quote/idempotency/reservation/journal
associations and foreign keys to existing users/accounts/transactions. Application logic plus
database constraints must verify journals balance per currency. Add indexes for user/window,
transaction reference, currency/date, fee category/status and idempotency lookup.

### Monetary storage transition

New authoritative fee/ledger values should use integer minor units and an explicit currency.
Existing `accounts.balance` and historical `REAL` transaction columns remain compatibility
projections during the first additive phase. A backfill or replacement requires a separately
rehearsed and reconciled migration. Do not infer revenue by multiplying legacy transaction
history by new policy rates.

## 9. Ledger and Revenue Accounting

### Same-currency internal example

For principal `P`, total fee `F`, sender-pays:

- Debit sender customer-deposit liability: `P + F`.
- Credit recipient customer-deposit liability: `P`.
- Credit fee revenue account in the same currency: `F`.

For recipient-deducted:

- Debit sender customer-deposit liability: `P`.
- Credit recipient customer-deposit liability: `P - F`.
- Credit fee revenue account: `F`.

Each same-currency journal balances. A free same-currency transfer has `F = 0` and no revenue
credit.

### Cross-currency example

Use source-currency and destination-currency clearing/settlement accounts. Balance each currency
independently; record the FX rate, converted amount, rate source and valuation metadata. Do not
add NGN to GHS/USD as one balance. The exact clearing and realized-FX accounting treatment is
pending treasury/accounting approval.

### Admin revenue access

- Add read-only endpoints protected by backend admin authorization.
- Return per-currency available, finalized, pending/unsettled, reversed/refunded balances and
  aggregates calculated from ledger postings.
- Revenue history includes reference, fee category, transfer classification, principal, rate,
  fee amounts, currency, payer choice, status, policy version and timestamps.
- Apply pagination and bounded filters. Export remains disabled until retention, data masking and
  export access policy are approved.
- No UI or API permits arbitrary balance edits, withdrawal or transfer from revenue accounts.

## 10. API Contract Proposal

These are proposed contracts; implementation should reuse and extend existing routes rather than
create duplicate financial systems.

| Method / path | Purpose | Authorization and important behavior |
|---|---|---|
| `GET /api/transactions/allowance` | Return authoritative user allowance state | Authenticated user; user ID from JWT only; current window, used/remaining/reserved, reset time |
| Existing `GET /api/accounts/lookup?account_number=...` or a narrowly scoped extension | Resolve recipient and eligible destination currency choices | Authenticated; minimal masked recipient fields; no account IDs or unrelated PII |
| `POST /api/transactions/quote` | Create user-bound transfer quote | Authenticated; accepts source account, recipient account number, destination currency, amount and payer option; returns exact fees/totals/expiry/policy version |
| Existing `POST /api/transactions/transfer` | Confirm a transfer by quote | Authenticated; requires quote ID and `Idempotency-Key`; server revalidates and commits atomically |
| Existing `GET /api/transactions` and `GET /api/transactions/:id` | User transaction history/receipt data | Existing owner scoping preserved; include persisted fee detail without exposing other users' private data |
| `GET /api/admin/revenue/balances` | Per-currency revenue summary | `authenticate` + admin role; read-only |
| `GET /api/admin/revenue/transactions` | Paginated filtered revenue history | `authenticate` + admin role; PII masked |
| `GET /api/admin/revenue/reconciliation` | Compare derived balances and postings | Admin-only; read-only; return explicit discrepancy status, not fabricated fallback |

API details requiring design review:

- `Idempotency-Key` must be allowed by CORS and have a documented key format/retention.
- Existing `GET /api/transactions/:id` uses the database transaction ID; do not silently change
  its meaning to a reference string. Decide whether to add a reference-specific route or extend
  a separate receipt endpoint.
- Quotes are non-binding and do not reserve funds. Allowance/funds reservations occur at
  confirmation; provider-pending state can reserve both.
- External endpoints remain unavailable until the provider contract is approved.

## 11. Authentication, Authorization, Privacy and Errors

- Reuse JWT authentication, account ownership checks, `express-validator`, rate limit middleware,
  request IDs and centralized error handling.
- Enforce account ownership and active status on both quote and confirmation; recheck all
  destination eligibility at commit time.
- Admin revenue routes use backend `authorize('admin')`; frontend `AdminRoute` is only a
  navigation/access convenience, not a security boundary.
- Expose masked recipient display and only eligible currency choices. Do not return address,
  email, full account inventory or internal numeric IDs to transfer clients.
- Use stable error codes for invalid recipient, unsupported currency/corridor, quote expiry,
  insufficient funds, stale allowance pricing, idempotency conflict, provider unavailable and
  ledger/reconciliation failure.
- Error responses must not claim success or disclose provider secrets, SQL details, JWT values or
  unnecessary account/customer data.
- CORS must explicitly permit any new idempotency header. Rate limits should be reviewed for
  quote and confirm endpoints without automatically retrying state-changing requests.

## 12. UI and Interaction Design

### Customer transfer

- Extend `TransferPage` to show the authoritative allowance, reset time, source account, recipient
  validation, eligible existing destination currencies and payer option.
- Use quote response values for all fee lines, exchange rate, total debit and final recipient
  amount. No frontend fee constants.
- Review screen confirms sender/recipient accounts, principal, internal/external fee, exchange
  fee, total charges, payer, sender debit, converted amount, FX rate, final credit and expiry.
- If terms expire or change, require a refreshed quote and renewed user review.
- Show FREE only for the waived internal component; never mark an exchange-fee-bearing transfer
  wholly free.
- Show success receipt only after backend confirms committed transfer.

### Admin revenue

- Add an admin navigation entry and a read-only page under existing Admin layout.
- Show separate currency cards, finalized/pending/reversed values, filtered ledger-backed history
  and reconciliation state.
- Do not add balance edit, withdrawal or transfer controls.

### Accessibility and themes

- Preserve existing light/dark theme tokens and layout patterns.
- Use labeled inputs, keyboard-operable controls, visible focus, `role=status`/`role=alert`
  feedback and responsive presentation for detailed fee rows.

## 13. Migration and Rollout Strategy

1. **Schema preparation**: additive versioned tables/columns and indexes only; migration is
   idempotent and tested against a copy of existing DB.
2. **Ledger bootstrap**: create controlled ledger accounts by currency. Do not backfill fee
   revenue from historical rows. Reconcile any opening customer-balance representation before
   enabling ledger-driven display.
3. **Policy/quote service**: seed immutable sandbox policy version; do not hardcode rates in
   route/UI.
4. **Internal transfer pilot**: enable in isolated test/sandbox with synthetic accounts only,
   using existing eligible same-currency corridors first.
5. **Customer UI and admin reporting**: enable only after backend tests and ledger reconciliation
   pass; admin is read-only.
6. **Cross-currency production**: remains disabled until C3, provider, treasury clearing,
   settlement, reconciliation and approvals are complete.
7. **External bank sends**: remain unavailable until provider status lifecycle, callbacks,
   idempotency, reversals, recipient fee support and regulatory approvals are complete.
8. **Release**: review and gate `.github/workflows/deploy.yml`; its `main` push trigger must not
   be treated as financial release approval.

Rollback must disable new quote/confirm paths first, preserve all ledger and audit records, keep
existing account projections readable, and restore the prior application without deleting
transactions or changing balances. Any migration rollback that would discard postings is
forbidden.

## 14. Test and Verification Design

- **Fee unit tests**: 3 free slots, fourth 3%, external 4% policy, 6% FX, additive fee basis,
  same-currency zero FX, both payer options, exact currency rounding and invalid net.
- **Allowance tests**: initial anchor, fixed 24-hour windows, missed windows, no rollover,
  cross-account/currency scope, reservation release, late callback and concurrent independent
  connections.
- **Transfer integration tests**: quote tampering, expiry, account ownership, unsupported
  currency, savings lock, insufficient funds, one atomic journal and user-visible receipt.
- **Idempotency tests**: identical concurrent replay, conflicting payload, duplicate callbacks
  and exactly-once revenue.
- **Ledger/revenue tests**: per-currency balance, fee posting, zero-fee transfer, payer options,
  pending/failed state, reversals, authorization, filters and reconciliation.
- **Regression**: existing `server/tests/run-tests.js`, Node built-in `node:test`, client lint and
  build, Postman collection, account ownership and existing conversion/wire-unavailable tests.
- **UI validation**: desktop/mobile, keyboard, light/dark theme, quote expiry/reconfirmation,
  pending/failed/success receipt states.
- **Release safety**: all tests use isolated SQLite test databases and synthetic balances; no
  production credentials or real-money requests.

## 15. Approval Register

| Decision | Status | Required approver/evidence |
|---|---|---|
| C1 allowance eligibility anchor | Open | Product owner selects registration, wallet provisioning, explicit enrollment or first eligible transfer |
| C2 account-number-to-multiwallet semantics | Open | Product/privacy approval of owner resolution and currency-choice disclosure |
| C3 production FX provider/routes/clearing | Open; blocks production cross-currency | Finance/treasury, provider, security and compliance approvals |
| Rounding and per-currency minimum | Proposed | Finance approves rule and exact test vectors |
| Revenue role granularity/export | Proposed | Admin/finance owner approves roles, fields, pagination/export limits |
| Partial reversal/refund and retention | Open | Finance/support/legal approve |
| Release workflow protection | Open | Repository/deployment owner reviews Azure main-branch auto-deploy trigger |
