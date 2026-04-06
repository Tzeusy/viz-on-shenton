# Review and Approval State Machine

## Purpose

Define the explicit review state machine for non-trivial edits, enforce risk-tier gating, bind approval to fresh preview artifacts, maintain preview/committed separation, and record review outcome audit data.

## Requirements

### Requirement: Explicit review state machine

The system MUST represent non-trivial edit review with explicit states and transitions (`idle`, `proposed`, `preview_ready`, `awaiting_approval`, `approved`, `applied`, `rejected`, `cancelled`, `stale`, `failed`).

Source: RFC 0005, RFC 0002
Scope: v1-mandatory

#### Scenario: Move from proposal to approval
- **WHEN** the planner emits a medium- or high-risk plan
- **THEN** the system enters a review state and transitions through `preview_ready` to `awaiting_approval` before any apply attempt

### Requirement: Risk-tier gating before apply

The system MUST enforce risk-tier policy before apply: low risk MAY auto-apply (if policy allows), medium risk MUST require explicit review, and high risk MUST require explicit user approval.

Source: RFC 0005, RFC 0002
Scope: v1-mandatory

#### Scenario: High-risk layout change
- **WHEN** a request produces a high-risk multi-entity plan
- **THEN** the plan cannot be committed until explicit approval is recorded

### Requirement: Approval must target a fresh preview artifact

Approval MUST be bound to a specific review artifact/version and MUST fail if the committed apartment revision has changed since preview generation.

Source: RFC 0005, RFC 0001
Scope: v1-mandatory

#### Scenario: Approve after committed-state drift
- **WHEN** a user attempts approval after another command changed committed state
- **THEN** the system marks the preview stale and rejects the approval attempt

### Requirement: Preview and committed state separation

Pending preview state MUST remain separate from committed apartment state, and review cancellation MUST not mutate committed state.

Source: RFC 0005, RFC 0001
Scope: v1-mandatory

#### Scenario: Cancel staged review
- **WHEN** the user cancels a staged review
- **THEN** the preview artifact is discarded and committed document/history remain unchanged

### Requirement: Review outcome audit record

The system MUST record review outcome metadata for each terminal review state (`applied`, `rejected`, `cancelled`, `stale`, `failed`) including risk tier, target summary, and reason codes.

Source: RFC 0005, RFC 0008
Scope: v1-mandatory

#### Scenario: Reject ambiguous plan
- **WHEN** a review ends in rejection
- **THEN** an outcome record is persisted with explicit rejection reason codes and no committed mutation
