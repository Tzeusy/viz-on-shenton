# RFC 0011: Catalog Lifecycle and Substitution Safety Contract

**Status:** Draft
**Author:** Codex
**Date:** 2026-03-25

## Summary

Define the v1 contract for catalog lifecycle transitions, retirement behavior, substitution safety, and snapshot compatibility across asset/material catalog revisions.

RFC 0007 defines the curated catalog model and compatibility rules. This RFC defines how catalog state evolves over time without breaking persistence trust, planner/runtime parity, or deterministic replay.

## Motivation

The project now has strong catalog authority and compatibility contracts, but lifecycle operations still risk drift:

- retired entries may disappear from suggestions and accidentally break snapshot reload,
- planner and UI may diverge on "active" candidate sets after catalog updates,
- substitution/remap behavior may become implicit instead of explicit and reviewable,
- catalog revision provenance may be too weak for deterministic audit/replay.

Doctrine links:

- Vision rule 1: canonical authority and deterministic state.
- Vision rule 5: explicit and truthful user trust behavior.

V1 scope links:
- `about/heart-and-soul/v1.md`: curated v1 library with deterministic persistence/reload behavior.

## Design

### 1. Catalog revision authority

Catalog state SHALL be versioned as explicit revisions (`catalogRevision`), with immutable release manifests for approved v1 surfaces.

Each release manifest SHALL include:

- revision ID,
- effective timestamp,
- approved entry set,
- retired entry set,
- compatibility matrix revision references,
- provenance metadata.

### 2. Lifecycle transitions

Catalog entries SHALL move through explicit lifecycle states:

- `draft`
- `approved`
- `retired`

Normative rules:

- only `approved` entries appear in normal v1 suggestion flows,
- `retired` entries remain resolvable for historical snapshot replay,
- hard-delete of entries referenced by persisted snapshots is forbidden in v1 baseline.

### 3. Snapshot compatibility binding

Persisted apartment snapshots SHALL retain catalog linkage metadata sufficient to reproduce historical committed appearance and semantics.

At minimum:

- snapshot references the effective `catalogRevision`,
- entity/material references remain resolvable even when later retired,
- unresolved catalog references trigger explicit recovery/failure handling, never silent substitution.

### 4. Substitution/remap safety

Entry substitution (for example, retired entry replacement) SHALL be explicit policy data, never silent runtime guessing.

Substitution contract:

- substitution rules are versioned and reviewable,
- substitutions are opt-in for migration paths or user-approved remediation,
- any automatic substitution path MUST emit provenance and reason codes,
- substitutions that materially change user-visible results MUST route through review before commit.

### 5. Planner/runtime/UI parity

Planner candidate generation and UI candidate presentation SHALL consume the same effective catalog policy snapshot:

- same approved-entry filter,
- same retirement handling,
- same compatibility matrix revision,
- deterministic ordering for equivalent inputs.

Cross-surface mismatch between planner and UI candidate sets is non-compliant.

### 6. Governance and release gates

Catalog revision publication SHALL be blocked unless these gates pass:

1. schema validity and required metadata completeness
2. ID uniqueness and referential integrity
3. compatibility matrix integrity
4. historical snapshot resolvability checks
5. substitution-policy integrity checks

Failures SHALL emit machine-readable governance reason codes.

### 7. Failure semantics

Required failure classes:

- `ERR_CATALOG_REVISION_UNRESOLVED`
- `ERR_RETIRED_REFERENCE_UNRESOLVED`
- `ERR_SUBSTITUTION_POLICY_INVALID`
- `ERR_POLICY_PARITY_MISMATCH`

Catalog-lifecycle failures SHALL preserve last-known-good committed state and guide user/operator recovery.

## Integration

- Extends RFC 0007 with lifecycle-evolution and parity contracts.
- Depends on RFC 0006 for snapshot durability/reload guarantees.
- Depends on RFC 0003 for deterministic validation/failure semantics.
- Depends on RFC 0008/RFC 0009 for planner envelope parity and truthful assistant messaging.
- Operationalized by OpenSpec `rfc-library-lifecycle-alignment-wave-3`.

## Alternatives Considered

### Allow implicit substitutions on missing/retired entries

Rejected. Silent substitution breaks trust and deterministic replay guarantees.

### Hard-delete retired entries once hidden from suggestions

Rejected. Historical snapshot reload and provenance audit require resolvability.

### Let planner and UI maintain separate candidate policies

Rejected. This causes conflicting expectations and inconsistent review/apply behavior.

## V1 Scope

In scope:

- explicit catalog revision manifests
- lifecycle-state transitions and retirement behavior
- snapshot compatibility linkage to catalog revisions
- explicit substitution policy contract
- planner/runtime/UI catalog-parity requirements
- governance gates for revision publication

Out of scope:

- multi-tenant catalog governance workflows
- marketplace ingestion and external moderation systems
- autonomous style-optimization substitutions without user review
- cross-project shared-catalog federation
