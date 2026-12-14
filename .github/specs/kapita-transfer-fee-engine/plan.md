# Implementation Plan: Kapita Transfer Fees, Allowances, FX and Revenue

**Date**: 2026-12-10  
**Spec**: [spec.md](./spec.md)  
**Architecture**: [architecture.md](./architecture.md)  
**Constitution**: [../../constitution.md](../../constitution.md)

## Summary

Extend the existing React/Vite + Express + SQLite application with a backend-authoritative,
versioned fee policy; user-wide 24-hour free-transfer allowance; quote/confirmation and
idempotency; an immutable per-currency ledger and revenue reporting; customer transfer/receipt
UI; and read-only admin revenue UI.

The initial implementation boundary is synthetic/sandbox internal transfers. External outbound
bank transfers and production FX settlement remain disabled until a provider, rate validity,
treasury/clearing, reconciliation, security, compliance and business approval are recorded.
Current customer currencies are USD, NGN and GHS. The direct cross-currency recipient flow and
recipient account-number semantics require the explicit decisions C2/C3 before their tasks are
unblocked.

## Technical Context

**Language/Version**: Node.js CommonJS server (CI uses Node 20; local discovery reports Node
24.11.0); React client using Vite  
**Primary Dependencies**: Express 5, better-sqlite3, express-validator, JWT/bcrypt, React,
React Router, Axios, Tailwind CSS v4  
**Storage**: SQLite with WAL and foreign keys; current balances and transaction amounts are
`REAL`; new financial records are proposed as integer minor units with currency-specific
postings  
**Testing**: Node built-in `node:test` / `node:assert`, standalone HTTP regression runner,
Playwright for browser journeys (not currently installed)  
**Target Platform**: Existing Node API and browser SPA; deployment files include Azure workflow  
**Performance Goals**: No specified throughput SLO. Financial requests must fail closed under
SQLite lock/quote/provider failures; admin history must be paginated and bounded. Numeric limits
and response-time SLOs require product/operations approval.  
**Constraints**: Preserve existing persisted data and user journeys; no production FX or external
settlement without approval; no real-money tests; account number currently identifies a wallet;
current fee and conversion implementations use 0.1% and 0.4% respectively and must only change
after approved policy tests; CI main-branch deployment trigger requires release-gate review.

## Constitution Check

| Principle / gate | Plan alignment |
|---|---|
| Financial accuracy and transaction integrity | Exact fee vectors; integer minor-unit financial postings; balanced journals |
| Backend authority | Central policy/quote/confirm service; no trusted client totals |
| Security/privacy | Owner checks at quote and commit; masked lookup; admin-only API authorization |
| Requirements traceability | All REQ IDs map to implementation plan items and evidence |
| Test-first/evidence | Unit, integration, concurrency, API, browser and regression evidence precede sign-off |
| Atomicity | Account, allowance, transaction, idempotency and ledger writes share DB transaction for synchronous transfers |
| Idempotency | User-bound key + canonical payload hash + replay/conflict tests |
| Currency accounting | Currency-specific journals/revenue; explicit FX clearing; no unlike-currency aggregation |
| Audit/reconciliation | Immutable policy/quote/ledger/reversal references and derived revenue reports |
| Backward compatibility | Additive schema; retain legacy balance/history projection; existing routes regressed |
| Maintainability | Shared financial policy and ledger services; no duplicate quote math |
| Accessibility/responsive UI | Keyboard, labels, status announcements and narrow viewport browser checks |
| Theme preservation | Verify light and dark modes on both new customer/admin pages |
| Safe migrations | Rehearsed against copied DB; no inferred historical revenue |
| Regression testing | Existing server API regression, backend tests, client lint/build and Postman suite |
| No fabricated results | Quote/revenue/receipt use persisted authoritative values; test data labeled |
| No real-money testing | Isolated SQLite and deterministic test FX provider; no production credentials |
| No unauthorized deployment | Explicit release gate; review Azure push deployment before enablement |

**Gate result**: Ready for design review; not ready for implementation until C1–C3 and the
precision/minimum decisions in the spec are resolved or explicitly scoped out. External and
production FX tasks remain blocked regardless of internal-transfer readiness.

## Applied Guidelines

This is an in-place financial feature addition, not a framework migration. No framework
transformation guideline applies. Follow the existing Express route, SQLite, React service,
theme-token and Node test conventions described in the research and architecture artifacts.

## Implementation Steps

### Phase 1 — Setup and Decision Gate

#### P1.1 — Approve blocking product and accounting decisions

- **Requirements**: REQ-001, REQ-007, REQ-008, REQ-028, REQ-029, REQ-033, REQ-035, REQ-037, REQ-038
- **Design inputs**: [spec clarification register](./spec.md#clarifications-and-proposed-decisions),
  [architecture approval register](./architecture.md#15-approval-register)
- **Description**: Record owner-approved allowance anchor, recipient account-number semantics,
  allowed currency corridors, production FX/provider scope, rounding/minimums, role access,
  reversal/refund boundaries and release gate. Until approval, implement only the expressly
  unblocked sandbox same-currency slice.

### Phase 2 — Foundational Data and Test Infrastructure

#### P2.1 — Additive financial schema and migration controls

- **Requirements**: REQ-016, REQ-017, REQ-021, REQ-022, REQ-024, REQ-025, REQ-031, REQ-032, REQ-036
- **Design inputs**: [data model](./research/data-model.md), [architecture data model](./architecture.md#8-proposed-logical-data-model-and-constraints)
- **Description**: Add versioned fee-policy, quote, idempotency, allowance, reservation, ledger,
  posting and fee-breakdown tables/columns with keys, indexes and UTC timestamps. Preserve
  current balances/history. Add migration versioning/verification consistent with the existing
  startup migration style; do not infer historical fee revenue.

#### P2.2 — Establish exact money and currency policy primitives

- **Requirements**: REQ-004, REQ-009, REQ-028, REQ-031, REQ-035
- **Design inputs**: [fee contract](./architecture.md#4-fee-calculation-contract), [currency
  constraints](./research/tech-stack.md#currency-and-rate-support)
- **Description**: Implement and test integer minor-unit conversion, per-currency precision,
  approved rounding, fee calculation from original principal, additive totals and recipient
  minimum checks. Keep policy data centralized and versioned.

#### P2.3 — Build isolated backend test foundation

- **Requirements**: REQ-014, REQ-021, REQ-022, REQ-025
- **Design inputs**: [Testing Strategy](#testing-strategy)
- **Description**: Add a test database lifecycle, synthetic fixtures, auth helpers and a
  random-port API harness. Ensure DB path is configured before database modules load and tests
  clean up their temporary data. Support multiple connections to one SQLite file for race tests.

### Phase 3 — User Stories 1 and 3: Internal Transfers and Free Allowance (P1)

#### P3.1 — Implement fee policy and fee quote calculation

- **Requirements**: REQ-002, REQ-003, REQ-004, REQ-005, REQ-006, REQ-009, REQ-028, REQ-031, REQ-035
- **Design inputs**: [fee contract](./architecture.md#4-fee-calculation-contract)
- **Description**: Implement one backend calculator that returns fee components, payer totals,
  net recipient amount, currency precision and applied policy version. Do not copy fee rates to
  routes or frontend.

#### P3.2 — Implement persistent allowance windows and reservation lifecycle

- **Requirements**: REQ-001, REQ-011, REQ-012, REQ-013, REQ-014, REQ-032
- **Design inputs**: [Allowance Model](./architecture.md#6-allowance-model)
- **Description**: Compute fixed UTC windows from the approved stable anchor; return allowance
  state; reserve/finalize/release user-wide slots atomically; retain original-window references
  for pending outcomes. No client-side reset or scheduled job dependency.

#### P3.3 — Implement transfer quote and atomic confirmation

- **Requirements**: REQ-001, REQ-002, REQ-005, REQ-006, REQ-009, REQ-015, REQ-016, REQ-021,
  REQ-022, REQ-024, REQ-027, REQ-030, REQ-031, REQ-032
- **Design inputs**: [quote and confirmation flow](./architecture.md#5-quote-and-confirmation-flow),
  [API proposal](./architecture.md#10-api-contract-proposal)
- **Description**: Extend existing transfer paths to confirm only server-issued quotes. Bind
  idempotency to authenticated user and canonical payload. In one SQLite transaction, revalidate
  account ownership, quote, balance, policy and allowance; post balances, transaction, fee
  breakdown, allowance result and ledger; return the persisted outcome.

#### P3.4 — Verify same-currency internal transfer and allowance API

- **Requirements**: REQ-001, REQ-002, REQ-005, REQ-006, REQ-011, REQ-012, REQ-013, REQ-014,
  REQ-015, REQ-021, REQ-022, REQ-027, REQ-032
- **Design inputs**: User Story 1 and User Story 3 acceptance scenarios in [spec](./spec.md)
- **Description**: Add Node tests for first three free transfers, fourth transfer, both fee payer
  options, fee/revenue zero case, insufficient funds, failed transaction, multi-account sharing,
  allowance endpoint and concurrent final-slot competition.

### Phase 4 — User Story 2: Recipient and Multi-Currency Transfers (P1)

#### P4.1 — Implement privacy-preserving recipient and wallet resolver

- **Requirements**: REQ-007, REQ-008, REQ-034, REQ-037
- **Design inputs**: [account-number semantics decision](./architecture.md#account-number-semantics-decision)
- **Description**: After C2 approval, resolve account number to owner, expose only approved masked
  fields and eligible existing currency choices, and bind one exact active recipient wallet to
  the quote. Reject unknown, inactive, unauthorized or absent currency accounts.

#### P4.2 — Implement FX provider abstraction and quote verification

- **Requirements**: REQ-004, REQ-008, REQ-009, REQ-029, REQ-033
- **Design inputs**: [FX and currency eligibility](./architecture.md#7-fx-and-currency-eligibility)
- **Description**: Introduce deterministic development-only and provider interfaces. Preserve
  production fail-closed behavior until C3. Record rate source, time, expiry and policy version;
  enforce a refreshed user review after expiry.

#### P4.3 — Implement recipient cross-currency orchestration and clearing

- **Requirements**: REQ-004, REQ-005, REQ-006, REQ-007, REQ-008, REQ-022, REQ-027, REQ-028,
  REQ-029, REQ-035
- **Design inputs**: [FX and currency eligibility](./architecture.md#7-fx-and-currency-eligibility),
  [ledger accounting](./architecture.md#9-ledger-and-revenue-accounting)
- **Description**: After C2/C3 and treasury approval, extend quote/confirm for allowed existing
  recipient wallets. Use independently balanced currency postings and strict source/destination
  eligibility. Keep this task sandbox-only until production provider and clearing approvals.

#### P4.4 — Verify recipient, FX and cross-currency behavior

- **Requirements**: REQ-004, REQ-007, REQ-008, REQ-009, REQ-021, REQ-022, REQ-028, REQ-029,
  REQ-033, REQ-034, REQ-035, REQ-037
- **Design inputs**: User Story 2 acceptance scenarios in [spec](./spec.md)
- **Description**: Test recipient ownership, account-number and currency mapping, missing wallet,
  wrong corridor, no implicit account creation, exact rates/fees, quote expiry, stale quote,
  development-only rate rejection in production, currency rounding and balanced clearing.

### Phase 5 — User Stories 1 and 4: Customer Transfer UI and Receipt (P1)

#### P5.1 — Implement quote-driven customer transfer and allowance UI

- **Requirements**: REQ-001, REQ-005, REQ-006, REQ-007, REQ-008, REQ-010, REQ-011, REQ-012,
  REQ-013, REQ-026, REQ-035, REQ-037
- **Design inputs**: [UI design](./architecture.md#12-ui-and-interaction-design)
- **Description**: Extend `TransferPage` and client services for allowance display, recipient
  validation, destination selection, payer choice, quote details, expiry and confirmation.
  Remove client fee constants as sources of truth; display only backend values.

#### P5.2 — Implement confirmed receipt and history detail

- **Requirements**: REQ-010, REQ-024, REQ-025, REQ-026, REQ-030
- **Design inputs**: [receipt requirements](./spec.md#user-story-4--review-an-auditable-fee-receipt-priority-p1)
- **Description**: Show successful receipt only after commit; include reference, status, principal,
  fee categories, payer choice, debit, final credit, rate and currencies. Preserve existing
  transaction history and reversal visibility.

#### P5.3 — Verify transfer UI behavior and accessibility

- **Requirements**: REQ-010, REQ-026, REQ-030, REQ-035
- **Design inputs**: User Stories 1, 2 and 4; [Testing Strategy](#testing-strategy)
- **Description**: Add Playwright multi-step journeys for quote/review/confirm/receipt, expired
  quote, insufficient funds, failed response, payer options and free-fee disclosure. Check
  keyboard, mobile, desktop and light/dark mode.

### Phase 6 — User Story 5: Admin Revenue Wallet (P2)

#### P6.1 — Implement ledger-backed revenue queries and API

- **Requirements**: REQ-015, REQ-016, REQ-017, REQ-018, REQ-019, REQ-020, REQ-022, REQ-024,
  REQ-034
- **Design inputs**: [revenue access](./architecture.md#9-ledger-and-revenue-accounting),
  [API proposal](./architecture.md#10-api-contract-proposal)
- **Description**: Add admin-only, read-only per-currency balances, bounded filtered history,
  pagination and reconciliation summaries derived from ledger entries. Mask customer details;
  do not implement export until approved.

#### P6.2 — Implement admin revenue dashboard

- **Requirements**: REQ-017, REQ-018, REQ-019, REQ-020, REQ-026
- **Design inputs**: [UI design](./architecture.md#12-ui-and-interaction-design)
- **Description**: Add a revenue navigation item and responsive dashboard with currency-specific
  finalized/pending/reversed/refunded totals and history; no edit/withdraw controls.

#### P6.3 — Verify admin revenue access and reconciliation

- **Requirements**: REQ-016, REQ-017, REQ-018, REQ-019, REQ-020, REQ-022, REQ-024, REQ-034
- **Design inputs**: User Story 5 acceptance scenarios in [spec](./spec.md)
- **Description**: Test admin success, non-admin denial, filters/pagination, empty states, PII
  masking, currency separation and ledger-to-report reconciliation.

### Phase 7 — User Story 5: Failures, Reversals and Reconciliation (P1)

#### P7.1 — Implement transaction state, reversal and fee refund controls

- **Requirements**: REQ-015, REQ-016, REQ-021, REQ-023, REQ-024, REQ-032, REQ-036
- **Design inputs**: [confirmation transaction boundary](./architecture.md#confirmation-transaction-boundary),
  [reversal rules](./spec.md#req-023--reversals-and-fee-refunds)
- **Description**: Implement idempotent status changes and compensating journals for supported
  sandbox reversals. Keep pending/ambiguous states explicit. Do not auto-restore free allowance
  on successful reversal.

#### P7.2 — Implement reconciliation checks and operational evidence

- **Requirements**: REQ-016, REQ-017, REQ-022, REQ-023, REQ-024, REQ-036
- **Design inputs**: [ledger and revenue accounting](./architecture.md#9-ledger-and-revenue-accounting)
- **Description**: Reconcile account balance projections, journal postings, fee revenue and
  reversal entries per currency; surface discrepancy records and never repair by overwriting
  historical postings.

### Phase 8 — Cross-Cutting Regression, Security and Release Readiness

#### P8.1 — Update regression tests and API collection

- **Requirements**: REQ-003, REQ-025, REQ-026, REQ-027, REQ-028, REQ-029, REQ-030, REQ-033
- **Design inputs**: [testing strategy](#testing-strategy), existing
  `server/tests/run-tests.js` and Postman collection
- **Description**: Update stale 0.1%/0.4% expectations only after policy approval; add transfer,
  allowance, quote, revenue, unavailable-provider and regression cases. Preserve authentication,
  account, bill-payee, incoming wire and admin regression coverage.

#### P8.2 — Enforce CI and release gates

- **Requirements**: REQ-025, REQ-033, REQ-038
- **Design inputs**: `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`,
  [constitution quality gates](../../constitution.md#quality-gates)
- **Description**: Ensure CI runs backend tests, standalone API regression, client lint/build and
  browser suite. Review Azure `main` auto-deploy and require explicit protected-environment
  approval before production financial capability or deployment.

#### P8.3 — Complete security, finance and compatibility review

- **Requirements**: REQ-008, REQ-009, REQ-014, REQ-015, REQ-020, REQ-021, REQ-022, REQ-023,
  REQ-024, REQ-025, REQ-033, REQ-038
- **Design inputs**: constitution, architecture approval register, all linked test evidence
- **Description**: Review authorization, leakage, fee invariants, race safety, ledger balancing,
  idempotency, migration/recovery, reversal, no real-money path and explicit deployment approval.

## Project Structure

```text
server/
  config/
    feePolicy.js or versioned DB policy loader
  services/
    feeCalculation.js
    allowanceService.js
    transferQuoteService.js
    transferOrchestration.js
    fxRateProvider.js
    ledgerService.js
    revenueService.js
    idempotencyService.js
  routes/
    transactions.js        # extend existing quote/allowance/confirm/history routes
    admin.js               # add protected revenue query routes or narrowly split router
  db/
    schema.js              # additive schema/migration integration
  tests/
    financial/              # isolated unit and DB/API tests
    transfer-flow.test.js
    allowance-concurrency.test.js
    revenue-reconciliation.test.js
client/src/
  pages/
    TransferPage.jsx       # extend quote-driven customer flow
    admin/RevenuePage.jsx  # new read-only admin view
  services/
    transactionService.js  # quote, allowance and idempotent confirmation
    adminService.js        # revenue reads
  components/
    transfer/              # quote breakdown and allowance UI if shared
```

Final filenames and whether a separate admin router is warranted are implementation decisions;
the architecture must remain modular without duplicating existing financial route behavior.

## Task Breakdown

Tasks are ordered by dependency phase. Approval-dependent tasks MUST remain blocked until the
referenced decisions are recorded in the specification; production FX and external settlement
remain blocked until separate provider and finance approvals.

### Phase 1 — Setup and Decision Gate

- [ ] T001 [Plan:1.1] Record owner decisions for C1–C3, rounding, minimums, roles and release in `.github/specs/kapita-transfer-fee-engine/spec.md` and `architecture.md`

### Phase 2 — Foundational Data and Test Infrastructure

- [ ] T002 [Plan:2.1] Add additive policy, quote, allowance, reservation, idempotency, ledger and fee-breakdown schema in `server/db/schema.js`
- [ ] T003 [Plan:2.1] Add schema migration tests preserving existing users, accounts, balances and transaction history in `server/tests/financial/schema.test.js`
- [ ] T004 [Plan:2.1] Define currency-specific ledger account, journal and posting constraints in `server/services/ledgerService.js` and `server/db/schema.js`
- [ ] T005 [Plan:2.2] Implement integer minor-unit arithmetic and currency precision rules in `server/utils/money.js` and test in `server/tests/financial/money.test.js`
- [ ] T006 [Plan:2.3] Create isolated SQLite fixtures, auth helpers, controllable clock and random-port API setup in `server/tests/financial/testHelpers.js`

### Phase 3 — User Story 1: Internal Transfers and Free Allowance

- [ ] T007 [US1] [Plan:3.1] Implement versioned internal/external/FX fee calculation in `server/services/feeCalculation.js` and cover rate vectors in `server/tests/financial/feeCalculation.test.js`
- [ ] T008 [US3] [Plan:3.2] Implement anchored UTC allowance windows and allowance-state retrieval in `server/services/allowanceService.js`
- [ ] T009 [US3] [Plan:3.2] Implement atomic allowance reservation, finalization and release tied to original window in `server/services/allowanceService.js`
- [ ] T010 [US1] [Plan:3.3] Implement user-bound transfer quote persistence and verification in `server/services/transferQuoteService.js`
- [ ] T011 [US1] [Plan:3.3] Implement idempotent transfer confirmation and atomic ledger/account writes in `server/services/transferOrchestration.js` and `server/routes/transactions.js`
- [ ] T012 [US1] [Plan:3.4] Add fee payer, insufficient-funds and failure API tests in `server/tests/financial/transfer-flow.test.js`
- [ ] T013 [US3] [Plan:3.4] Add multi-connection allowance race, expiry, missed-window and late-reservation tests in `server/tests/financial/allowance-concurrency.test.js`

### Phase 4 — User Story 2: Recipient and Multi-Currency Transfers

- [ ] T014 [US2] [Plan:4.1] Implement approved owner resolution and existing destination-wallet filtering in `server/services/recipientResolver.js` and `server/routes/accounts.js`
- [ ] T015 [US2] [Plan:4.2] Add FX provider interface with deterministic test adapter and production fail-closed behavior in `server/services/fxRateProvider.js`
- [ ] T016 [US2] [Plan:4.3] Implement approved cross-currency quote, recipient deduction and per-currency clearing postings in `server/services/transferOrchestration.js` and `server/services/ledgerService.js`
- [ ] T017 [US2] [Plan:4.4] Add recipient privacy, currency eligibility, quote expiry and FX clearing tests in `server/tests/financial/multicurrency.test.js`

### Phase 5 — User Stories 1 and 4: Customer Transfer UI and Receipt

- [ ] T018 [US1] [Plan:5.1] Add allowance, recipient currency and fee-payer controls to `client/src/pages/TransferPage.jsx`
- [ ] T019 [US1] [Plan:5.1] Add quote, allowance and idempotent confirmation methods to `client/src/services/transactionService.js`
- [ ] T020 [US4] [Plan:5.2] Render confirmed fee breakdown and receipt from persisted server response in `client/src/pages/TransferPage.jsx` and `client/src/pages/TransactionHistoryPage.jsx`
- [ ] T021 [US1] [Plan:5.3] Add Playwright to `client/package.json`, configure browser tests and cover review, confirmation, expired-quote and theme journeys in `client/e2e/transfer.spec.js`

### Phase 6 — User Story 5: Admin Revenue Wallet

- [ ] T022 [US5] [Plan:6.1] Add admin-only currency balance, paginated history and reconciliation APIs in `server/routes/admin.js` and `server/services/revenueService.js`
- [ ] T023 [US5] [Plan:6.2] Add read-only revenue dashboard and navigation in `client/src/pages/admin/RevenuePage.jsx`, `client/src/App.jsx` and `client/src/components/layout/AdminLayout.jsx`
- [ ] T024 [US5] [Plan:6.3] Add admin authorization, filters, PII masking and currency reconciliation tests in `server/tests/financial/revenue.test.js`

### Phase 7 — User Story 5: Failures, Reversals and Reconciliation

- [ ] T025 [US5] [Plan:7.1] Implement idempotent status transitions and compensating fee-refund postings in `server/services/transferOrchestration.js` and `server/services/ledgerService.js`
- [ ] T026 [US5] [Plan:7.2] Add per-currency reconciliation checks and reversal/duplicate-callback tests in `server/services/revenueService.js` and `server/tests/financial/reconciliation.test.js`

### Phase 8 — Cross-Cutting Regression, Security and Release Readiness

- [ ] T027 [Plan:8.1] Update stale fee expectations and add transfer business scenarios to `server/tests/run-tests.js` and `Kapita_Security_Tests.postman_collection.json`
- [ ] T028 [Plan:8.2] Wire financial API, browser and release-approval checks into `.github/workflows/ci.yml` and `.github/workflows/deploy.yml`
- [ ] T029 [Plan:8.3] Complete security, ledger, data-migration and no-real-money release review in `.github/specs/kapita-transfer-fee-engine/requirements-checklist.md`

## Testing Strategy

### App Type

Mixed application: Express JSON API plus React SPA with client-side routing.

### Critical User Journeys

1. Login → retrieve allowance → quote a same-currency transfer → review exact terms → confirm →
   read back balances/history/receipt.
2. Consume three free slots across multiple accounts → quote fourth transfer → confirm with 3%
   internal fee.
3. Resolve recipient → select an existing allowed currency account → quote cross-currency
   sandbox transfer → confirm/reject expired quote → verify per-currency postings.
4. Replay identical idempotency key and submit conflicting payload → exactly-once result and
   conflict rejection.
5. Admin views filtered revenue and reconciliation; ordinary user receives 403.
6. Failed/pending/reversed transfer → reservation and fee/revenue status reconcile without
   duplicate posting.

### Primary Validation Stack

- **Unit**: Node `node:test` + `node:assert/strict` for monetary and state calculation.
- **Database/integration**: real `better-sqlite3` against a temporary SQLite file, using the same
  schema and foreign-key/WAL configuration. No Docker container is needed because SQLite is the
  actual production storage engine.
- **API**: Express application bound to a random local port; Node `fetch` or existing API runner;
  synthetic JWT identities and isolated fixtures.
- **Browser**: Playwright against the running client and test API. Playwright is not currently
  installed; add it to the client test toolchain only when implementation starts, and run in CI.
- **External FX/provider**: deterministic local test adapter with recorded fixtures. No outbound
  provider requests or production credentials in test runs.
- **Startup**: server `/health`, client Vite server readiness and browser smoke navigation.

### Fallback Matrix

| Capability | Primary | Fallback | Current discovery state / gap |
|---|---|---|---|
| Database/infrastructure | Real SQLite file via `better-sqlite3` | In-memory SQLite only for isolated unit tests | Docker daemon unavailable on this workstation, but Docker is not required for actual SQLite engine. In-memory fallback loses file/WAL/lock realism and cannot replace multi-connection file tests. |
| API integration | Express + real temporary SQLite + Node fetch | None for financial integration tests | Keep financial SQL/transactions real; do not replace with mocks. |
| Browser | Playwright headless Chromium | No routine fallback; if installation fails, document the exact error and escalate before sign-off | Node 24.11.0 available; Playwright package is not installed. Browser rendering cannot be claimed verified until Playwright runs. |
| FX / provider | Deterministic local provider adapter | Local fixture/error adapter | Never contact external public/production rates in automated tests. |

### Environment Requirements

- Node.js, npm, installed server/client dependencies, and isolated temporary DB directory.
- Chromium and Playwright after implementation adds the test dependency; no Docker daemon for the
  primary SQLite test tier.
- No SMTP, bank, FX, card or production provider credentials. Network calls to external
  financial providers are prohibited in tests.
- CI Node version is currently 20; use the supported CI version for deterministic execution.

### Test Data Strategy

- Create a unique temp directory and `DB_PATH` per integration test file/process before requiring
  the database module.
- Seed synthetic users/accounts with deterministic currency/ownership fixtures and unique
  idempotency keys; do not rely on the developer's `bank.db`.
- Use controllable UTC clock values for window/expiry tests.
- For concurrency, use separate SQLite connections/processes to the same test DB and unique
  barriers; assert journals, balances, allowance state and idempotency results after all workers
  complete.
- Close DB/server handles and remove only each test's exact temp directory during teardown.

### Test Infrastructure and External Dependency Strategy

- **SQLite**: real `better-sqlite3`, temporary file, foreign keys/WAL on; not mocked for
  integration or race tests.
- **FX provider**: interface plus deterministic test provider; assert quote version/freshness;
  no public internet dependency.
- **Email/alerts**: stub or capture notification side effects; never send customer or real email
  during transfer tests.
- **Client/API**: run local Express and Vite servers; use Playwright browser to exercise the
  complete user-visible flow.
- **Test base/helpers**: shared DB fixture, auth token helper, random-port server, synthetic
  account factory, controllable clock, response and ledger assertion helpers. Keep one fixture
  owner and reset state per test.
- **Per-module startup skeletons**: financial services have isolated unit tests; API tests start
  the real Express app and verify health/auth; Playwright tests verify UI route, quote, confirm,
  receipt and admin route.
- **Execution rule**: every implementation task runs its targeted tests and reports pass/fail/
  skip counts; failures block task completion. Full integration and browser tiers run before
  sign-off.

### Legacy Test Assets

- `server/tests/run-tests.js`: discovered API smoke/regression/sanity suite; reuse with approved
  expectation updates and preserve unrelated coverage.
- `server/tests/password-reset.test.js` and `server/tests/rate-limit.test.js`: discovered
  `node:test` suites; keep unchanged unless regressions require an explicit fix.
- `Kapita_Security_Tests.postman_collection.json`: existing security/regression requests; extend
  transfer contract cases without replacing existing collection behavior.
- No existing Playwright suite discovered. No framework migration is occurring; no legacy
  browser suite requires rewrite.

### Acceptance and Review Expectations

- Unit and DB/API test commands exit 0; record exact commands and pass/fail/skip counts.
- Concurrency, idempotency, fee formulas and ledger invariants are asserted, not inferred from
  HTTP 200.
- Existing backend regression passes; client lint/build pass; Playwright critical journeys pass.
- New and historical balances are reconciled; reports equal ledger entries per currency.
- Reviewer verifies C1–C3 approvals or confirms blocked scope, no real-money calls, no production
  FX fallback, protected admin endpoints and no unapproved deployment.

## Complexity Tracking

No constitution exceptions are approved. The ledger, quote, allowance and idempotency layers are
required by the financial integrity and concurrency requirements; they are not optional
abstraction for convenience. Any attempt to ship without these controls requires an explicit
constitution amendment and owner approval.

## Requirement Mapping

| REQ ID | Description | Plan Items | Implementation Evidence |
|---|---|---|---|
| REQ-001 | Three free internal transfers | P3.2, P3.3, P3.4, P5.1 | Allowance service, confirmation route, tests and allowance UI |
| REQ-002 | 3% internal fee after allowance | P3.1, P3.3, P3.4 | Fee policy/calculator, transaction breakdown and exact tests |
| REQ-003 | 4% external fee | P3.1, P8.1 | Versioned policy; unavailable outbound flow until provider approved |
| REQ-004 | 6% currency exchange fee | P2.2, P3.1, P4.2, P4.3, P4.4 | Fee calculator, quote record and FX tests |
| REQ-005 | Sender pays charges | P3.1, P3.3, P3.4, P5.1 | Quote debit and receipt assertions |
| REQ-006 | Recipient-deducted charges | P3.1, P3.3, P3.4, P5.1 | Net amount calculator and no-recipient-debit ledger tests |
| REQ-007 | Account-number multi-currency transfers | P1.1, P4.1, P4.3, P4.4, P5.1 | Recipient resolver, bound quote and multi-currency UI |
| REQ-008 | Recipient/currency eligibility | P1.1, P4.1, P4.2, P4.3, P4.4 | Owner-scoped resolver and rejection tests |
| REQ-009 | Backend-authoritative calculations | P2.2, P3.1, P3.3, P4.2 | Fee service and quote tamper tests |
| REQ-010 | Pre-confirmation fee breakdown | P5.1, P5.3 | Quote/review UI and browser assertions |
| REQ-011 | Expire allowance after 24 hours | P3.2, P3.4, P5.1 | UTC window service and expiry tests |
| REQ-012 | Renew allowance every 24 hours | P3.2, P3.4, P5.1 | Window calculation and missed-window tests |
| REQ-013 | No rollover | P3.2, P3.4 | Window boundary tests |
| REQ-014 | Prevent concurrent double use | P2.3, P3.2, P3.4, P8.3 | DB-atomic reservation and multi-connection race tests |
| REQ-015 | No finalized revenue for failure | P3.3, P3.4, P7.1 | Transaction state and failed/pending revenue tests |
| REQ-016 | Credit fees to revenue | P2.1, P3.3, P6.1, P6.3 | Ledger postings and fee revenue tests |
| REQ-017 | Separate revenue by currency | P2.1, P6.1, P6.2, P6.3 | Currency ledger accounts and dashboard assertions |
| REQ-018 | Admin revenue dashboard | P6.1, P6.2, P6.3 | Admin API, page and browser/API tests |
| REQ-019 | Revenue transaction history | P6.1, P6.2, P6.3 | Filtered paginated history and reconciliation tests |
| REQ-020 | Admin-only revenue access | P6.1, P6.3, P8.3 | Server role guard and non-admin denial tests |
| REQ-021 | Idempotent transfer and fee | P2.1, P2.3, P3.3, P3.4, P7.1 | Unique idempotency record, payload conflict and replay tests |
| REQ-022 | Balanced currency-specific ledger | P2.1, P3.3, P4.3, P6.3, P7.2 | Ledger service, balance invariants and reconciliation |
| REQ-023 | Reversal and fee refund accounting | P7.1, P7.2 | Compensating journal/refund tests |
| REQ-024 | Audit trail | P2.1, P3.3, P6.1, P7.1, P7.2 | Immutable quote/policy/posting references and trace tests |
| REQ-025 | Preserve existing functionality | P2.1, P8.1, P8.2, P8.3 | Additive migration and existing regression suite |
| REQ-026 | Preserve light/dark modes | P5.1, P5.3, P6.2 | Theme and responsive browser tests |
| REQ-027 | Validate total funds | P3.3, P3.4, P4.3 | Conditional debit and race/insufficient balance tests |
| REQ-028 | Precision and rounding | P1.1, P2.2, P3.1, P4.4 | Minor-unit utilities and per-currency vectors |
| REQ-029 | Verified time-limited FX quote | P1.1, P4.2, P4.3, P4.4 | Provider abstraction, expiry and production fail-closed tests |
| REQ-030 | Accurate receipt | P3.3, P5.2, P5.3 | Persisted receipt contract and browser verification |
| REQ-031 | Central versioned policy | P2.1, P2.2, P3.1, P3.3 | Immutable policy store and policy-version tests |
| REQ-032 | Allowance reservation lifecycle | P2.1, P3.2, P3.3, P7.1 | Reservation state and late callback/window tests |
| REQ-033 | External settlement disabled until supported | P1.1, P4.2, P8.1, P8.2 | 503/unavailable regression and production feature gate |
| REQ-034 | Minimize personal data | P4.1, P4.4, P6.1, P6.3 | Field projection and privacy assertions |
| REQ-035 | Positive recipient net | P2.2, P3.1, P4.3, P4.4 | Minimum and round-to-zero rejection tests |
| REQ-036 | Provider status/callback reconciliation | P2.1, P7.1, P7.2 | Idempotent future-provider state machine tests |
| REQ-037 | Resolve account-number semantics | P1.1, P4.1, P4.4, P5.1 | Approved resolver contract and multi-wallet tests |
| REQ-038 | Controlled release | P1.1, P8.2, P8.3 | Protected deployment approval and final release checklist |
