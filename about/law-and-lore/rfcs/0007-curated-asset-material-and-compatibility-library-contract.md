# RFC 0007: Curated Asset, Material, and Compatibility Library Contract

**Status:** Draft
**Author:** Codex
**Date:** 2026-03-25

## Summary

Define the authoritative v1 contract for curated asset and material catalogs, compatibility rules, slot overrides, and catalog governance. This RFC turns the interior library from implied fixture data into an explicit product boundary shared by runtime, planner, validation, and persistence.

## Motivation

RFC 0001 established canonical apartment state and RFC 0002 established planner/apply boundaries, but neither defines the concrete library surface that edits are allowed to operate on.

Doctrine links:
- Vision rule 1: canonical document remains the only authority.
- Vision rule 4: spatial and compatibility constraints must be enforced.
- Vision rule 5: user trust requires explicit rejection reasons.
- V1 scope: curated furniture/material library is mandatory, marketplace-scale ingestion is deferred.

OpenSpec links:
- `curated-asset-and-material-library`
- `canonical-document-and-command-spine`
- `natural-language-edit-assistant`

Without this contract, catalog behavior drifts across UI, planner, and validator, creating mismatched “allowed options” and unstable persistence.

## Design

### Library authority boundary

- The v1 library SHALL be finite and curated.
- All asset/material references in commands SHALL resolve through catalog IDs.
- Runtime and planner SHALL NOT invent uncatalogued entries.
- Catalog data SHALL be renderer-agnostic product data, not mesh-internal identifiers.

### Asset catalog entry contract

Each asset entry SHALL contain, at minimum:

- identity: `assetId`, stable across revisions
- lifecycle metadata: `status` (`draft|approved|retired`), `revision`, `provenance`
- display metadata: `name`, `kind`, `aliases`, `styleTags`
- geometry metadata: `widthM`, `depthM`, `heightM`
- placement metadata: allowed space classes, anchor requirements, clearance hints
- slot metadata: declared customizable slots and supported material families
- compatibility references: matrix key(s) used by validation

Normative rules:

- `assetId` uniqueness is global within the catalog.
- `retired` assets SHALL remain resolvable for historical snapshots but SHALL NOT appear in normal v1 suggestions.
- Assets without required placement metadata SHALL be rejected at catalog-validation time.

### Material catalog entry contract

Each material entry SHALL contain, at minimum:

- identity: `materialId`, stable across revisions
- lifecycle metadata: `status`, `revision`, `provenance`
- display metadata: `name`, `family`, `aliases`, `styleTags`, `colorDescriptors`
- application metadata: supported slot families and/or asset kinds
- rendering metadata: canonical texture/color fields required by runtime
- compatibility references: matrix key(s) used by validation

Normative rules:

- `materialId` uniqueness is global within the catalog.
- Materials lacking explicit application metadata SHALL be rejected.
- `retired` materials SHALL remain loadable for old snapshots but excluded from new recommendations.

### Compatibility matrix contract

Compatibility SHALL be defined as explicit data, not inferred heuristics.

Matrix dimensions SHALL support:

- asset kind or asset ID
- slot name / slot family
- material family or material ID
- optional room/space restrictions
- optional policy flags (`requires-review`, `forbid-auto-apply`)

Normative rules:

- Any asset/material proposal without a matching compatibility rule SHALL fail validation.
- Compatibility evaluation SHALL run before document mutation.
- Compatibility failures SHALL emit machine-readable reasons suitable for assistant messaging.

### Slot override contract

Slot overrides are first-class, serializable state.

- Overrides SHALL only target declared slots on the target entity/surface.
- Overrides SHALL reference catalog material IDs or approved direct color primitives defined by product policy.
- Unknown slot names SHALL be rejected; implicit slot creation is forbidden.
- Persisted overrides SHALL survive save/load and re-render deterministically.

### Discovery and ranking contract

Discovery metadata SHALL be shared between UI and planner.

- Search/filtering SHALL use declared metadata (aliases, style tags, dimensions, room fit).
- Ranking SHALL be metadata-driven and deterministic for identical context input.
- Suggestions SHALL include stable IDs and user-readable labels.
- Planner grounding SHALL use the same candidate set policy used by UI.

### Catalog governance boundary

Catalog changes are product data changes and SHALL pass a governance gate.

- Required gate checks: schema validity, ID uniqueness, compatibility integrity, required metadata completeness.
- Governance MUST track provenance and approval status per entry.
- Incompatible catalog changes that break existing persisted state SHALL be blocked unless accompanied by migration policy.

### Validation and command integration

- Command validation SHALL resolve asset/material IDs against approved catalog state.
- Placement and transform validation SHALL consume placement metadata and compatibility policy.
- Planner risk classification SHALL consider compatibility ambiguity and review flags from matrix policy.
- Batch command application SHALL fail atomically if any library reference is invalid.

## Integration

- Extends RFC 0001 document authority by defining authoritative library substructures.
- Refines RFC 0002 planner loop by constraining candidate generation and ambiguity handling.
- Aligns with OpenSpec:
  - `curated-asset-and-material-library/specs/asset-catalog/spec.md`
  - `curated-asset-and-material-library/specs/material-catalog/spec.md`
  - `curated-asset-and-material-library/specs/compatibility-and-slot-overrides/spec.md`
  - `curated-asset-and-material-library/specs/discovery-and-filtering/spec.md`
  - `curated-asset-and-material-library/specs/library-governance/spec.md`
- Provides library policy inputs to command-validation and planner contracts in downstream RFCs.

## Alternatives Considered

### Treat catalog as runtime-only fixture data

Rejected. This breaks traceability, planner/runtime parity, and persistence safety.

### Allow unrestricted user-imported assets in v1

Rejected. Conflicts with finite curated v1 scope and introduces unbounded validation complexity.

### Infer compatibility from naming/style tags

Rejected. Non-deterministic and too fragile for trust-preserving edit workflows.

## V1 Scope

Included in v1:

- finite, curated asset and material catalogs
- explicit compatibility matrix and slot override contract
- shared discovery metadata for UI and planner grounding
- governance checks that prevent invalid library data from reaching runtime/planner

Deferred beyond v1:

- open marketplace ingestion
- arbitrary user-uploaded asset pipelines
- automated generative creation of uncatalogued assets/materials
- multi-user moderation workflow for catalog curation
