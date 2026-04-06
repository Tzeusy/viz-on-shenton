# Command Engine Validation

## Purpose

Define fixed validation ordering, payload invariant enforcement, machine-readable error taxonomy, atomic batch semantics, and replay determinism for the command engine.

## Requirements

### Requirement: Fixed validation stage ordering

The command engine MUST validate proposed commands in a fixed order: schema integrity, target/catalog existence, spatial constraints, policy gates, then commit eligibility.

Source: RFC 0003
Scope: v1-mandatory

#### Scenario: Reject at schema stage
- **WHEN** a proposed command omits required command fields
- **THEN** validation fails before any target lookup or state mutation attempt

### Requirement: Command payload invariants are enforced pre-commit

The command engine MUST enforce payload invariants for IDs, transform semantics, and command-family specific fields before command execution.

Source: RFC 0003, RFC 0001
Scope: v1-mandatory

#### Scenario: Reject invalid rotation payload
- **WHEN** a transform command uses a rotation value outside the supported v1 transform contract
- **THEN** the command is rejected with a validation error and committed state remains unchanged

### Requirement: Machine-readable validation taxonomy

Validation failures MUST produce machine-readable error objects containing stable error codes, affected IDs when available, and user-displayable summaries.

Source: RFC 0003, RFC 0002
Scope: v1-mandatory

#### Scenario: Planner rejection carries typed reason
- **WHEN** an assistant plan proposes an unsupported command family
- **THEN** the validator returns a stable error code and rejection summary suitable for direct UI rendering

### Requirement: Batch application is explicit and atomic

`batch_apply` MUST declare atomic behavior where either all commands commit in order or no commands commit.

Source: RFC 0003
Scope: v1-mandatory

#### Scenario: Mid-batch constraint failure
- **WHEN** one command in a staged batch fails spatial validation
- **THEN** the full batch is rejected and the canonical document remains at the pre-batch revision

### Requirement: Reversibility and replay determinism are preserved

Each accepted command MUST persist inverse data sufficient for deterministic undo and deterministic replay on the same canonical baseline.

Source: RFC 0003, RFC 0006
Scope: v1-mandatory

#### Scenario: Replay accepted history
- **WHEN** committed history is replayed from a valid snapshot baseline
- **THEN** the resulting canonical state is deterministic and equivalent to the original committed outcome
