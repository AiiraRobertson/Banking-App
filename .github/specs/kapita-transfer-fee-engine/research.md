# Open Business and Technical Decisions

**Status**: Unresolved; this document records decision requests and does not approve proposed
defaults. See the [specification](./spec.md#clarifications-and-proposed-decisions) and
[architecture approval register](./architecture.md#15-approval-register).

## Blocking Decisions

| ID | Decision required | Evidence and impact | Proposed option (not approved) | Owner status |
|---|---|---|---|---|
| C1 | Define when a user's first 24-hour allowance window begins. | The requirement sets a 24-hour period but does not choose between account registration, wallet provisioning, explicit enrollment, or first eligible transfer. This affects eligibility and reset timing. | Anchor to the first successful user eligibility event; derive fixed UTC windows thereafter. | Pending business approval |
| C2 | Define how an account number identifies a recipient with multiple currency wallets. | Current account numbers identify individual wallet rows. A lookup-and-select flow differs from requiring an exact destination wallet number or adding a customer-level identifier. | Resolve the entered active account to its owner, then show only that owner's existing eligible destination wallets with minimal masked information. | Pending product/business approval |
| C3 | Approve production FX provider, route matrix, and clearing/settlement model. | Existing conversion rates are development-only; the public rate helper is not wired as a settlement provider. Production cross-currency settlement needs verified rates, treasury/clearing, reconciliation, and provider controls. | Keep recipient FX transfers sandbox-only until provider, corridors, rate validity, clearing, and reconciliation are approved. | Pending provider, finance, and business approvals |

## Additional Policy Decisions

| ID | Decision required | Proposed option (not approved) | Owner status |
|---|---|---|---|
| P1 | Approve fee rounding and per-currency minimums. | Calculate with integer minor units and round each fee independently using `ROUND_HALF_UP` for currently supported USD/NGN/GHS. | Pending finance approval |
| P2 | Confirm who may view fee revenue. | Reuse the current `admin` role for a read-only dashboard; consider a dedicated finance/auditor permission if required. | Pending security/business approval |
| P3 | Approve reversal scope and historical fee treatment. | Support full sandbox reversals through compensating entries; do not restore consumed allowance automatically. Partial reversal allocation and historical revenue backfill remain out of scope. | Full reversal proposal pending approval; partial reversal/backfill not approved |
| P4 | Set quote lifetime and idempotency/audit retention. | Reuse the current five-minute quote lifetime and retain idempotency records for at least as long as their transaction/audit records. | Pending operations/compliance approval |

## Safe Work While Decisions Are Pending

- Implement or test only explicitly unblocked sandbox same-currency behavior after policy owners
  approve the applicable C1 and monetary rules.
- Keep external bank settlement and production FX unavailable; do not create success-shaped
  outcomes or finalized revenue for unsupported routes.
- Treat proposed architecture, file paths, schema entities, and API contracts as design proposals,
  not existing capabilities or approved production interfaces.
- Update this document and the spec/architecture approval registers with named decision owners,
  dates, and evidence before unblocking dependent tasks.
