# Command Engine

## Purpose

Ensure all apartment edits are deterministic, validated, reversible commands over canonical state, with machine-readable feedback for downstream layers.

## Requirements

### Requirement: Deterministic edit commands

All apartment edits MUST be represented as deterministic commands over canonical apartment state.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Replay accepted edits
- **WHEN** the system replays accepted edits from history
- **THEN** the same final apartment state is produced deterministically

### Requirement: Bounded v1 command families

The v1 command engine MUST support entity placement, transform updates, asset replacement, material updates, entity removal, surface material updates, and batch application of validated edits.

Source: RFC 0001, `about/heart-and-soul/v1.md`
Scope: v1-mandatory

#### Scenario: Apply a living room edit request
- **WHEN** a user asks to place, move, recolor, replace, or remove a supported object or finish
- **THEN** the resulting approved change maps to one or more supported command families

### Requirement: Constraint-aware validation before mutation

The command engine MUST validate schema correctness, asset availability, spatial constraints, and target existence before mutating committed apartment state.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reject an invalid transform
- **WHEN** a transform command would place a furniture object outside its allowed room or overlapping a blocked area
- **THEN** the command is rejected before committed state changes

### Requirement: Reversible history entries

Every applied command MUST record enough inverse information to support deterministic undo and redo.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Undo an accepted change
- **WHEN** the user undoes the most recent accepted change
- **THEN** the command engine restores the previous committed state without inventing ad hoc repair logic

### Requirement: Machine-readable validation results

The command engine MUST emit validation failures in a machine-readable form that downstream runtime and assistant layers can turn into user-facing explanations.

Source: RFC 0001, RFC 0002
Scope: v1-mandatory

#### Scenario: Surface a planner rejection reason
- **WHEN** a planner proposes an unsupported or invalid command
- **THEN** the executor returns structured failure details that can be displayed without reinterpreting raw exception text
