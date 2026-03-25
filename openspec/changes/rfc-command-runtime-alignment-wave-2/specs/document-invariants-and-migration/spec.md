# Document Invariants and Migration Spec

### Requirement: Canonical identity uniqueness and referential integrity

The canonical apartment document MUST enforce globally unique stable IDs for all committed entities, spaces, surfaces, and catalog references, and MUST reject snapshots with dangling references.

Source: RFC 0003, RFC 0006
Scope: v1-mandatory

#### Scenario: Reject dangling asset reference
- **WHEN** a loaded snapshot contains an entity referencing a non-existent `assetId`
- **THEN** the snapshot is rejected or quarantined before it can become committed authoritative state

### Requirement: Deterministic schema version declaration

Every persisted canonical document MUST carry explicit schema version metadata and MUST route through a deterministic migration decision (`apply migration`, `accept as-is`, or `reject as incompatible`).

Source: RFC 0006, RFC 0001
Scope: v1-mandatory

#### Scenario: Load legacy document version
- **WHEN** a snapshot from an older supported schema version is opened
- **THEN** the system follows the declared migration policy and produces an explicit compatibility outcome

### Requirement: Migration idempotence and reproducibility

Schema migrations MUST be idempotent and deterministic such that re-running migration on already-migrated state produces no additional semantic changes.

Source: RFC 0006, RFC 0003
Scope: v1-mandatory

#### Scenario: Re-run migration pipeline
- **WHEN** migration logic is executed twice on the same compatible snapshot input
- **THEN** the resulting canonical state remains semantically identical after the first successful migration

### Requirement: Migration provenance and revision trace

Applied migrations MUST record migration provenance including source schema, target schema, migration identifier, and resulting revision metadata for auditability.

Source: RFC 0006, RFC 0003
Scope: v1-mandatory

#### Scenario: Audit upgraded snapshot
- **WHEN** a maintainer inspects a migrated snapshot lineage
- **THEN** the system can show which migration rule changed the state and what revision boundary it produced

### Requirement: Incompatible-state quarantine behavior

Documents that fail invariant checks or migration compatibility MUST be quarantined from normal load/apply paths and MUST NOT be partially accepted as authoritative state.

Source: RFC 0006, RFC 0005
Scope: v1-mandatory

#### Scenario: Incompatible version gate
- **WHEN** a snapshot declares an unsupported major schema version
- **THEN** the system quarantines the input and preserves last-known-good committed state

### Requirement: Post-migration invariant revalidation

After any migration, the system MUST rerun canonical invariant validation before exposing the migrated document to runtime, planner, or persistence commit paths.

Source: RFC 0003, RFC 0006
Scope: v1-mandatory

#### Scenario: Migration introduces invalid reference
- **WHEN** migration output violates a canonical integrity rule
- **THEN** the output is rejected and never promoted to committed state
