# Feature Specification: Kapita Transfer Fees, Allowances, FX and Revenue

> Governed by: [Project Constitution](../../constitution.md)  
> Created: 2026-12-10  
> Status: Draft for business and architecture approval  
> Baseline: User-provided Kapita enhancement brief and repository discovery

## Scope Baseline

- **Discovery method**: inspected repository documentation, package manifests, server route and
  middleware structure, database schema, client transfer/conversion/admin paths, tests, and CI /
  deployment workflows.
- **Items discovered**: one integrated financial feature spanning transfer policy, allowance,
  quotation, ledger/revenue, customer UI and admin reporting.
- **Items in scope**: requirements REQ-001 through REQ-038 below.
- **Out of scope for initial enabled runtime**: real-money movement; outbound bank settlement;
  production FX settlement; unapproved provider integration; arbitrary revenue withdrawals or
  edits; migration of all historical REAL-valued balances to a new representation.

The existing application has USD, NGN, and GHS customer accounts. Its current direct transfer
path is same-currency only, while its separate development conversion path moves funds only
between a user's own accounts. Outbound bank transfers currently return unavailable responses.
Those are confirmed current behaviors, not claims that the requested feature is already present.

## User Scenarios and Testing

### User Story 1 — Review and send an internal transfer (Priority: P1)

As a Kapita customer, I want to transfer to another eligible Kapita account and see exactly what
will be debited and credited so that I can make an informed, confirmed transfer.

**Why this priority**: Internal transfer is the core supported money movement path and the free
allowance and internal fee apply to it.

**Independent test**: Using isolated synthetic USD or GHS accounts, obtain an unexpired quote,
confirm once, then verify balances, fee, allowance, transaction status, receipt and ledger.

**Acceptance scenarios**

1. **Given** a user has a free internal transfer remaining, **when** a same-currency transfer is
   quoted and confirmed, **then** the 3% internal fee is waived, the fee breakdown says FREE, and
   the applicable allowance is consumed only when the transfer succeeds.
2. **Given** the user's three free transfers are consumed, **when** another eligible
   same-currency transfer is confirmed, **then** the 3% fee is calculated from principal.
3. **Given** sender-pays is selected, **when** the transfer succeeds, **then** sender debit is
   principal plus applicable fees and recipient credit is principal.
4. **Given** recipient-deducted is selected, **when** the transfer succeeds, **then** sender debit
   is principal and recipient credit is principal less applicable fees.
5. **Given** confirmation fails or the quote expires, **when** no transfer succeeds, **then** no
   finalized fee revenue is recorded and any allowance reservation is released or remains tied
   to its original pending transaction as specified.

### User Story 2 — Send to an existing recipient currency account (Priority: P1)

As a Kapita customer, I want to resolve a recipient by account number and choose one of that
recipient's existing eligible currency accounts so that the transfer reaches the intended
wallet.

**Why this priority**: Multi-currency destinations must be selected without silently creating
recipient accounts or disclosing unnecessary personal data.

**Independent test**: Use two synthetic users with multiple existing wallets; resolve a recipient,
quote a same-currency and an eligible cross-currency route, and verify exact destination account
and amount.

**Acceptance scenarios**

1. **Given** the account number resolves to an active Kapita customer with the selected active
   destination currency account, **when** a quote is requested, **then** the server binds the
   quote to that destination account and returns only approved recipient display information.
2. **Given** the selected destination wallet is absent or inactive, **when** the user requests a
   quote, **then** the request is rejected without creating a wallet or moving funds.
3. **Given** source and destination currencies differ, **when** a permitted sandbox FX quote is
   confirmed, **then** the exchange fee is additive to the internal fee and conversion uses the
   quote's recorded rate.
4. **Given** an unsupported currency route or unapproved production provider, **when** a user
   requests a cross-currency transfer, **then** the operation fails closed with a clear error.

### User Story 3 — View and retain a daily allowance (Priority: P1)

As an eligible customer, I want to see free transfers used, remaining and reserved, and the next
reset time so that I understand when an internal fee applies.

**Why this priority**: The allowance determines transaction pricing and must be user-wide,
consistent across accounts and currencies, and safe under concurrent requests.

**Independent test**: Exercise an allowance window with a controllable clock, including three
successful transfers, a fourth transfer, a failed confirmation, and concurrent confirmations.

**Acceptance scenarios**

1. **Given** a new allowance window, **when** the user requests allowance state, **then** the
   server returns total, used, remaining, reserved, window expiry and reset countdown from
   persisted server state.
2. **Given** two concurrent requests compete for the last free slot, **when** both are confirmed,
   **then** no more than one receives the free internal fee.
3. **Given** a pending transfer crosses a window boundary, **when** a late success or failure is
   finalized, **then** its reservation affects only the original window.
4. **Given** an allowance window expires, **when** the user next requests state, **then** the
   correct current window is calculated without requiring login or a scheduled reset job; unused
   slots do not roll over.

### User Story 4 — Review an auditable fee receipt (Priority: P1)

As a sender or recipient, I want a receipt that shows the confirmed transaction terms so that I
can understand the amount, fees, payer, FX rate and final credited amount.

**Why this priority**: The UI must not imply success until the backend commits and the receipt
must agree with the ledger.

**Independent test**: Confirm a transfer and compare the user receipt and transaction history to
the persisted transaction fee breakdown and ledger postings.

**Acceptance scenarios**

1. **Given** a transfer has not been confirmed successfully, **when** the UI displays its state,
   **then** it shows a quote/review state rather than a success receipt.
2. **Given** a successful transfer, **when** the receipt is rendered, **then** it shows the
   reference, status, principal, fee categories, payer choice, sender debit, destination amount,
   rate where applicable and both currencies.
3. **Given** an exchange quote changes or expires, **when** the user attempts confirmation,
   **then** the old quote is not silently accepted and the user must review new terms.

### User Story 5 — Review fee revenue (Priority: P2)

As an authorized administrator, I want to review finalized revenue by currency, type and date so
that I can reconcile collected fees without editing or withdrawing funds.

**Why this priority**: Financial operations require auditable reporting, while the repository
currently has no revenue ledger or revenue dashboard.

**Independent test**: Create synthetic internal transfers and reversals, then compare filtered
admin reports to the underlying currency-specific finalized and compensating ledger entries.

**Acceptance scenarios**

1. **Given** a completed fee-bearing transfer, **when** an authorized administrator filters the
   revenue history, **then** the finalized fee is shown once in its collection currency.
2. **Given** a pending, failed or reversed transaction, **when** revenue is reported, **then**
   pending fees are separate and reversals/refunds are represented by compensating entries.
3. **Given** a non-admin user requests revenue, **when** the request reaches the API, **then** it
   is denied even if the client route is accessed directly.
4. **Given** a supported currency has no revenue, **when** balances are displayed, **then** its
   value is zero or absent according to the approved API contract; values from different
   currencies are never summed without an explicitly labeled reporting conversion.

### User Story 6 — Preserve existing banking journeys (Priority: P1)

As an existing Kapita customer or administrator, I want current authentication, account,
conversion, payment-management, history, dashboard and theme behavior to remain intact so that
the feature does not regress unrelated application functionality.

**Why this priority**: The change is an in-place extension with live persisted demo and user data.

**Independent test**: Run existing server API regression tests, client lint/build, and regression
scenarios for auth, accounts, deposits/withdrawals, conversion, bill-payee management, admin
routes and light/dark theme rendering.

**Acceptance scenarios**

1. **Given** an existing user and database, **when** additive migrations run, **then** existing
   users, accounts, balances and transaction history remain available and unchanged.
2. **Given** either light or dark mode, **when** new transfer and revenue pages render at desktop
   and mobile widths, **then** controls remain readable, keyboard-operable and responsive.
3. **Given** external settlement has no approved integration, **when** an external transfer is
   attempted, **then** it remains unavailable and no success-shaped response is shown.

### Edge Cases

- A user has no anchor/window yet; has missed multiple 24-hour windows; changes account/currency;
  or logs out and returns.
- Two confirmations race for one slot, one idempotency key is replayed, or the same key is
  submitted with changed parameters.
- An allowance reservation crosses a window boundary and receives a late provider callback.
- An exchange quote expires, its rate source becomes unavailable, or source/destination account
  ownership or currency changes before confirmation.
- Recipient net amount is zero/negative after fees or below the approved minimum.
- Sender lacks funds for principal plus fees, has a savings lock, or account becomes inactive.
- Database lock/contention, callback duplication, external timeout, definite failure, reversal or
  refund occurs.
- A non-admin requests revenue; an admin queries another user's private transaction information;
  or a report filter is malformed.
- Currency rounding produces a fee below one minor unit or a conversion amount rounds to zero.

## Functional Requirements

### Fee and Transfer Rules

#### REQ-001 — Three free internal transfers per allowance period

- **Description / business justification**: Grant each eligible user three free Kapita-to-Kapita
  transfers in one 24-hour allowance period to establish the promised pricing.
- **Priority**: P1.
- **Preconditions**: Authenticated eligible user; active source and destination Kapita accounts;
  valid quote and sufficient funds.
- **Business rules**: Allowance is shared across the user's accounts and currencies. "Free" waives
  the 3% internal transfer fee only; an exchange fee still applies to a cross-currency transfer.
- **Expected behavior**: First three eligible successful transfers in the period have zero
  internal transfer fee; slot is consumed only on success.
- **Alternative flows**: When no free slot remains, apply REQ-002.
- **Exception scenarios**: Failed, rejected, expired or cancelled transfer does not permanently
  consume a slot; pending transfers use a reservation per REQ-032.
- **Acceptance criteria**: Given an available slot, when each of the first three eligible
  transfers succeeds, then each has zero internal fee and the count advances once per transaction.
- **Dependencies**: REQ-011, REQ-012, REQ-014, REQ-032.
- **Approval status**: Requirement confirmed; the event that establishes the initial anchor is
  pending approval (see Clarification C1).

#### REQ-002 — Three-percent internal transfer fee after allowance

- **Description / business justification**: Apply the standard 3% fee after free transfers are
  exhausted.
- **Priority**: P1.
- **Preconditions**: Eligible internal transfer and no remaining free slot.
- **Business rules**: Calculate from original principal, independently round the fee, and apply
  the selected payer option; do not compound fees.
- **Expected behavior**: A completed eligible transfer incurs 3% internal fee unless REQ-001
  waives it.
- **Alternative flows**: Sender pays or recipient deduction per REQ-005/006.
- **Exception scenarios**: Invalid, non-positive or unsupported amounts are rejected before
  posting; fee policy version is retained.
- **Acceptance criteria**: Given principal 10,000 in a two-decimal currency and no free slot,
  when the quote is calculated, then the internal fee is 300.00 before any independent FX fee.
- **Dependencies**: REQ-009, REQ-028, REQ-031.
- **Approval status**: Confirmed by the supplied business requirements.

#### REQ-003 — Four-percent external transfer fee

- **Description / business justification**: Apply a 4% fee to an external-bank transfer when
  such a transfer is supported.
- **Priority**: P2.
- **Preconditions**: Approved external provider, route, settlement lifecycle and eligible
  account; all external controls must exist.
- **Business rules**: External transfers do not consume the internal free allowance. Recipient
  fee deduction is unavailable unless the provider supports it.
- **Expected behavior**: A supported, confirmed external transfer receives a 4% fee from the
  approved versioned policy.
- **Alternative flows**: Until the prerequisite integration exists, reject with an unavailable
  response; do not fabricate settlement or fee revenue.
- **Exception scenarios**: Provider timeout remains pending until reconciled; do not blindly
  retry a possibly successful external payment.
- **Acceptance criteria**: Given external settlement is not integrated, when an outbound wire is
  requested, then the API remains unavailable and creates no completed transfer or finalized fee.
- **Dependencies**: REQ-009, REQ-015, REQ-021, REQ-023, REQ-031, REQ-033.
- **Approval status**: 4% rule confirmed; operational external transfer remains blocked by
  missing provider and settlement approval.

#### REQ-004 — Six-percent cross-currency exchange fee

- **Description / business justification**: Charge an additional 6% when source and destination
  currencies differ.
- **Priority**: P1.
- **Preconditions**: Both currencies are supported for the route and a valid exchange quote is
  available.
- **Business rules**: Calculate exchange fee from original source principal; add it to the
  internal/external transfer fee rather than compounding; same-currency transfers have no
  exchange fee.
- **Expected behavior**: Fee breakdown identifies exchange fee and quote rate independently.
- **Alternative flows**: If the provider is unavailable or route is not approved, fail closed.
- **Exception scenarios**: Quote expiry, rate unavailability, conversion rounding to zero, or
  recipient net amount not positive prevents confirmation.
- **Acceptance criteria**: Given a 10,000 principal with no free internal slot, when a cross-
  currency internal quote is calculated, then internal fee is 300, exchange fee is 600, and total
  fees are 900 in the source currency before conversion.
- **Dependencies**: REQ-009, REQ-028, REQ-029, REQ-031.
- **Approval status**: Confirmed by supplied requirements; production FX availability remains
  blocked pending C3.

#### REQ-005 — Sender-pays charges

- **Description / business justification**: Allow the sender to pay applicable charges.
- **Priority**: P1.
- **Preconditions**: Valid fee quote and sufficient source funds.
- **Business rules**: Sender debit is principal plus all applicable source-currency fees;
  recipient's pre-conversion principal is unchanged.
- **Expected behavior**: Quote, confirmation, history and receipt use the same fee breakdown.
- **Alternative flows**: Recipient-deducted option per REQ-006.
- **Exception scenarios**: Reject if total debit exceeds available balance or quote is stale.
- **Acceptance criteria**: Given principal 10,000 and fees 900, when sender-pays is confirmed,
  then sender debit is 10,900 and pre-conversion recipient principal is 10,000.
- **Dependencies**: REQ-004, REQ-009, REQ-027, REQ-030.
- **Approval status**: Confirmed by supplied requirements.

#### REQ-006 — Recipient-deducted charges

- **Description / business justification**: Allow applicable charges to be deducted from the
  transfer principal without debiting the recipient's existing balance.
- **Priority**: P1.
- **Preconditions**: Valid quote; route/provider supports recipient-deducted charges.
- **Business rules**: Sender debit equals principal; recipient net source amount equals principal
  minus all applicable fees. For FX, convert that net amount. Do not separately debit the
  recipient account.
- **Expected behavior**: Revenue equals deducted fees and the credited amount is net of fees.
- **Alternative flows**: If a provider cannot support the option, hide/disable it and explain why.
- **Exception scenarios**: Reject if net amount is non-positive or below approved minimum.
- **Acceptance criteria**: Given principal 10,000 and fees 900, when recipient-deducted is
  confirmed, then sender debit is 10,000, recipient receives 9,100 before conversion, and the
  recipient's pre-existing balance is not debited.
- **Dependencies**: REQ-004, REQ-009, REQ-027, REQ-035.
- **Approval status**: Confirmed for supported internal transfers; external provider support is
  pending and remains disabled.

#### REQ-007 — Account-number-based multi-currency Kapita transfers

- **Description / business justification**: Let users address an existing Kapita customer by
  account number and select an existing eligible destination-currency account.
- **Priority**: P1.
- **Preconditions**: Account number resolves to an active owner; destination account exists.
- **Business rules**: Do not create a recipient account implicitly. Preserve existing
  Nigeria/Ghana eligibility controls unless business approves an extension.
- **Expected behavior**: Quote binds to the exact source and destination account IDs and their
  currencies.
- **Alternative flows**: Same-currency transfers may use existing account-number destination
  semantics.
- **Exception scenarios**: Unknown/inactive recipient, unsupported currency or disallowed
  country/currency route is rejected.
- **Acceptance criteria**: Given a recipient with existing USD and GHS wallets, when the sender
  selects an eligible destination currency, then confirmation credits that recipient's matching
  existing wallet only.
- **Dependencies**: REQ-008, REQ-029, REQ-037.
- **Approval status**: Multi-currency outcome confirmed; semantics for resolving a customer's
  multiple wallets from the current per-account number model require approval (C2).

#### REQ-008 — Recipient account and currency eligibility validation

- **Description / business justification**: Prevent transfers to the wrong, inactive, unsupported
  or unauthorized destination.
- **Priority**: P1.
- **Preconditions**: Authenticated quote request.
- **Business rules**: Resolve ownership server-side; validate active status, account currency,
  nationality/corridor restrictions, and destination selection both at quote and confirmation.
- **Expected behavior**: Return a clear non-sensitive error for invalid eligibility.
- **Alternative flows**: A recipient without the chosen wallet may select another existing
  eligible wallet.
- **Exception scenarios**: Ownership or currency changes after quote invalidate the quote.
- **Acceptance criteria**: Given an inactive or foreign unsupported destination, when quote or
  confirmation is requested, then no funds, allowance or revenue records are changed.
- **Dependencies**: REQ-007, REQ-029, REQ-034, REQ-037.
- **Approval status**: Confirmed; any change to existing country/currency eligibility needs
  separate business approval.

#### REQ-009 — Backend-authoritative financial calculations

- **Description / business justification**: Prevent client tampering with fees, rates, recipient
  amount, allowance or debit.
- **Priority**: P1.
- **Preconditions**: Authenticated transfer quote or confirmation.
- **Business rules**: Server selects policy and recomputes transaction terms at confirmation;
  client values are display-only.
- **Expected behavior**: Persist only server-validated quote and transaction terms.
- **Alternative flows**: Requote and renewed confirmation when terms change.
- **Exception scenarios**: Reject altered, expired or mismatched quote.
- **Acceptance criteria**: Given a client changes any quoted fee/rate/recipient amount, when the
  request is confirmed, then server values prevail or the request is rejected; altered values are
  never posted.
- **Dependencies**: REQ-028, REQ-029, REQ-031.
- **Approval status**: Confirmed.

#### REQ-010 — Pre-confirmation fee and FX disclosure

- **Description / business justification**: Let users review total cost and recipient proceeds
  before authorization.
- **Priority**: P1.
- **Preconditions**: Valid current quote.
- **Business rules**: Show principal, fee categories, free status, payer, sender debit, source and
  destination currencies, rate, converted amount, net credit and expiry.
- **Expected behavior**: Confirmation is explicit and bound to the displayed quote.
- **Alternative flows**: Requote if expiry or terms change.
- **Exception scenarios**: Do not present an estimate as a confirmed payment.
- **Acceptance criteria**: Given a quote, when the user reaches review, then every charged fee
  and both debit/credit totals are visible before confirm.
- **Dependencies**: REQ-005, REQ-006, REQ-029, REQ-030.
- **Approval status**: Confirmed.

### Allowance Lifecycle

#### REQ-011 — Expire unused allowance after 24 hours

- **Description / business justification**: Prevent rollover of unused free transfers.
- **Priority**: P1.
- **Preconditions**: User has an established allowance window.
- **Business rules**: Each allowance window is fixed at 24 hours in UTC and belongs to the user,
  not an account or currency.
- **Expected behavior**: Unused slots cease to be usable at that window's end.
- **Alternative flows**: New window is computed lazily on the next read/transaction.
- **Exception scenarios**: Missed windows do not require a scheduled job or login.
- **Acceptance criteria**: Given an unused slot after its window end, when the allowance is read,
  then that slot is expired and not carried to the current window.
- **Dependencies**: REQ-012, REQ-013, REQ-014.
- **Approval status**: 24-hour non-rollover behavior confirmed; anchor definition pending C1.

#### REQ-012 — Renew allowance each 24-hour period

- **Description / business justification**: Provide a new allowance of three free transfers at
  the next fixed 24-hour window.
- **Priority**: P1.
- **Preconditions**: User is eligible.
- **Business rules**: Windows derive from a persistent server-side anchor; compute the current
  window directly after missed periods.
- **Expected behavior**: The user has three slots in each current window independent of login,
  device, account or currency.
- **Alternative flows**: No prior window row: establish it using the approved anchor rule.
- **Exception scenarios**: Clock/storage values invalid or future-dated are surfaced and do not
  grant extra slots.
- **Acceptance criteria**: Given a user skips several windows, when they return, then exactly
  three slots are available in the correct current window and no missed slots roll over.
- **Dependencies**: REQ-001, REQ-011, REQ-013.
- **Approval status**: Renewal confirmed; initial anchor event pending C1.

#### REQ-013 — No allowance rollover

- **Description / business justification**: Ensure unused free transfers cannot accumulate.
- **Priority**: P1.
- **Preconditions**: Allowance window expires.
- **Business rules**: At most three free slots are available in the current window; old unused
  slots are not added to a later window.
- **Expected behavior**: New window count resets to the policy limit only.
- **Alternative flows**: No manual reset mechanism.
- **Exception scenarios**: A pending reservation stays tied to its original window and cannot
  augment a later window.
- **Acceptance criteria**: Given zero slots used in a prior window, when a later window begins,
  then available slots equal three, not six or more.
- **Dependencies**: REQ-011, REQ-012, REQ-032.
- **Approval status**: Confirmed.

#### REQ-014 — Concurrency-safe allowance consumption

- **Description / business justification**: Prevent simultaneous requests from receiving the same
  free-transfer slot.
- **Priority**: P1.
- **Preconditions**: Concurrent eligible confirmations against the same user window.
- **Business rules**: Reserve and consume slots atomically in persistent storage with a unique
  transaction association; process-local locks are insufficient.
- **Expected behavior**: At most three eligible in-flight/successful operations receive a free fee
  in a window, subject to reservation release rules.
- **Alternative flows**: A request losing the final slot is quoted/charged by the applicable
  standard fee after refreshed confirmation, not silently repriced.
- **Exception scenarios**: Lock contention retries are bounded and observable; no duplicate
  reservation.
- **Acceptance criteria**: Given concurrent confirmations compete for the last free slot, when
  both complete, then only one has a free reservation and all persistent counts reconcile.
- **Dependencies**: REQ-021, REQ-032.
- **Approval status**: Confirmed.

### Revenue, Ledger and Audit

#### REQ-015 — No finalized revenue for unsuccessful transfers

- **Description / business justification**: Avoid recognizing uncollected or failed charges.
- **Priority**: P1.
- **Preconditions**: Transfer is pending, rejected, failed, cancelled or expired.
- **Business rules**: Pending fees may be represented as reserved/unsettled but not finalized.
- **Expected behavior**: Final revenue posts only when the transaction's success state is
  authoritative.
- **Alternative flows**: External ambiguity remains pending for reconciliation.
- **Exception scenarios**: Duplicate or late callback cannot finalize a fee twice.
- **Acceptance criteria**: Given a failed transfer, when revenue is queried, then finalized
  revenue remains unchanged and reservations are released on definitive failure.
- **Dependencies**: REQ-016, REQ-021, REQ-023, REQ-032, REQ-036.
- **Approval status**: Confirmed.

#### REQ-016 — Credit finalized fees to revenue accounts

- **Description / business justification**: Record Kapita's collected transfer and exchange fees
  as auditable revenue.
- **Priority**: P1.
- **Preconditions**: Transfer completes and fee amount is greater than zero.
- **Business rules**: Credit currency-specific revenue through ledger postings in the currency in
  which the fee was collected.
- **Expected behavior**: Revenue is recorded atomically with settlement and linked to source
  transaction and policy version.
- **Alternative flows**: Zero-fee transfer has no fee revenue entry.
- **Exception scenarios**: Any posting failure rolls back the internal transaction; external
  settlement remains pending/reconcilable.
- **Acceptance criteria**: Given a completed fee-bearing transfer, when the ledger is queried,
  then fee debits/credits balance in that currency and exactly one revenue credit exists.
- **Dependencies**: REQ-015, REQ-017, REQ-021, REQ-022.
- **Approval status**: Confirmed.

#### REQ-017 — Separate revenue balance by currency

- **Description / business justification**: Preserve meaningful financial balances without
  adding unlike currencies.
- **Priority**: P1.
- **Preconditions**: Revenue ledger has entries in one or more supported currencies.
- **Business rules**: Maintain USD, NGN and GHS separately; any consolidated reporting value must
  identify reporting currency, rate source and valuation time.
- **Expected behavior**: Revenue API and UI return currency-keyed amounts.
- **Alternative flows**: Omit currencies with no activity or return zero according to approved
  API response contract.
- **Exception scenarios**: Missing currency or mismatched posting is a reconciliation error.
- **Acceptance criteria**: Given entries in two currencies, when balances are displayed, then
  each currency has a separate total and no raw sum is shown.
- **Dependencies**: REQ-016, REQ-022, REQ-018.
- **Approval status**: Confirmed.

#### REQ-018 — Admin revenue dashboard

- **Description / business justification**: Provide authorized administrators a truthful overview
  of fee revenue.
- **Priority**: P2.
- **Preconditions**: Authenticated administrator and persisted ledger data.
- **Business rules**: Display balances and aggregates derived only from stored accounting
  entries; distinguish finalized, pending, reversed and refunded.
- **Expected behavior**: Currency-specific summaries and date-range figures reconcile to history.
- **Alternative flows**: Empty state reports no recorded revenue.
- **Exception scenarios**: Reconciliation failure is surfaced, not replaced with synthetic totals.
- **Acceptance criteria**: Given known ledger entries, when the dashboard is loaded, then each
  displayed total equals the filtered ledger total by currency and status.
- **Dependencies**: REQ-016, REQ-017, REQ-019, REQ-020.
- **Approval status**: Confirmed.

#### REQ-019 — Revenue history and reports

- **Description / business justification**: Support financial audit and reconciliation through
  searchable fee entries.
- **Priority**: P2.
- **Preconditions**: Authorized admin; ledger/revenue records exist.
- **Business rules**: Provide transaction reference, fee category/rates/amounts, currency, payer
  choice, status, policy version, timestamps, reversal reference and pagination. Filters include
  date range, currency, category, transfer type, status and reference. Export is authorized and
  bounded.
- **Expected behavior**: History is derived from ledger entries and masks customer PII.
- **Alternative flows**: Return an empty page with pagination metadata.
- **Exception scenarios**: Invalid filters, oversized export and unauthorized access are rejected.
- **Acceptance criteria**: Given a filter and page size, when history is requested, then every
  returned row matches the filter, pagination is correct, and totals reconcile to ledger.
- **Dependencies**: REQ-016, REQ-017, REQ-020, REQ-024.
- **Approval status**: History and filters confirmed; export format/limits remain proposed for
  approval.

#### REQ-020 — Restrict revenue access

- **Description / business justification**: Keep financial operational data private and
  administrator-only.
- **Priority**: P1.
- **Preconditions**: Revenue route/page access.
- **Business rules**: Enforce role checks in the backend; add no balance-edit, withdrawal or
  revenue-transfer APIs. Expose only required customer references.
- **Expected behavior**: Admin users can read reports; ordinary users are denied.
- **Alternative flows**: No additional privileged role is introduced without approval.
- **Exception scenarios**: Direct HTTP access is denied even if frontend navigation is bypassed.
- **Acceptance criteria**: Given a user-role token, when any revenue API is requested, then the
  server returns 403 and discloses no revenue data.
- **Dependencies**: REQ-018, REQ-019, REQ-034.
- **Approval status**: Admin-only and read-only confirmed; current application has a single
  `admin` role, so finer role separation is not assumed.

#### REQ-021 — Idempotent transfer and fee posting

- **Description / business justification**: Prevent duplicate transfers and revenue when clients
  retry or callbacks repeat.
- **Priority**: P1.
- **Preconditions**: State-changing request has an idempotency key.
- **Business rules**: Bind key to user and canonical payload. Same key/same payload returns
  original outcome; same key/different payload is rejected.
- **Expected behavior**: One transaction, allowance consumption and revenue posting per key.
- **Alternative flows**: Missing key is rejected for new quote confirmation after a documented
  compatibility window.
- **Exception scenarios**: Concurrent identical requests converge on one result.
- **Acceptance criteria**: Given duplicate concurrent requests with one key and payload, when
  both are processed, then only one ledger transaction and one fee credit exist.
- **Dependencies**: REQ-014, REQ-015, REQ-016, REQ-022, REQ-036.
- **Approval status**: Idempotency requirement confirmed; key transport/retention window are
  technical defaults requiring design review.

#### REQ-022 — Balanced currency-specific ledger

- **Description / business justification**: Make money movement and revenue reconcilable.
- **Priority**: P1.
- **Preconditions**: A financial operation is confirmed.
- **Business rules**: Use double-entry postings or an approved equivalent. Each currency journal
  balances independently. Cross-currency movement uses currency-specific clearing/FX accounts;
  never directly nets amounts in different currencies.
- **Expected behavior**: Account and revenue read models reconcile to immutable ledger entries.
- **Alternative flows**: Legacy transactions remain as historical records unless an approved
  backfill can be proven deterministic.
- **Exception scenarios**: Unbalanced journal prevents finalization and raises an explicit
  operational error.
- **Acceptance criteria**: Given any completed transaction, when its journal is checked, then
  debits equal credits per currency and account balance deltas equal the relevant postings.
- **Dependencies**: REQ-016, REQ-017, REQ-023, REQ-028.
- **Approval status**: Confirmed.

#### REQ-023 — Reversals and fee refunds

- **Description / business justification**: Correct completed transactions without destroying
  audit history.
- **Priority**: P1.
- **Preconditions**: Previously successful transaction is reversed.
- **Business rules**: Add compensating entries; never delete/overwrite postings. In sandbox, a
  fully reversed transfer receives a full fee refund. A successful reversal does not restore a
  free allowance unless a separately approved policy says otherwise.
- **Expected behavior**: Reversal and fee refund have their own references and appear in reports.
- **Alternative flows**: Partial reversal follows a separately approved proportional policy.
- **Exception scenarios**: Duplicate reversal/refund is rejected idempotently.
- **Acceptance criteria**: Given a completed transaction, when it is reversed once, then original
  postings remain and one compensating journal restores the accounts and reverses the approved
  fee revenue.
- **Dependencies**: REQ-015, REQ-016, REQ-021, REQ-022, REQ-024.
- **Approval status**: Full fee refund and no automatic allowance restoration for sandbox reversals
  confirmed by the supplied feature brief; partial reversal behavior requires approval.

#### REQ-024 — Transaction and revenue audit trail

- **Description / business justification**: Enable investigations, customer support and
  reconciliation.
- **Priority**: P1.
- **Preconditions**: Quote, transaction, status change, fee, reservation, ledger or admin report
  access occurs.
- **Business rules**: Preserve actor, reference, policy version, status, UTC timestamps, request
  idempotency and reversal relationships without logging secrets.
- **Expected behavior**: A transaction's terms and accounting effects can be traced end-to-end.
- **Alternative flows**: Redact or mask PII in administrator-facing reports.
- **Exception scenarios**: Missing reference or inconsistent audit linkage is surfaced for review.
- **Acceptance criteria**: Given a transaction reference, when authorized staff trace it, then
  quote, fee breakdown, ledger postings and any reversal are linked and immutable.
- **Dependencies**: REQ-016, REQ-019, REQ-021, REQ-022, REQ-023.
- **Approval status**: Confirmed; detailed retention periods require policy approval.

### Precision, Quotes and User Experience

#### REQ-025 — Preserve existing application functionality

- **Description / business justification**: Keep unrelated application capabilities and existing
  persisted customer records working during the in-place extension.
- **Priority**: P1.
- **Preconditions**: Existing database and routes.
- **Business rules**: Additive migrations; preserve auth, accounts, existing history, beneficiary,
  funding and admin flows. Existing behavior changes only where explicitly approved.
- **Expected behavior**: Existing API users and database records remain usable.
- **Alternative flows**: Version/break an API only with approval and a documented transition.
- **Exception scenarios**: Migration cannot reconcile existing data; abort and preserve backup.
- **Acceptance criteria**: Given a pre-feature database, when migrations run, then users,
  accounts, balances and historical transactions remain intact and regression tests pass.
- **Dependencies**: REQ-026, REQ-038.
- **Approval status**: Confirmed.

#### REQ-026 — Preserve light and dark modes

- **Description / business justification**: Maintain the established Kapita visual identity and
  usable theme behavior.
- **Priority**: P2.
- **Preconditions**: User or admin visits new screens in either theme.
- **Business rules**: Use existing theme tokens, responsive patterns, accessible labels/focus and
  suitable contrast.
- **Expected behavior**: Transfer and revenue screens work on desktop/mobile and in both themes.
- **Alternative flows**: Reduced-motion preferences are respected for animation.
- **Exception scenarios**: Narrow screen or long currency/transaction labels do not hide critical
  values or actions.
- **Acceptance criteria**: Given light and dark themes at mobile and desktop widths, when each
  new page is exercised by keyboard, then all fee values and actions remain visible and operable.
- **Dependencies**: REQ-010, REQ-018, REQ-030.
- **Approval status**: Confirmed.

#### REQ-027 — Validate total funds and withdrawal eligibility

- **Description / business justification**: Prevent overdrafts, underfunded fees and transfers
  from locked accounts.
- **Priority**: P1.
- **Preconditions**: Quote and final confirmation.
- **Business rules**: Validate available source balance against total sender debit, apply existing
  savings lock rules, and recheck in the same atomic transaction as debit.
- **Expected behavior**: Insufficient or locked source accounts cannot transfer.
- **Alternative flows**: User may choose a different eligible source account and request a new
  quote.
- **Exception scenarios**: Balance changes between quote and confirmation; confirmation
  revalidates and rejects if insufficient.
- **Acceptance criteria**: Given funds are less than amount plus sender-paid fees, when the
  transfer is confirmed, then no account, allowance or revenue balance changes.
- **Dependencies**: REQ-005, REQ-006, REQ-009, REQ-022.
- **Approval status**: Confirmed.

#### REQ-028 — Precise money arithmetic and currency rounding

- **Description / business justification**: Prevent floating-point drift and inconsistent
  customer/ledger values.
- **Priority**: P1.
- **Preconditions**: Fee, amount, balance or conversion calculation.
- **Business rules**: Use integer minor units or exact decimal arithmetic; calculate each fee
  independently from original principal; round each fee before summing; use per-currency minor
  unit precision.
- **Expected behavior**: Quote, confirmation, ledger, balances, reports and receipt agree exactly.
- **Alternative flows**: Reject values not representable within the currency's supported
  precision.
- **Exception scenarios**: Fee rounds to zero, conversion rounds to zero, or recipient net amount
  becomes non-positive; apply the approved minimum/rejection rule.
- **Acceptance criteria**: Given representative boundary amounts for USD, NGN and GHS, when the
  fee engine calculates both payer options, then exact expected minor-unit values match with no
  floating-point drift.
- **Dependencies**: REQ-002, REQ-004, REQ-022, REQ-035.
- **Approval status**: Precision requirement confirmed; `ROUND_HALF_UP` for the currently
  two-decimal account currencies is proposed for approval.

#### REQ-029 — Verified, time-limited FX quotation

- **Description / business justification**: Ensure FX transfers use an accepted, auditable rate
  and do not silently change between review and confirmation.
- **Priority**: P1.
- **Preconditions**: Source and destination currencies differ.
- **Business rules**: Quote is user/transaction-bound, time-limited, includes source, destination,
  rate source/mode, expiry, fee policy and final amount; confirmation rejects expiry and requires
  renewed review. Only verified provider rates can authorize production settlement.
- **Expected behavior**: Development rates are clearly labeled and sandbox-only; provider failure
  fails closed.
- **Alternative flows**: Request a new quote after expiry or rate-source failure.
- **Exception scenarios**: Stale, unsupported or fallback rate cannot settle a production
  transaction.
- **Acceptance criteria**: Given an expired or development-only quote in production, when
  confirmation is requested, then the transaction is rejected and no balance/ledger changes.
- **Dependencies**: REQ-004, REQ-007, REQ-009, REQ-028.
- **Approval status**: Time-limited quote outcome confirmed; provider/source and production
  eligibility pending C3.

#### REQ-030 — Accurate confirmed transaction receipt

- **Description / business justification**: Give customers and support a reliable record of the
  confirmed transaction.
- **Priority**: P1.
- **Preconditions**: Backend reports transfer success.
- **Business rules**: Include transaction reference/date/status, principal, fee categories,
  payer, total sender debit, final recipient amount and currencies; include exchange rate when
  applicable.
- **Expected behavior**: Receipt values match immutable persisted terms.
- **Alternative flows**: Pending/failed states are labeled accurately and are not represented as
  completed receipts.
- **Exception scenarios**: A later reversal is linked and displayed as a separate compensating
  event.
- **Acceptance criteria**: Given a completed transaction, when its receipt is opened, then amounts
  and status match transaction history and ledger exactly.
- **Dependencies**: REQ-010, REQ-016, REQ-024.
- **Approval status**: Confirmed.

### Supporting Requirements

#### REQ-031 — Centralized versioned fee policy

- **Description / business justification**: Make fee rates consistent across quote, confirmation,
  receipt and reporting.
- **Priority**: P1.
- **Preconditions**: A transfer classification and currency pair are known.
- **Business rules**: Version policy entries with effective times and fee type/rate; retain the
  applied version with every quote and transaction. Do not duplicate rates in frontend/backend
  components.
- **Expected behavior**: Backend calculation uses one authoritative policy version.
- **Alternative flows**: If no active approved policy matches, reject rather than apply a default
  silently.
- **Exception scenarios**: A policy change after quote cannot silently alter an accepted quote;
  re-quote and renew confirmation if policy semantics require it.
- **Acceptance criteria**: Given two policy versions, when an older transaction is reviewed,
  then its stored fee version and amounts remain unchanged.
- **Dependencies**: REQ-002, REQ-003, REQ-004, REQ-009, REQ-024.
- **Approval status**: Versioning/configuration requirement confirmed; policy changes should
  require code-reviewed release until an authorized policy-management role is approved.

#### REQ-032 — Reserve and release allowance slots

- **Description / business justification**: Protect allowances for pending transfers and release
  slots after definitive failure.
- **Priority**: P1.
- **Preconditions**: Eligible transfer confirmation enters a pending state.
- **Business rules**: Reservation references its original user/window/transaction; success
  finalizes it; definitive failure, expiry or cancellation releases it; late outcomes never
  modify a different window.
- **Expected behavior**: Reserved count is visible where relevant and excluded from available
  free slots.
- **Alternative flows**: Immediate internal transfers reserve and finalize atomically in one
  database transaction.
- **Exception scenarios**: Ambiguous external timeout remains pending until reconciled; it is not
  blindly released or retried.
- **Acceptance criteria**: Given a reserved slot from an expired window, when a late failure is
  recorded, then only that original reservation is released and the current window remains
  unchanged.
- **Dependencies**: REQ-001, REQ-011, REQ-014, REQ-015, REQ-036.
- **Approval status**: Confirmed.

#### REQ-033 — Keep unsupported external settlement disabled

- **Description / business justification**: Avoid reporting or processing a bank transfer without
  provider verification and settlement controls.
- **Priority**: P1.
- **Preconditions**: No approved external provider and settlement integration exists.
- **Business rules**: Preserve the current unavailable outbound wire behavior; a policy rate does
  not enable a transfer. Never use development FX data for production settlement.
- **Expected behavior**: No completed response, balance debit, allowance consumption or finalized
  fee revenue for unsupported outbound bank transfer.
- **Alternative flows**: Add provider-backed support only after explicit business, security,
  settlement and compliance approvals.
- **Exception scenarios**: If a provider is configured incompletely, endpoint remains disabled.
- **Acceptance criteria**: Given no approved provider, when an external send/quote is requested,
  then it returns an explicit unavailable error and creates no financial posting.
- **Dependencies**: REQ-003, REQ-015, REQ-023, REQ-029.
- **Approval status**: Confirmed by existing product state and supplied safety requirements.

#### REQ-034 — Minimize recipient and report personal data

- **Description / business justification**: Verify recipient intent without exposing unnecessary
  personal data.
- **Priority**: P1.
- **Preconditions**: Account-number lookup or admin revenue-history response.
- **Business rules**: Return only a masked name/approved account hint and required currency
  choices; never return email, address, full account inventory or internal account IDs to a
  sender.
- **Expected behavior**: API authorization and field projection minimize disclosure.
- **Alternative flows**: If the recipient cannot be safely resolved, fail closed.
- **Exception scenarios**: Existing full-name lookup behavior must not be copied into new
  recipient-currency APIs without an approved privacy review.
- **Acceptance criteria**: Given a successful lookup, when the response is inspected, then only
  the approved recipient hint, bank label and eligible currency information are present.
- **Dependencies**: REQ-007, REQ-008, REQ-019, REQ-020.
- **Approval status**: Confirmed.

#### REQ-035 — Positive recipient net amount

- **Description / business justification**: Prevent a transfer whose fees consume the full
  principal or produce an unusable credit.
- **Priority**: P1.
- **Preconditions**: Fee and optional FX quote are calculated.
- **Business rules**: Recipient net amount must be positive and meet the minimum amount approved
  for its destination currency.
- **Expected behavior**: Reject invalid net before confirmation; report a clear explanation.
- **Alternative flows**: Sender can reduce fees only by choosing a supported payer option or
  changing principal.
- **Exception scenarios**: Round-to-zero destination conversion is rejected.
- **Acceptance criteria**: Given fees equal or exceed principal, when a recipient-deducted quote
  is requested, then it is rejected and no allowance or funds are reserved.
- **Dependencies**: REQ-006, REQ-028, REQ-029.
- **Approval status**: Positive net requirement confirmed; exact per-currency minimums require
  approval.

#### REQ-036 — Pending provider status and callback reconciliation

- **Description / business justification**: Safely distinguish provider uncertainty from success
  or failure and prevent duplicate settlement effects.
- **Priority**: P1.
- **Preconditions**: A future approved external provider has accepted a request or callback.
- **Business rules**: Use an explicit state machine; verify callback authenticity; make state
  transitions and fee/ledger posting idempotent; keep ambiguous outcomes pending.
- **Expected behavior**: Final fee revenue posts only on verified success; failure releases
  reservations and reverses any eligible holds.
- **Alternative flows**: Manual reconciliation resolves long-running ambiguous cases through an
  audited authorized process.
- **Exception scenarios**: Duplicate, out-of-order or invalid callback does not duplicate or
  reverse a finalized transaction.
- **Acceptance criteria**: Given duplicate success callbacks, when both are processed, then the
  transaction and revenue are finalized once.
- **Dependencies**: REQ-015, REQ-021, REQ-023, REQ-032, REQ-033.
- **Approval status**: Confirmed as a prerequisite for future external integrations; provider
  contract remains pending.

#### REQ-037 — Resolve recipient account-number semantics

- **Description / business justification**: Define how a supplied account number maps to the
  recipient's other currency wallets without creating an account or leaking private data.
- **Priority**: P1.
- **Preconditions**: Recipient has multiple account rows with distinct account numbers, as in the
  current model.
- **Business rules**: Candidate design resolves an entered active Kapita account number to its
  owner, then allows selecting only that owner's existing eligible destination currency account.
  The selected destination account is persisted in the quote.
- **Expected behavior**: The receiver gets the chosen existing wallet; there is no silent
  destination account creation.
- **Alternative flows**: Business may instead require a stable customer-level identifier or
  require the recipient to provide the exact destination wallet number.
- **Exception scenarios**: Do not guess if the intended number semantics are not approved.
- **Acceptance criteria**: Given a recipient with multiple currency wallets, when the approved
  lookup-and-select flow is used, then the confirmed quote binds to exactly one existing wallet
  owned by that recipient.
- **Dependencies**: REQ-007, REQ-008, REQ-034.
- **Approval status**: Proposed; requires explicit business/product approval (C2).

#### REQ-038 — Controlled release and production enablement

- **Description / business justification**: Prevent unauthorized production release or activation
  of real-money flows.
- **Priority**: P1.
- **Preconditions**: Deployment or production financial capability is proposed.
- **Business rules**: Require explicit owner release authorization, reviewed migrations,
  provider/settlement approvals, security review, reconciliation evidence and rollback plan.
- **Expected behavior**: Production settlement remains disabled until all gates pass.
- **Alternative flows**: Sandbox-only delivery may proceed with synthetic accounts.
- **Exception scenarios**: A push-triggered deployment is not itself approval.
- **Acceptance criteria**: Given any required approval is missing, when a release is evaluated,
  then production financial capability remains disabled and the release gate fails.
- **Dependencies**: REQ-025, REQ-029, REQ-033, REQ-036.
- **Approval status**: Confirmed.

## Clarifications and Proposed Decisions

The following items are intentionally not silently approved:

- **C1 — Allowance anchor (blocking)**: The brief requires fixed UTC 24-hour periods anchored
  to the user's initial eligibility timestamp but does not define whether eligibility begins at
  registration, wallet provisioning, explicit enrollment or first eligible transfer. Proposed
  default for approval: anchor at the first successful user eligibility event; derive future
  windows by fixed 24-hour increments and never reset by activity.
- **C2 — Recipient number semantics (blocking)**: Existing `accounts.account_number` identifies
  one wallet, and a customer's currency wallets have separate numbers. Proposed default:
  entered active account number resolves the owner; user may then choose only an existing
  eligible wallet of that owner, with minimal masked recipient display. Confirm whether the
  product instead requires an exact wallet number or a new customer-level identifier.
- **C3 — FX production provider and cross-currency scope (blocking)**: Existing `/api/exchange`
  uses development-only rates, while `liveRates.js` calls a public data endpoint and is not
  wired into transfer quotes. It is not approved settlement infrastructure. Proposed default:
  enable cross-currency recipient transfers only in sandbox until an approved provider,
  rate-validity policy, currency eligibility matrix, FX clearing/treasury model and settlement
  reconciliation are approved. Preserve existing Nigeria/Ghana corridor controls meanwhile.
- **P1 — Monetary rounding (proposed)**: Use integer minor units for new ledger/fee values and
  `ROUND_HALF_UP` per fee before summation for supported USD/NGN/GHS, each currently treated as
  two decimal currencies. Confirm the rounding policy before production use.
- **P2 — Admin roles (proposed)**: The application currently has only `user` and `admin`.
  Initial revenue UI is read-only for `admin`; confirm whether revenue visibility requires a
  separate finance/auditor permission.
- **P3 — Reversal scope (partially confirmed)**: Full sandbox reversal refunds all fees and does
  not automatically restore allowance. Partial reversal allocation and historical transaction
  backfill require separate approval.
- **P4 — Quote lifetime and idempotency retention (proposed)**: Reuse the current five-minute
  quote lifetime. Retain idempotency records for at least as long as their transaction/audit
  record is retained. Confirm exact operational retention policies.

## Key Entities

- **Customer account**: Existing owner, account number, currency and available balance.
- **Transfer quote**: User-bound fee/rate terms, exact destination, policy version and expiry.
- **Allowance window/reservation**: User-wide fixed UTC period and transaction-bound slot hold.
- **Fee policy version**: Immutable approved fee rules used by a quote/transaction.
- **Financial transaction**: Original principal, payer choice, fees, exchange terms, status and
  reference.
- **Ledger journal/posting**: Immutable debit/credit entries per currency, including revenue,
  clearing and reversals.
- **Revenue account**: Currency-specific ledger account, read-only through customer/admin product
  flows.
- **Idempotency record**: User-bound request key, canonical payload hash and original result.

## Success Criteria

- **SC-001**: In a fixed test window, exactly the first three eligible successful internal
  transfers receive zero internal fee; the fourth uses the approved 3% fee.
- **SC-002**: Fee examples and payer-option totals reconcile exactly to minor units for each
  supported test currency; same-currency transfers have zero exchange fee.
- **SC-003**: At least 100 concurrent synthetic confirmations competing for allowance slots
  result in no duplicated free-slot reservation and exactly the permitted number of free
  outcomes.
- **SC-004**: A completed internal transfer has exactly one transaction, one allowance outcome,
  and balanced per-currency ledger entries, including fee revenue where applicable.
- **SC-005**: Replaying an idempotency key never creates a second debit, credit, allowance use or
  revenue entry; a conflicting payload is rejected.
- **SC-006**: Revenue summaries and filtered history equal underlying finalized and compensating
  ledger totals by currency for the selected period.
- **SC-007**: A user without admin authorization cannot retrieve revenue via direct API request.
- **SC-008**: Existing server functional tests pass, client lint and production build pass, and
  existing customer/admin journeys remain available.
- **SC-009**: No test sends real money, uses production settlement credentials or reports
  development FX rates as production rates.
- **SC-010**: New customer and admin screens pass keyboard, responsive viewport and light/dark
  theme acceptance checks before release.
