# Technology Stack and Operational Constraints

Discovery date: 2026-12-10

## Confirmed Stack

| Area | Current technology | Evidence |
|---|---|---|
| Client | React, Vite, Tailwind CSS v4, React Router | `client/package.json`, `client/src/App.jsx`, `client/src/index.css` |
| Client HTTP | Axios service modules | `client/src/services/api.js` and feature service modules |
| Server | Node.js CommonJS, Express 5 | `server/package.json`, `server/server.js` |
| Validation | `express-validator` | Route request validators |
| Database | SQLite via `better-sqlite3`, WAL mode, foreign keys enabled | `server/db/database.js` |
| Authentication | JWT HS256 with bcryptjs password hashes | `server/middleware/auth.js`, `server/routes/auth.js` |
| Security middleware | Helmet, CORS, rate limiting, request context, centralized error handler | `server/server.js`, `server/middleware/` |
| Backend tests | Node built-in test runner and assertions, plus a standalone API regression runner | `server/tests/`, `server/package.json` |
| Client validation | ESLint and Vite production build | `client/package.json`, `.github/workflows/ci.yml` |
| CI | GitHub Actions on pushes and pull requests to `main` | `.github/workflows/ci.yml` |
| Deployment | Azure workflow on pushes to `main` and manual dispatch | `.github/workflows/deploy.yml` |

## Currency and Rate Support

- The account and conversion flows currently support USD, NGN, and GHS.
- `server/routes/exchange.js` explicitly allowlists those three currencies and reads server
  development rates, defaulting to `1 USD = 1,550 NGN` and `1 USD = 14.80 GHS`.
- Those exchange quotes are labeled as development test rates and are disabled when
  `NODE_ENV=production`.
- `server/utils/liveRates.js` contains a cached `open.er-api.com` fetch with fallback rates, but
  discovery found no call sites. It is not evidence of an approved settlement-grade rate source.
- `server/utils/currencies.js` contains additional country/currency data for wire-related
  functionality; that list does not mean customer accounts or account-to-account transfers
  support all of those currencies.
- No production FX provider credentials or FX settlement mechanism were identified.

## Persistence and Migration Constraints

- Schema creation and additive column upgrades occur at server startup in
  `server/db/schema.js`; there is no separate migration version table or migration runner.
- Monetary columns in `accounts`, `transactions`, exchange quotes and wire records use SQLite
  `REAL`.
- The database uses WAL and supports multiple processes, but SQLite still serializes writers.
  Correctness must rely on atomic SQL transactions, uniqueness constraints and conditional
  updates, not process-local locks.
- The rate limiter stores counters in memory. README warns that multiple application replicas
  require a shared limiter store.
- Existing account balances and transaction history must be preserved; no migration may rewrite
  balances without a tested backfill and reconciliation.

## Testing Constraints

- `server/package.json` exposes `npm test` for `node --test tests/*.test.js`.
- The standalone `server/tests/run-tests.js` is part of CI and requires an isolated, seeded local
  server. It validates balances and legacy fee assumptions.
- `client/package.json` has no `test` script; CI runs lint and build only.
- Current test dependencies do not include a browser E2E runner or component test framework.
- New financial tests should first use the existing Node test and API test patterns. Browser
  automation is a separate tooling decision, not an implicit dependency.

## Operational and Release Constraints

- API port defaults to 3001. Runtime settings include `DB_PATH`, `JWT_SECRET`, `NODE_ENV`,
  development FX rates, CORS origins, proxy hop count, and SMTP configuration.
- External outbound wires currently return an unavailable response; the inbound USD wire path
  is a development simulator disabled in production.
- The Azure deployment workflow runs on a `main` push. The project constitution therefore
  requires a manual review/gate before any feature-specific production deployment.
- No real-money provider or sandbox endpoint is part of the current code paths observed in this
  discovery.

## Design Consequences

1. Keep test-rate behavior explicitly isolated and visibly labeled.
2. Do not enable production cross-currency settlement until an approved provider, rate source,
   treasury/clearing model, and reconciliation process exist.
3. Introduce ledger and financial idempotency records additively; retain compatibility with
   existing REAL-valued balances until a separately reviewed precision migration is approved.
4. Test allowance concurrency against the database transaction model, including multiple
   independent connections/processes.
5. Treat the current Azure push deployment trigger as a release-gate concern; documentation
   cannot itself change deployment authorization.
