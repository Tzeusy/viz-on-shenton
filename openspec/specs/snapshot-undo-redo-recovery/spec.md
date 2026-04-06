# Snapshot, Undo/Redo, and Recovery

## Purpose

Define snapshot envelope persistence, deterministic reload, redo branch invalidation, corrupt snapshot quarantine, and last-known-good recovery behavior.

## Requirements

### Requirement: Snapshot envelope persists committed state and history

The system MUST persist snapshots as an envelope containing committed canonical document, committed command history, snapshot metadata, and schema/snapshot version identifiers.

Source: RFC 0006, RFC 0001
Scope: v1-mandatory

#### Scenario: Save current apartment state
- **WHEN** a user saves after accepted edits
- **THEN** the persisted snapshot includes both the committed document and matching committed history lineage

### Requirement: Deterministic reload from valid snapshot

Loading a valid snapshot MUST reproduce the same committed visible state deterministically and MUST NOT restore transient preview/review artifacts as committed state.

Source: RFC 0006, RFC 0005
Scope: v1-mandatory

#### Scenario: Reload after prior preview session
- **WHEN** the user reloads from a valid saved snapshot
- **THEN** committed entities/materials/history are restored while transient review state is cleared

### Requirement: Redo branch invalidation after divergence

After an undo, committing a new command MUST invalidate redo entries from the abandoned branch.

Source: RFC 0006, RFC 0001
Scope: v1-mandatory

#### Scenario: Diverge after undo
- **WHEN** the user undoes command N and applies a different command
- **THEN** redo for the old post-N branch is no longer offered

### Requirement: Corrupt or incompatible snapshots are quarantined

Snapshots that fail schema, integrity, or compatibility checks MUST be rejected as authority and quarantined with explicit failure reasons.

Source: RFC 0006, RFC 0001
Scope: v1-mandatory

#### Scenario: Load malformed snapshot
- **WHEN** a snapshot cannot pass envelope or schema validation
- **THEN** the system refuses load, preserves current valid state, and records quarantine diagnostics

### Requirement: Last-known-good recovery is preserved

On save/load failure, the system MUST preserve and recover the last-known-good committed state with actionable user-facing recovery guidance.

Source: RFC 0006, RFC 0005
Scope: v1-mandatory

#### Scenario: Persistence backend write failure
- **WHEN** snapshot write fails mid-operation
- **THEN** committed in-memory state remains authoritative and the user receives a concrete retry/recovery path
