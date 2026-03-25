# RFC 0004: Runtime Projection, Selection, and Preview Contract

**Status:** Draft
**Author:** Codex
**Date:** 2026-03-25

## Summary

Define the runtime contract for projecting canonical apartment state into an interactive editor scene, including:

- committed-state rendering,
- preview-state rendering,
- stable runtime-to-document identity mapping,
- selection-context emission for planner grounding,
- and editor feedback guarantees that preserve user trust.

RFC 0001 defines canonical authority and RFC 0002 defines planner/apply boundaries. This RFC defines runtime obligations at that boundary.

## Motivation

Doctrine and v1 scope require a viewer/editor that is deterministic, trustworthy, and grounded in canonical IDs.

Doctrine links:

- Vision rule 1: renderer is a projection, not an authority.
- Vision rule 2: LLM/planner does not mutate meshes directly.
- Vision rule 5: user must see what is planned versus committed.
- Vision rule 6: editability and consistency outrank photoreal polish.

V1 scope links:

- `about/heart-and-soul/v1.md` requires browser viewer/editor with direct selection.
- `about/heart-and-soul/v1.md` requires plan/review/apply loop for non-trivial edits.
- `about/heart-and-soul/v1.md` requires deterministic scene reproduction.

Current code already establishes key patterns (`buildApartmentScene`, `selectionContext`, preview objects derived from command application). This RFC turns those patterns into enforceable contracts.

## Design

### 1. Projection authority and data flow

1. Runtime scene construction SHALL consume canonical apartment document state.
2. Runtime SHALL NOT become an alternate source of truth for committed entities/surfaces.
3. Preview rendering may use transient runtime state, but committed-state mutation remains command-engine owned (RFC 0003).

### 2. Scene build output contract

A scene build operation SHALL return, at minimum:

- `scene`: rendered Three.js scene graph,
- `entityObjects`: map from stable entity IDs to committed render objects,
- `selectableObjects`: list of pickable objects for direct selection,
- `previewObjects`: list of transient preview objects,
- `selectionContext`: stable target context for downstream planner/runtime consumers.

`selectionContext` baseline fields:

- `selectedEntityId | null`
- `selectedAnchorSpaceId | null`
- `selectedAssetId | null`

### 3. Runtime identity bridge contract

Every selectable committed runtime object MUST expose document identity metadata sufficient to round-trip user selection back to canonical state.

Required baseline metadata:

- `entityId`
- `anchorSpaceId`
- `assetId`

Forbidden identity references:

- renderer object names as authority,
- array index positions as authority,
- ephemeral object pointers serialized into planner context.

### 4. Selection lifecycle contract

Selection behavior MUST follow deterministic lifecycle rules:

- selecting a new target updates `selectionContext` immediately,
- deleting or replacing the selected target invalidates or remaps selection explicitly,
- clear-selection sets selection state to null equivalents,
- selection changes clear stale preview intents by default.

The runtime MUST never leave selection pointing to a non-existent canonical target.

### 5. Committed vs preview separation

Committed and preview layers MUST be structurally and visually distinct.

Required guarantees:

- previewing a command never mutates committed canonical state,
- preview objects are explicitly tagged as preview artifacts,
- clearing preview removes preview artifacts without side effects on committed layer,
- apply operation promotes validated command outcome to committed layer through command engine.

Preview-generation contract:

- runtime preview for additive/transform/material commands SHALL be derived from applying the same typed command semantics against cloned canonical state,
- preview for removals SHALL clearly signal deletion target while preserving committed state until approval/apply.

### 6. Editor feedback contract

Runtime/HUD feedback MUST let users distinguish at all times:

- what is currently selected,
- what is previewed but uncommitted,
- what is committed.

Required user-visible states:

- `editor-ready` (no pending preview),
- `preview-staged`,
- `preview-blocked` with reason,
- post-apply committed state.

### 7. Navigation for authoring

Navigation controls SHALL prioritize spatial inspection for edit decisions.

Baseline requirements:

- user can inspect room-scale geometry and placed entities from multiple viewpoints,
- recenter behavior can target selected entity context,
- navigation constraints avoid disorienting camera states that compromise review quality.

Photoreal camera/post effects are optional and SHALL NOT compromise authoring clarity.

### 8. Failure handling

Runtime failures at this layer MUST be explicit and non-destructive:

- missing catalog asset for committed object must fail with explicit diagnostic and no silent placeholder commit,
- invalid selection target resolution must clear selection safely,
- preview generation failures must keep committed scene intact and return reason to UI.

### 9. Determinism requirements

Given identical canonical document and identical scene-build options:

- runtime identity mapping output SHALL be equivalent,
- selection context output SHALL be equivalent,
- preview object target resolution SHALL be equivalent.

Rendering-material noise (e.g., GPU precision variance) is acceptable so long as semantic identity and edit states remain deterministic.

### 10. Extension points and boundaries

Allowed extensions:

- richer selection context fields (viewport rays, camera frustum summary, visible entity set IDs),
- additional preview decorations,
- additional selectable target kinds (surfaces, openings) with stable IDs.

Disallowed in v1 baseline:

- direct in-scene mesh edits that bypass command layer,
- implicit selection inference without canonical IDs,
- hidden auto-apply behavior from UI preview actions.

## Integration

- **RFC 0001**: runtime remains projection over canonical document authority.
- **RFC 0002**: request lifecycle steps 2, 5, and 6 depend on this runtime contract for grounded context and reviewable diff display.
- **RFC 0003**: preview/apply paths consume typed command semantics and validation results.
- **OpenSpec: editor-runtime-and-selection**: this RFC is the law-and-lore contract for that capability change.
- **OpenSpec: review-and-persistence-flow**: preview/approval and reload semantics depend on committed-vs-preview separation.
- **OpenSpec: natural-language-edit-assistant**: deictic intent resolution depends on stable selection context.

Related implementation references:

- `src/scene/build-scene.ts`
- `src/app/create-viewer-app.ts`
- `tests/scene/build-scene.test.ts`

## Alternatives Considered

### Treat runtime scene graph as mutable authority and sync back later

Rejected. Violates doctrine rule 1 and creates drift between committed data and visible scene.

### Represent selection solely by renderer object identity

Rejected. Object references are not stable across rebuild/reload and cannot serve planner contracts.

### Render preview by ad hoc visual heuristics only

Rejected. Preview must represent real command outcomes to preserve trust in apply behavior.

### Collapse committed and preview visuals into one layer for simplicity

Rejected. Violates user-trust requirement to distinguish staged versus committed changes.

## V1 Scope

### In scope

- scene projection from canonical document,
- stable runtime identity metadata for selection,
- deterministic selection context emission,
- explicit preview layer separated from committed state,
- preview/apply behavior aligned with command semantics,
- authoring-first navigation and feedback semantics.

### Out of scope

- multi-user co-edit presence and collaborative cursors,
- mobile-first touch authoring UX,
- photoreal rendering pipelines beyond believable editor feedback,
- runtime execution of unvalidated planner output.

