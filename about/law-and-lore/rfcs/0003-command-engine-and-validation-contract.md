# RFC 0003: Command Engine and Validation Contract

**Status:** Draft
**Author:** Codex
**Date:** 2026-03-25

## Summary

Define the authoritative mutation contract for apartment state.

This RFC specifies:

- the normative command taxonomy for v1,
- deterministic command-application semantics,
- a fixed validation pipeline,
- reversible history requirements,
- and a machine-readable failure model for downstream planner/runtime integrations.

RFC 0001 establishes that the canonical apartment document is the only authority. This RFC defines how that authority may be changed safely and reproducibly.

## Motivation

The project doctrine requires deterministic, trustworthy editing over canonical state.

Doctrine links:

- Vision rule 1: canonical apartment document is the source of truth.
- Vision rule 2: LLM emits structured intents and never mutates meshes directly.
- Vision rule 3: every edit is attributable and reversible.
- Vision rule 4: edits must respect spatial constraints.
- Vision rule 5: user trust requires explicit reject reasons.

V1 scope links:

- `about/heart-and-soul/v1.md` requires place/move/rotate/resize/recolor/remove edit families.
- `about/heart-and-soul/v1.md` requires collision, room-boundary, opening-clearance, and unsupported-asset rejection.
- `about/heart-and-soul/v1.md` requires deterministic reproduction after save/reload.

Current code already enforces important parts of this contract (`applyApartmentCommand`, validation-before-mutation, inverse history). However, these behaviors currently live mostly in implementation and tests rather than stable law-and-lore text.

## Design

### 1. Command authority model

1. The command engine is the only permitted write path to committed apartment state.
2. Renderer-side object edits, planner-side freeform patches, and ad hoc JSON mutation are forbidden write paths.
3. Every committed mutation MUST have one explicit command record and one explicit inverse record.

### 2. Command taxonomy

The following command families are normative for v1 command language:

- `add_entity`
- `update_entity_transform`
- `update_entity_material`
- `remove_entity`
- `replace_entity_asset`
- `update_surface_material`
- `batch_apply`

Implementation note:

- Current runtime foundation fully implements the first four families.
- Remaining families are planned and MUST be introduced as new typed commands, never as hidden side effects.

### 3. Command payload contract

All commands MUST satisfy these invariants before mutation:

- target references (`entityId`, `surfaceId`, `spaceId`, `assetId`, `materialId`) are stable IDs, never renderer handles;
- payload fields are schema-valid for the command type;
- omitted optional fields mean "no change" and MUST NOT be interpreted as nullification;
- command payload must be serializable to canonical JSON history.

Transform-specific contract:

- rotation normalization for furniture follows quarter-turn semantics (`0`, `90`, `180`, `270`) in v1 baseline;
- unsupported transform modes fail validation explicitly;
- anchor-space changes must preserve containment and constraint validity.

### 4. Deterministic application contract

Given identical input document state and identical command payload:

- apply result MUST be identical,
- produced inverse command MUST be identical in effect,
- produced history entry shape MUST be identical.

No non-deterministic sources (clock-based randomness, renderer state, floating prompt text) may alter command outcomes.

### 5. Validation pipeline (fixed order)

Validators MUST run in this order:

1. **Schema validation**
2. **Target existence and referential integrity**
3. **Catalog legality** (asset/material IDs and slot compatibility)
4. **Spatial constraints** (shell containment, anchor-space containment, opening clearance, collision rules)
5. **Policy gates** (v1 scope boundaries and unsupported features)

Mutation MUST NOT occur if any phase fails.

### 6. Spatial constraint contract

For v1 baseline, spatial validation SHALL include at least:

- placement point inside apartment shell,
- placement point inside declared anchor space,
- opening-clearance constraints by declared distance,
- overlap rejection against existing entities,
- asset existence and dimensions from catalog metadata.

Circulation-grade and door-swing-grade constraints are allowed as extensions but are out of mandatory baseline unless specified by future amendment.

### 7. History and reversibility

Each successful command apply MUST append one history entry containing:

- forward command payload,
- inverse command payload sufficient for deterministic undo,
- metadata slot for provenance envelope (request source, planner identifiers, timestamps), even if some fields are initially null.

Undo contract:

- undo pops the latest committed history entry,
- applies inverse mutation without creating a second forward history entry,
- yields deterministic prior state reconstruction.

Redo and branch invalidation semantics are defined by RFC 0006.

### 8. Error model

Validation and apply failures SHALL be emitted as machine-readable errors with at least:

- `code` (stable enum-like identifier),
- `message` (user-displayable summary),
- `target` (entity/surface/field reference),
- `phase` (pipeline step),
- `details` (optional structured payload).

Example codes (non-exhaustive):

- `ERR_UNKNOWN_ENTITY`
- `ERR_UNKNOWN_ASSET`
- `ERR_OUTSIDE_SHELL`
- `ERR_OUTSIDE_ANCHOR_SPACE`
- `ERR_OPENING_CLEARANCE`
- `ERR_ENTITY_OVERLAP`
- `ERR_UNSUPPORTED_COMMAND`
- `ERR_SCHEMA_INVALID`

Exception-string-only failures are not sufficient for planner/runtime integration long term.

### 9. Batch semantics

`batch_apply` MUST be explicit about atomicity in v1:

- default mode: atomic all-or-nothing apply,
- if any command fails validation, committed state remains unchanged,
- batch response includes first failure and optional per-command diagnostics.

Partial-commit batch modes are out of scope for v1 baseline unless introduced via amendment.

### 10. Security and trust boundary notes

- Command inputs from assistant/planner are untrusted until validated.
- Runtime affordances may stage candidate commands, but only command-engine validation may authorize commit.
- Command executor remains deterministic and browser-independent by design.

## Integration

- **RFC 0001**: this RFC refines RFC 0001 command and persistence statements into executable subsystem contracts.
- **RFC 0002**: planner/apply loop MUST use this validator/executor as the sole mutation gate.
- **OpenSpec: canonical-document-and-command-spine**: primary normative capability alignment.
- **OpenSpec: review-and-persistence-flow**: relies on command-level reversibility and machine-readable failures.
- **OpenSpec: natural-language-edit-assistant**: consumes structured error codes and command contracts for reviewable plans.

Related files and behavior:

- `src/domain/apartment-commands.ts`
- `tests/domain/apartment-commands.test.ts`

## Alternatives Considered

### Direct renderer mutation with optional backfill to document

Rejected. Violates doctrine rule 1 and creates dual authority with inevitable drift.

### Planner emits final JSON patches instead of typed commands

Rejected. Patch shape is too unconstrained for safety, invertibility, and error taxonomy.

### Best-effort apply that commits valid subparts of a command

Rejected for v1. Partial mutation without clear state-machine semantics harms trust and undo determinism.

## V1 Scope

### In scope

- deterministic command execution for v1 edit families,
- fixed validation pipeline,
- reversible history entries,
- machine-readable validation errors,
- explicit unsupported-command rejection.

### Out of scope

- multi-user conflict resolution and merge semantics,
- unconstrained free-rotation and continuous-collision solvers,
- non-atomic partial commit semantics for complex transactional edits,
- direct assistant execution bypassing validator/executor.

