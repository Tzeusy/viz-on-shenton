# Approval Token Staleness Guards

## Purpose

Enforce single-use, revision-bound approval tokens with freshness checks, replay protection, and structured failure reasons for reviewed plan application.

## Requirements

### Requirement: Approval requires a review-scoped token

Applying a reviewed plan MUST require an approval token issued for one review artifact instance.

#### Scenario: Attempt apply without token
- **WHEN** apply is invoked for a reviewed plan without an approval token
- **THEN** apply is rejected before command execution

### Requirement: Tokens bind to artifact identity and committed revision

Approval tokens MUST cryptographically or structurally bind `reviewId`, `planId`, `planVersion`, and `baseDocumentRevision`.

#### Scenario: Reuse token against newer committed revision
- **WHEN** committed revision differs from token-bound revision
- **THEN** token is invalidated as stale

### Requirement: Tokens are single-use and replay-protected

A token accepted for one apply operation MUST be marked consumed and rejected on subsequent reuse.

#### Scenario: Duplicate apply request races
- **WHEN** two apply requests present the same valid token concurrently
- **THEN** exactly one request may succeed and the other is rejected as replayed/consumed

### Requirement: Token freshness checks run immediately before command apply

Freshness and staleness guards MUST execute at the final pre-commit gate, after latest committed revision is known.

#### Scenario: State changes between approval UI and apply call
- **WHEN** another command commits after user approves but before apply executes
- **THEN** pre-commit freshness check rejects the stale token

### Requirement: Stale and replay failures emit structured reasons

Token failures MUST return machine-readable reason codes (`stale_revision`, `token_expired`, `token_consumed`, `token_mismatch`).

#### Scenario: Expired token submission
- **WHEN** a token exceeds expiry policy
- **THEN** system returns `token_expired` with actionable retry guidance

### Requirement: Manual re-approval requires regenerated artifacts/tokens

After stale or replay rejection, system MUST require regeneration of a current review artifact and a newly issued token.

#### Scenario: Recover from stale approval
- **WHEN** approval fails due to stale revision
- **THEN** system requests re-preview and new approval token issuance before apply can proceed
