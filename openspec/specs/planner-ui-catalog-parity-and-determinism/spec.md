# Planner/UI Catalog Parity and Determinism

## Purpose

Ensure planner and UI candidate generators use identical policy surfaces for the same request context, with deterministic ordering and explicit failure on parity mismatch.

## Requirements

### Requirement: Planner and UI candidate sets share one policy surface

For identical request context and effective catalog revision, planner and UI candidate generators MUST use the same approved/retired filters and compatibility policy.

Source: RFC 0011, RFC 0008
Scope: v1-mandatory

#### Scenario: Compare candidate set for one request
- **WHEN** planner and UI evaluate the same "replace sofa" context
- **THEN** they produce semantically equivalent candidate pools under the same policy snapshot

### Requirement: Candidate ordering is deterministic

Candidate ordering MUST be deterministic for identical context input and policy revision so review behavior is reproducible.

Source: RFC 0011, RFC 0009
Scope: v1-mandatory

#### Scenario: Re-run same request with unchanged inputs
- **WHEN** the user repeats an equivalent request against unchanged state
- **THEN** candidate ordering remains consistent

### Requirement: Parity mismatches are explicit failures

If planner/runtime/UI detect policy-parity mismatch for a request cycle, the flow MUST fail safely with explicit reason rather than applying inconsistent candidates.

Source: RFC 0011, RFC 0003
Scope: v1-mandatory

#### Scenario: Planner references candidate hidden in UI policy
- **WHEN** planner output includes an entry filtered out by current UI policy snapshot
- **THEN** the system rejects or restages the plan with a parity-mismatch reason

### Requirement: User-facing state remains truthful under parity failures

Parity failures MUST use truthful assistant/runtime state language and actionable next-step guidance.

Source: RFC 0011, RFC 0009, `about/heart-and-soul/vision.md` rule 5
Scope: v1-mandatory

#### Scenario: Policy revision changes mid-session
- **WHEN** a request cycle becomes invalid due to policy parity drift
- **THEN** the user sees explicit non-commit status and guidance to refresh/review
