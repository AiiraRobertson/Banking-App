# Requirements Quality Checklist

## Requirement Coverage

- [x] Requirements use unique sequential `REQ-XXX` identifiers.
- [x] The user's required REQ-001 through REQ-030 are represented.
- [x] Supplemental requirements cover versioned policy, reservation lifecycle, unavailable
  providers, privacy, positive net, callback reconciliation, account-number semantics and release
  enablement.
- [x] Every requirement has title, description/business justification, priority, preconditions,
  business rules, expected behavior, alternatives, exceptions, acceptance criteria, dependencies
  and approval status.
- [x] Confirmed requirements are separated from proposed decisions requiring approval.

## Testability

- [x] Acceptance criteria are observable and measurable.
- [x] Fee scenarios specify exact principal/fee/debit/credit relationships.
- [x] Allowance expiry, missed windows, reservations and concurrent requests are covered.
- [x] Ledger, revenue, reversal, idempotency, privacy and authorization are covered.
- [x] No criterion requires real-money movement or an unapproved provider.

## Scope and Architecture Alignment

- [x] Current architecture claims are linked to repository evidence in research and architecture
  documents.
- [x] Current USD/NGN/GHS account support is distinguished from broader country currency data.
- [x] Existing external outbound transfers remain unavailable.
- [x] Existing development FX rates are not treated as production settlement rates.
- [x] User-owned, customer, and admin boundaries are documented.

## Open Decisions

- [ ] Resolve C1: define the initial allowance eligibility anchor.
- [ ] Resolve C2: approve recipient account-number semantics for selecting another existing
  wallet.
- [ ] Resolve C3: select/approve production FX and settlement providers, currency routes, clearing
  model and reconciliation controls.
- [ ] Approve monetary rounding and per-currency minimums before production.
- [ ] Confirm revenue read permissions and report-export limits.
- [ ] Confirm partial reversal and financial retention policies.

## Constitution Alignment

- [x] Financial accuracy, server authority, privacy, idempotency, audit, atomicity and
  currency-specific accounting are represented.
- [x] Regression, accessibility, light/dark theme, migration, test and release gates are included.
- [x] No feature requirement authorizes real-money testing or production deployment without
  explicit approval.
