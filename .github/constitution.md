<!--
Sync Impact Report
Version change: none -> 1.0.0 (initial constitution)
Modified principles: none
Added sections: 18 Core Principles, Project Constraints, Quality Gates, Governance
Removed sections: none
Templates requiring updates: Constitution template: updated in this document; feature-spec,
  plan, and task templates: pending alignment review as the feature artifacts are prepared.
Follow-up TODO: confirm the original ratification date; no prior constitution was present.
-->
# Kapita Bank Constitution

## Migration Mode

**Mode**: UPGRADE

**Justification**: Extend the existing Kapita Bank application in place. Preserve existing
accounts, balances, transactions, API behavior, and application themes except where an approved
feature requirement explicitly changes them. Do not rebuild the application or enable real-money
settlement as part of this feature.

## Core Principles

### I. Financial Accuracy and Transaction Integrity
All monetary amounts, fees, balances, and recipient credits MUST be calculated from
authoritative backend inputs using the currency's defined precision and rounding rule. A
transaction MUST either commit all required account, allowance, fee, and ledger effects or commit
none of them. The sender debit MUST reconcile to recipient credit, fees, and any explicitly
modeled currency-clearing postings.

### II. Backend-Authoritative Business Rules
The backend MUST own fee policy, fee calculations, allowance state, currency eligibility,
exchange quotes, transaction status, and final settlement values. It MUST recalculate and
validate all values at confirmation and MUST NOT trust client-supplied fees, rates, recipient
credits, balances, allowance state, or totals.

### III. Security and Privacy by Design
Every financial endpoint MUST authenticate the caller, authorize access to each referenced
resource, validate inputs, and limit abuse. Account lookup and financial reports MUST disclose
only the minimum information required for their purpose. Secrets MUST remain outside source
control, and privileged operations MUST be enforced by backend authorization.

### IV. Requirements Traceability
Every feature requirement MUST have a unique `REQ-XXX` identifier, acceptance criteria, a
design decision or explicit unresolved status, and linked implementation and test tasks.
Unresolved policy decisions MUST be visible and MUST NOT be silently treated as approved.

### V. Test-Driven and Evidence-Based Development
Financial behavior MUST have automated tests before implementation is considered complete.
Tests MUST assert exact amounts, currency, fee breakdown, balances, statuses, and ledger effects,
not merely successful HTTP responses. Reports MUST distinguish observed evidence from
assumptions.

### VI. Atomic Transaction Processing
Related balance, transaction, allowance, idempotency, and ledger writes MUST share an atomic
database transaction when they are part of one internal financial outcome. External network
requests MUST NOT be made while holding a database transaction open.

### VII. Transaction Idempotency
State-changing financial requests MUST use an idempotency key bound to the authenticated user
and normalized request parameters. Replays with the same key and payload MUST return the
original outcome; reuse with a different payload MUST be rejected. Duplicate callbacks and
retries MUST NOT duplicate transfers, allowance consumption, or fee revenue.

### VIII. Currency-Specific Accounting
Amounts in different currencies MUST NOT be added or netted as if they were one currency.
Every account and revenue balance MUST be associated with a currency. Cross-currency activity
MUST use explicit, auditable clearing or conversion postings and a verified or clearly
development-only exchange rate.

### IX. Auditability and Reconciliation
Financial policy versions, quotes, transfer references, fee breakdowns, status transitions,
ledger postings, reversals, and administrative reads MUST be traceable. Reversals MUST use
compensating entries; historical ledger records MUST NOT be deleted or overwritten. Revenue
balances MUST reconcile to their underlying postings.

### X. Backward Compatibility
Existing user flows, API contracts, seeded and persisted data, and supported capabilities MUST
remain compatible unless a requirement explicitly authorizes a change. Breaking changes MUST
be versioned or migrated and MUST include a documented compatibility plan.

### XI. Maintainable and Reusable Architecture
Fee policy and monetary rules MUST have one backend implementation shared by quoting,
confirmation, history, and reporting. New abstractions MUST correspond to real ownership
boundaries and MUST NOT duplicate existing services or accounting mechanisms.

### XII. Accessibility and Responsive Design
New customer and administrator journeys MUST be usable on supported desktop and mobile
viewports. Controls MUST have accessible labels, keyboard operation, visible focus, meaningful
status and error announcements, and sufficient contrast.

### XIII. Preservation of Light and Dark Themes
New UI MUST use the existing theme tokens and preserve both light and dark modes. Feature
changes MUST NOT introduce hard-coded surfaces or text colors that make either theme unreadable.

### XIV. Safe Database Migrations
Schema changes MUST be additive, repeatable, and non-destructive unless an approved migration
specifically authorizes otherwise. Existing balances and transactions MUST be backed up,
validated, and reconciled before any backfill or representation change.

### XV. Mandatory Regression Testing
Changes to transfers MUST run relevant backend tests, the existing smoke/regression suite, client
lint and build, and contract checks. Authentication, account ownership, currency conversion,
transaction history, admin access, and theme behavior MUST be included in regression review.

### XVI. No Fabricated Financial Data or Outcomes
Balances, fee revenue, exchange rates, settlement statuses, reports, and receipts MUST derive
from persisted authoritative records. Synthetic values MUST be explicitly labeled as test data.
The UI MUST NOT show a successful receipt before backend confirmation.

### XVII. No Real-Money Testing
Development and automated tests MUST use synthetic accounts, isolated test databases, and
sandbox integrations. Tests MUST NOT initiate real-money movement or depend on production
financial credentials.

### XVIII. No Unauthorized Production Deployment
Feature work MUST NOT deploy to production or enable production financial flows without
explicit release authorization, reviewed migrations, required provider and settlement controls,
financial reconciliation evidence, and applicable regulatory/security approvals.

## Project Constraints

- The current application is a React/Vite client and an Express/Node.js API backed by SQLite
  (`better-sqlite3`); changes MUST follow that stack unless a separately approved architecture
  decision changes it.
- The account and conversion flows currently support USD, NGN, and GHS. Other country or
  currency data MUST NOT be treated as proof that an account currency or settlement route is
  supported.
- External outbound bank settlement is not integrated. It MUST remain unavailable until an
  approved provider, settlement lifecycle, and reconciliation path exist.
- Development exchange rates MUST be labeled and MUST remain unavailable for production
  settlement. A data-rate feed alone is not a settlement integration.
- Administrative revenue access MUST be read-only; no arbitrary wallet editing, withdrawal, or
  transfer capability is authorized by this constitution.
- Existing light/dark theme behavior and current user/admin roles MUST be preserved unless an
  approved requirement defines an extension.

## Quality Gates

### Before Implementation

1. The constitution, feature specification, architecture, implementation plan, task breakdown,
   and requirement mapping MUST exist and be mutually traceable.
2. All blocking business decisions MUST be resolved or explicitly excluded from the first
   implementation batch.
3. Fee examples, allowance-window semantics, currency eligibility, rounding, idempotency,
   reversal, and provider boundaries MUST have approved acceptance criteria.
4. The design MUST show transaction boundaries, schema migration strategy, authorization
   checks, and reconciliation evidence.

### Before Testing Sign-Off

1. Focused unit and integration tests MUST cover fee calculations, allowance expiry and
   concurrency, idempotency, transfer balances, currency eligibility, ledger balance, revenue
   authorization, and reversals.
2. The existing server regression suite, client lint, and client production build MUST pass.
3. Tests MUST run against isolated synthetic data and MUST NOT contact production settlement
   services.
4. Any skipped or blocked test MUST be reported with its reason; a success-shaped fallback is
   not acceptable.

### Before Release

1. Migration rehearsal, backup/restore procedure, data reconciliation, rollback plan, and
   post-deployment verification MUST be documented and reviewed.
2. Security and financial-integrity review MUST verify authorization, idempotency, concurrent
   spending, currency accounting, fee revenue, and reversal behavior.
3. Production exchange or external transfer capabilities MUST remain disabled until a provider,
   settlement, compliance, and reconciliation approval is recorded.
4. Production deployment MUST be explicitly authorized by the project owner. Automated branch
   deployment MUST NOT be treated as that authorization.

## Governance

This constitution governs feature specifications, design, implementation, testing, and release.
Amendments require a documented rationale, owner approval, an updated semantic version and
amendment date, and a review of affected requirements, plans, tests, and runtime documentation.

Versioning uses MAJOR for incompatible principle or governance changes, MINOR for new or
materially expanded principles, and PATCH for non-semantic clarification. Every implementation
review MUST record which principles and quality gates were checked. Any exception MUST name the
affected principle, explain the risk and mitigation, and receive explicit owner approval before
the exception is used.

**Version**: 1.0.0 | **Ratified**: TODO(confirm original adoption date) | **Last Amended**: 2026-12-10
