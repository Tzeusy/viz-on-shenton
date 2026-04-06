# Approval Flow

## Purpose

Gate non-trivial and ambiguous edits behind explicit user approval, ensuring that high-impact changes are reviewed before being committed to the canonical apartment state.

## Requirements

### Requirement: Review before apply for non-trivial edits

The system MUST require explicit approval before applying ambiguous or high-impact edit plans.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Review a risky placement
- **WHEN** an edit plan could affect collisions, circulation, or multiple plausible targets
- **THEN** the system presents a reviewable change summary instead of auto-applying

### Requirement: Apply approval to canonical state

The system MUST apply approved edits through deterministic commands against the apartment document.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Accept a review
- **WHEN** the user approves a previewed edit
- **THEN** the system validates the underlying command and commits it to the canonical apartment document

### Requirement: Reject unsafe approval

The system MUST refuse approval if the preview is stale, invalid, or no longer compatible with the current apartment state.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Approve after state drift
- **WHEN** the apartment changed after a preview was staged
- **THEN** the system rejects the approval and asks the user to re-preview
