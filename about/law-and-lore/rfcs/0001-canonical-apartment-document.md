# RFC 0001: Canonical Apartment Document

**Status:** Accepted
**Author:** Codex
**Date:** 2026-03-24

## Summary

Define the canonical state model that represents one apartment and every editable entity inside it. All viewer state, persistence, validation, and LLM-driven edits must flow through this document.

## Motivation

The deleted prototype constructed the apartment from hardcoded runtime constants. The rebuilt foundation now proves the correct direction: a typed, stable, serializable apartment document can drive the runtime. Future editing work must extend this model rather than bypass it.

Doctrine links:
- Vision rule 1: apartment document is source of truth.
- Vision rule 2: LLM cannot mutate scene meshes directly.
- Vision rule 3: edits must be attributable and reversible.

## Design

### Document envelope

The apartment document SHALL contain:

- `schemaVersion`, `apartmentId`, and project metadata
- `shell`: footprint, openings, slabs, and shell dimensions
- `spaces`: semantic rooms with stable IDs and polygons
- `surfaces`, `entities`, and `constraints`
- `materialCatalog` and `waypoints` as supporting runtime metadata

### Entity contract

Every editable entity SHALL have stable identity, asset reference, transform, bounds, material overrides, and provenance when entity editing is introduced.

### Command contract

The document is mutated only by commands. Minimum v1 command families remain:

- `add_entity`
- `update_entity_transform`
- `update_entity_material`
- `replace_entity_asset`
- `remove_entity`
- `update_surface_material`
- `batch_apply`

Each command SHALL be deterministic, schema-validatable, and reversible.

### Persistence

The document SHALL round-trip to JSON without browser-only data structures. Derived render caches are excluded.

## Integration

- RFC 0002 defines how natural-language requests produce command plans.
- The runtime already consumes the apartment document.
- Validation runs before document mutation and before persistence commits.

## Alternatives Considered

### Direct scene graph editing

Rejected. Mesh references are not a stable product contract.

### Prompt-only regeneration of the entire scene

Rejected. This destroys reversibility, provenance, and constraint enforcement.
