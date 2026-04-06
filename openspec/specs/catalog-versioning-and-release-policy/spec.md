# Catalog Versioning and Release Policy

## Purpose

Ensure catalog revisions used by v1 editing flows are explicit, immutable, validated, and stable across planning/apply cycles.

## Requirements

### Requirement: Catalog revisions are explicit and immutable once published

Catalog policy used by v1 editing flows MUST be represented by explicit `catalogRevision` manifests that are immutable once published.

Source: RFC 0011, RFC 0007
Scope: v1-mandatory

#### Scenario: Publish a new approved catalog revision
- **WHEN** maintainers approve a new catalog release
- **THEN** the system publishes one immutable manifest with revision ID, approved entries, retired entries, and compatibility references

### Requirement: Lifecycle transitions are bounded and governed

Catalog entries MUST transition only through declared lifecycle states (`draft`, `approved`, `retired`) and MUST NOT hard-delete entries that remain referenced by valid snapshots.

Source: RFC 0011, RFC 0006
Scope: v1-mandatory

#### Scenario: Retire a catalog material still used by older snapshots
- **WHEN** a material is moved from `approved` to `retired`
- **THEN** the material is removed from default new suggestions but remains resolvable for historical snapshot replay

### Requirement: Release-gate validation is required before publication

A catalog revision MUST NOT be published unless schema integrity, ID uniqueness, compatibility integrity, and historical resolvability gates pass.

Source: RFC 0011, RFC 0003
Scope: v1-mandatory

#### Scenario: Reject invalid catalog revision
- **WHEN** a proposed revision contains broken compatibility references
- **THEN** publication is blocked with machine-readable governance reasons

### Requirement: Active policy snapshot is stable for one planning/apply cycle

Planner, validator, and UI flows for one user request cycle MUST resolve against one consistent effective catalog revision snapshot.

Source: RFC 0011, RFC 0008
Scope: v1-mandatory

#### Scenario: Start planning while a newer catalog revision is available
- **WHEN** a request is grounded against revision `R`
- **THEN** planning/validation/review for that request remain bound to `R` unless explicitly refreshed
