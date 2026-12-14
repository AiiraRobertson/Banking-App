# Project Structure and Current Architecture

Discovery date: 2026-12-10  
Repository: `AiiraRobertson/Banking-App`  
Feature scope: transaction fees, internal transfer allowances, cross-currency Kapita transfers,
and currency-specific fee revenue.

## Governance and Documentation Findings

- No `AGENTS.md`, repository Copilot instruction file, constitution, formal requirements
  specification, or existing feature-specification workflow was found during discovery.
- The repository has root `README.md`, `SECURITY_REPORT.md`, deployment documentation, GitHub
  Actions workflows, and a Postman collection folder under `.github/`.
- The existing CI workflow lints and builds the client and runs server tests. The deploy workflow
  has a `main` push trigger as well as manual dispatch; this is a release-governance concern for
  the constitution's explicit-authorization gate.
- This feature uses a new, scoped directory under `.github/specs/kapita-transfer-fee-engine/`
  rather than replacing or relocating the existing documentation.

## Runtime Topology

```mermaid
flowchart LR
  Browser["Browser / React SPA"]
  API["Express API"]
  Auth["JWT authentication and role authorization"]
  DB[("SQLite / better-sqlite3")]
  FX["Development FX rate configuration"]
  RateFeed["open.er-api.com rate feed"]
  CI["GitHub Actions CI"]
  Deploy["Azure deployment workflow"]

  Browser -->|HTTPS / JSON, Bearer JWT| API
  API --> Auth
  Auth --> DB
  API --> DB
  API --> FX
  RateFeed -. "liveRates.js helper; not used by current exchange routes" .-> FX
  CI -->|lint, build, server tests| Browser
  CI --> API
  Deploy -->|main push or manual dispatch| API
  Deploy --> Browser
```

The diagram distinguishes the live-rate helper from the current quote implementation: discovery
found no call site for `server/utils/liveRates.js` in the server or client code. Current exchange
quotes instead use server-configured development rates and fail closed in production.

## Repository Domains

| Domain | Location | Observed responsibility |
|---|---|---|
| Client entry and routing | `client/src/App.jsx` | React providers, public/protected routes, customer dashboard and admin routes |
| Customer pages | `client/src/pages/` | Transfer, account, currency conversion, history, payment and profile journeys |
| Client API services | `client/src/services/` | Axios-based API requests, including transfer and exchange calls |
| Client shared UI | `client/src/components/`, `client/src/context/` | Layout, auth, notifications, theme, beneficiary selection and shared controls |
| HTTP application | `server/server.js` | Express middleware, route mounting, static frontend serving and health endpoint |
| API routes | `server/routes/` | Auth, accounts, transactions, exchange, wire, admin, funding, bill-pay and other endpoints |
| Authentication/security | `server/middleware/` | JWT authentication, role authorization, validation, request IDs, rate limiting and errors |
| Persistence | `server/db/` | SQLite connection, schema initialization and seed data |
| Business helpers | `server/utils/`, `server/services/` | Currency data, account numbering, savings locks, alerts, rate helper and email |
| Tests | `server/tests/` | Node built-in tests, standalone API smoke/regression runner, load test and result files |
| Build/deployment | `.github/workflows/`, `.azure/`, root manifests | CI, Azure deployment and application configuration |

## Current Transaction and Accounting Boundaries

- `POST /api/transactions/transfer` is the primary immediate internal transfer path. It accepts a
  source account ID and either a same-owner destination ID or a Kapita account number.
- The transfer route enforces source ownership, active destination, matching currencies, current
  Nigeria/Ghana cross-border restrictions, and savings-lock withdrawal checks.
- Successful transfers use a SQLite transaction to debit the sender, credit the recipient,
  insert a transaction row, and create notifications.
- The existing same-currency transfer fee is 0.1%, paid by the sender. The source debit includes
  principal plus fee; the recipient is credited principal.
- `POST /api/exchange/quote` and `/convert` convert between the authenticated user's own accounts
  only. They use 0.4% sender-paid fees, five-minute quotes, configured development rates, and
  are disabled in production.
- Cross-currency direct transfers are rejected by the primary transfer route. External outbound
  bank wires return `503`; they are not integrated or settled.
- The current schema stores account balances and transaction snapshots. Discovery found no
  general ledger, fee revenue account, revenue ledger, transfer idempotency store, or allowance
  reservation model.
- The admin API is protected by `authenticate` and `authorize('admin')`. Existing dashboard data
  shows user/account/transaction aggregates, not fee revenue.

## Testing and Release Workflow

- Backend unit/integration tests use Node's built-in `node:test` and `node:assert/strict`.
- `server/tests/run-tests.js` runs the API smoke, regression, and sanity scenarios against a
  running local server and writes structured test results.
- Client CI runs ESLint and `vite build`; the client package does not declare a test script or a
  dedicated component-test runner.
- CI is defined in `.github/workflows/ci.yml`. The Azure deploy workflow is
  `.github/workflows/deploy.yml`; its `main` branch trigger must be reviewed against the
  no-unauthorized-deployment principle before a financial feature can be released.
- Existing tests assume legacy fee values and transfer behavior. These assertions must be
  updated only with the approved fee policy and must continue to protect existing non-transfer
  behavior.

## Proposed Feature Boundary

The feature is an in-place extension, not a rewrite. The smallest coherent feature boundary is:

1. A shared backend financial policy/calculation layer.
2. Transfer quote/confirmation orchestration integrated with account ownership, exchange quotes,
   allowance reservations, idempotency and the existing SQLite transaction boundary.
3. Currency-specific ledger and revenue read models.
4. Customer transfer and receipt UI, plus an admin-only read-only revenue view.
5. Isolated backend, API, UI and regression tests.

Outbound external-bank transfer execution is explicitly outside the first enabled runtime
boundary because no approved settlement provider exists. Its 4% fee policy is recorded as a
confirmed business rule but cannot create a usable payment path until provider, settlement,
reversal and reconciliation controls are approved.

## Evidence Sources

- `README.md`
- `server/server.js`
- `server/db/schema.js`
- `server/db/database.js`
- `server/routes/transactions.js`
- `server/routes/exchange.js`
- `server/routes/wire.js`
- `server/routes/admin.js`
- `server/utils/currencies.js`
- `server/utils/liveRates.js`
- `client/src/App.jsx`
- `client/src/pages/TransferPage.jsx`
- `client/src/pages/CurrencyConversionPage.jsx`
- `client/src/components/layout/AdminLayout.jsx`
- `server/tests/run-tests.js`
- `server/tests/password-reset.test.js`
- `server/tests/rate-limit.test.js`
- `.github/workflows/ci.yml`
- `.github/workflows/deploy.yml`
