# RFC 0006: Snapshot Persistence, Undo/Redo, and Recovery

**Status:** Draft
**Author:** Codex
**Date:** 2026-03-25

## Summary

Define the durability contract for apartment authoring state: snapshot persistence, deterministic reload, undo/redo branch semantics, schema compatibility, and failure recovery. The goal is to preserve user trust by guaranteeing that accepted edits are recoverable, reversible, and reproducible.

This RFC turns RFC 0001 persistence intent and RFC 0002 review/apply lifecycle into explicit state and storage guarantees.

## Motivation

V1 doctrine and scope require durability as a first-class feature:

- Vision rule 1: canonical apartment document is the authority.
- Vision rule 3: every edit must be reversible and attributable.
- Vision rule 5: users must trust what changed and what was saved.
- `about/heart-and-soul/v1.md` explicitly includes undo/redo and snapshot persistence.

Without a strict persistence and history contract, reload can drift from previewed/applied intent, redo can resurrect invalid history branches, and recovery behavior becomes ad hoc.

## Design

### Persistence model

The authoritative persisted unit is `ApartmentSnapshotEnvelope`.

`ApartmentSnapshotEnvelope` SHALL contain:

- `snapshotVersion`: snapshot envelope version
- `schemaVersion`: canonical document schema version (RFC 0001)
- `snapshotId`: stable snapshot identity
- `apartmentId`
- `savedAt`
- `savedBy`: actor identity (`user` or system identity)
- `document`: full committed canonical apartment document
- `history`: committed command history needed for undo/redo continuity
- `revision`: monotonic committed revision identifier
- `integrity`: optional checksum/signature metadata for corruption detection

The envelope SHALL only represent committed state. Transient review previews are excluded unless explicitly promoted to committed history.

### Commit and snapshot invariants

Persistence invariants:

- Snapshot writes SHALL be logically atomic at the application layer.
- Snapshot reads SHALL either load a valid complete envelope or fail explicitly.
- `document` and `history` SHALL be version-consistent (same committed revision lineage).
- `revision` SHALL increase on each committed apply event.
- Reload SHALL never materialize a partial mix of old/new committed state.

### Save semantics

When save is requested:

1. Validate canonical document shape and schema compatibility.
2. Validate history-envelope consistency.
3. Build snapshot envelope from current committed revision.
4. Write envelope to persistence target.
5. Confirm write success and update save status.

If any step fails, committed in-memory state remains authoritative and unchanged.

### Load semantics

When loading a snapshot:

1. Read raw envelope data.
2. Validate envelope schema and required fields.
3. Validate document schema compatibility or migration eligibility.
4. Validate history integrity and command compatibility.
5. If all pass, install as current committed state.
6. Clear transient review state (preview/approval artifacts).

A failed load SHALL not partially install state.

### Reload guarantees

For a valid snapshot envelope, reload SHALL guarantee:

- same visible committed apartment state
- same stable entity and space identities
- same committed history sequence for undo/redo baseline
- no implicit restoration of transient preview/review state

This guarantee is deterministic replay over canonical committed data, not best-effort scene reconstruction.

### Undo/redo model

Undo/redo operates only over committed command history.

Definitions:

- `undo_stack`: committed commands available to reverse
- `redo_stack`: reversed commands available to reapply

Rules:

- Applying a new committed command appends to `undo_stack`.
- Undo pops one command from `undo_stack` and pushes onto `redo_stack`.
- Redo pops one command from `redo_stack` and reapplies to `undo_stack`.
- Any new committed command after one or more undos SHALL invalidate `redo_stack` branch.

Redo branch invalidation is mandatory to prevent applying commands against incompatible state lineage.

### History branch behavior

Branching semantics:

- History is linear in v1 at persisted boundary.
- Divergent branches are not retained as first-class objects.
- Once divergence occurs, obsolete redo entries SHALL be discarded or marked invalid.

Reason: v1 prioritizes deterministic single-user authoring over multi-branch history exploration.

### Schema versioning and migration

Snapshot compatibility SHALL be explicit:

- Equal schema version: load directly if validation passes.
- Compatible older schema: load via deterministic migration function.
- Incompatible schema: reject with explicit incompatibility reason.

Migration requirements:

- migration functions SHALL be deterministic and side-effect free
- migration outcome SHALL be validated as if freshly loaded document
- migration provenance SHALL be recorded in recovery/save metadata

### Corruption and invalid snapshot handling

If a snapshot is malformed, tampered, or incompatible:

- It SHALL be rejected or quarantined.
- It SHALL not become authoritative committed state.
- User SHALL receive explicit reason and recovery guidance.

A quarantine path MAY persist invalid artifacts for diagnostics, but never for runtime authority.

### Recovery contract

System SHALL maintain a last-known-good (LKG) committed state in memory and/or durable storage policy.

On failure:

- Save failure: retain current committed state and expose retry/export options.
- Load failure: retain current active committed state; do not replace with partial data.
- Migration failure: retain prior committed state and surface incompatibility action.

Recovery messaging SHALL be actionable, concise, and truthful.

### Persistence backends

This RFC is backend-agnostic for v1. Local persistence implementations SHALL still satisfy all invariants above.

Possible backends:

- browser-local durable store
- file export/import envelope
- optional hosted sync later

Backend choice must not alter the canonical snapshot contract.

### Observability and diagnostics

The persistence subsystem SHALL emit machine-readable events:

- `snapshot_save_started`
- `snapshot_save_succeeded`
- `snapshot_save_failed`
- `snapshot_load_started`
- `snapshot_load_succeeded`
- `snapshot_load_failed`
- `snapshot_migration_applied`
- `redo_branch_invalidated`

Events SHALL include `snapshotId` and `revision` when available.

## Integration

- Builds on RFC 0001 canonical document authority and schema versioning.
- Complements RFC 0002 by guaranteeing that approved/applied edits remain durable and explainable.
- Integrates directly with RFC 0005 review state machine:
  - committed apply transitions feed snapshot revisions
  - transient review state is excluded from persisted committed authority
- Covers OpenSpec `review-and-persistence-flow` capability set:
  - `snapshots`
  - `reload-behavior`
  - `undo-redo`
  - `failure-recovery-messaging`
- Must align with command engine contracts for deterministic replay and inverse operations.

## Alternatives Considered

### Persist only latest document without command history

Rejected. This breaks reliable undo/redo continuity and weakens attribution.

### Persist transient preview state together with committed state

Rejected for v1. This blurs trust boundaries and risks treating unapproved intent as committed truth.

### Keep redo entries after divergent new commits

Rejected. Reapplying stale branch commands against new lineage is unsafe and non-deterministic.

### Best-effort load of partially valid snapshots

Rejected. Partial restore creates silent data drift and violates authority guarantees.

## V1 Scope

In scope:

- Snapshot envelope and validation contract
- Deterministic reload guarantees
- Undo/redo linear branch semantics
- Redo invalidation after divergence
- Explicit compatibility and migration policy
- LKG recovery behavior and failure messaging hooks

Out of scope:

- Multi-user shared history merge semantics
- Arbitrary time-travel branch browsing UI
- Conflict-free replicated history graphs
- Encrypted/signed remote sync protocols beyond local integrity hooks
