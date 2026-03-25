# Project Direction

## Executive Summary

This project is becoming a natural-language apartment design editor with a navigable 3D preview. The old prototype is gone. The repo now stands on the right base: a canonical apartment fixture, tested geometry derivation, a fresh Three.js runtime that renders from document state, and a deterministic command engine that can add, move, recolor, remove, and undo entity edits.

Chunk 1 is signed off. Chunk 2 is in place. Chunk 3 is implemented in the domain layer. Chunk 4 is now implemented in the runtime: entities render from canonical state, scene objects expose stable IDs for selection, and pending edits preview before commit. The next hard problem is chunk 5: durable snapshot persistence on top of the command/history model.

Do not backslide into ad hoc client state. The command/validation layer and editor runtime exist now, so the highest-value next step is making that state durable instead of inventing more side channels.

## Project Spirit

**Core problem**: convert a real apartment floorplan and design intent into an editable, trustworthy 3D interior-design experience.
**Primary user**: one apartment resident or interior designer shaping a single real home.
**Success looks like**: the user can issue natural-language edit requests, preview/apply them safely, and navigate the updated apartment in 3D.
**Trying to be**: a constrained but reliable AI-assisted interior authoring tool.
**Not trying to be**: a free-form text-to-3D generator, BIM platform, or photoreal renderer in v1.

### Requirements

| # | Requirement | Class | Evidence | Status |
|---|------------|-------|---------|--------|
| 1 | Viewer must render one apartment shell from canonical state | Hard | [public/data/apartment.json](/home/tze/gt/viz_on_shenton/mayor/rig/public/data/apartment.json), [src/app/create-viewer-app.ts](/home/tze/gt/viz_on_shenton/mayor/rig/src/app/create-viewer-app.ts) | Met |
| 2 | Core apartment geometry must be validated by tests | Hard | [tests/domain/apartment-document.test.ts](/home/tze/gt/viz_on_shenton/mayor/rig/tests/domain/apartment-document.test.ts), [tests/scene/apartment-geometry.test.ts](/home/tze/gt/viz_on_shenton/mayor/rig/tests/scene/apartment-geometry.test.ts) | Met |
| 3 | State mutations must go through deterministic validated commands | Hard | [src/domain/apartment-commands.ts](/home/tze/gt/viz_on_shenton/mayor/rig/src/domain/apartment-commands.ts), [tests/domain/apartment-commands.test.ts](/home/tze/gt/viz_on_shenton/mayor/rig/tests/domain/apartment-commands.test.ts) | Met |
| 4 | Scene state must be canonical, persisted, and reversible | Hard | [about/law-and-lore/rfcs/0001-canonical-apartment-document.md](/home/tze/gt/viz_on_shenton/mayor/rig/about/law-and-lore/rfcs/0001-canonical-apartment-document.md) | Partial |
| 5 | LLM edits must be validated before apply | Hard | [about/law-and-lore/rfcs/0002-natural-language-edit-planner.md](/home/tze/gt/viz_on_shenton/mayor/rig/about/law-and-lore/rfcs/0002-natural-language-edit-planner.md) | Unmet |
| 6 | Visual output should remain spatially coherent and believable | Soft | [src/scene/build-scene.ts](/home/tze/gt/viz_on_shenton/mayor/rig/src/scene/build-scene.ts) | Partial |
| 7 | Product should remain single-apartment and curated in v1 | Non-goal | [about/heart-and-soul/v1.md](/home/tze/gt/viz_on_shenton/mayor/rig/about/heart-and-soul/v1.md) | N/A |
| 8 | Structural wall editing is out of scope for v1 | Non-goal | [about/heart-and-soul/v1.md](/home/tze/gt/viz_on_shenton/mayor/rig/about/heart-and-soul/v1.md) | N/A |

## Current State

| Dimension | Status | Summary | Key Evidence |
|-----------|--------|---------|-------------|
| Spec adherence | Strong | Specs and RFCs exist and the current code matches the intended direction materially better than before | [openspec/](/home/tze/gt/viz_on_shenton/mayor/rig/openspec), [about/law-and-lore/rfcs/](/home/tze/gt/viz_on_shenton/mayor/rig/about/law-and-lore/rfcs) |
| Core workflows | Strong | Apartment fixture loads and renders; command mutations preview and apply visibly in the runtime | [src/main.ts](/home/tze/gt/viz_on_shenton/mayor/rig/src/main.ts), [src/app/create-viewer-app.ts](/home/tze/gt/viz_on_shenton/mayor/rig/src/app/create-viewer-app.ts) |
| Test confidence | Adequate | Domain, geometry, and command behavior have automated coverage | [tests/](/home/tze/gt/viz_on_shenton/mayor/rig/tests) |
| Observability | Adequate | Bootstrap and preview state surface in the HUD, though persistence and planner diagnostics are still shallow | [src/ui/hud.ts](/home/tze/gt/viz_on_shenton/mayor/rig/src/ui/hud.ts) |
| Delivery readiness | Adequate | Standard `npm run dev` / `npm run build` flow is stable | [package.json](/home/tze/gt/viz_on_shenton/mayor/rig/package.json) |
| Architectural fitness | Strong | Runtime authority and state mutation paths are now separated correctly | [src/domain/apartment-document.ts](/home/tze/gt/viz_on_shenton/mayor/rig/src/domain/apartment-document.ts), [src/domain/apartment-commands.ts](/home/tze/gt/viz_on_shenton/mayor/rig/src/domain/apartment-commands.ts) |

## Alignment Review

### Aligned next steps

1. Introduce snapshot persistence on top of command history.
2. Serialize editor/runtime state coherently across reload.
3. Expand asset metadata and material controls beyond the current demo actions.
4. Add the natural-language planner boundary once the runtime can ground targets.

### Misaligned directions

- Reintroducing ad hoc runtime mutation outside the command engine.
- Treating prompt output as an execution surface instead of a plan surface.
- Spending time on photoreal polish before entity editing is visible in the UI.

### Premature work

- Multi-user collaboration.
- Prompt-to-mesh generation.
- Structural wall editing.
- Hosted productization beyond single-user review mode.

## Gap Analysis

### Blockers

| Gap | Why it matters | Who | Evidence | Response | Effort |
|-----|---------------|-----|---------|----------|--------|
| No persisted snapshots | state is reversible only in-memory | user | repo-wide absence | implement | M |

### Important Enhancements

| Gap | Why it matters | Who | Evidence | Response | Effort |
|-----|---------------|-----|---------|----------|--------|
| Interior wall support in canonical fixture | improves shell fidelity | user | current fixture is outer-shell-first | implement | M |
| Material swatch and asset metadata expansion | needed for meaningful edits | user | fixture has only minimal sofa/table assets | implement | M |

## Work Plan

### Immediate alignment work

### Chunk 4: Extend the runtime for selection and previews

**Objective**: make the viewer useful as an editor, not just a renderer.
**Spec reference**: `viewer-runtime/spec.md`
**Dependencies**: chunk 3
**Why ordered here**: the domain layer can now mutate state safely, so the runtime needs to make those mutations visible and targetable.
**Scope**: M
**Parallelizable**: Limited
**Serialize with**: chunk 5

**Acceptance criteria**:
- [x] entities render from `apartment.entities`
- [x] stable entity IDs map to selectable scene objects
- [x] pending edits can be previewed without commit
- [x] runtime emits selection context for future planner calls

### Chunk 5: Add snapshot persistence

**Objective**: make command-driven edits durable across sessions.
**Spec reference**: `apartment-document/spec.md`
**Dependencies**: chunk 4
**Why ordered here**: the viewer now behaves like an editor, so users need edits and undo history to survive reload.
**Scope**: M
**Parallelizable**: Yes
**Serialize with**: chunk 6

**Acceptance criteria**:
- [ ] current apartment state can be saved and restored
- [ ] command history round-trips with the document
- [ ] undo/redo remains coherent after reload

### Chunk 6: Add the natural-language planner boundary

**Objective**: route user intent through a plan/review/apply loop.
**Spec reference**: `edit-assistant/spec.md`
**Dependencies**: chunks 4 and 5
**Why ordered here**: LLM integration only makes sense once the core is deterministic and visible in the runtime.
**Scope**: L
**Parallelizable**: No
**Serialize with**: none

**Acceptance criteria**:
- [ ] user requests produce structured command plans
- [ ] ambiguous edits show reviewable diffs instead of auto-apply
- [ ] applied edits record rationale and provenance

## Do Not Do Yet

| Item | Reason | Revisit when |
|------|--------|-------------|
| photoreal rendering pass | wrong bottleneck; editor runtime is not finished | entity rendering and previews are stable |
| multi-user collaboration | adds major complexity without proving solo flow | single-user persistence and approval flow work |
| arbitrary prompt-to-mesh generation | high risk, high churn, weak trust | curated asset workflow is solid |
| structural wall editing | out of v1 scope and requires stronger spatial rules | furniture/material authoring is reliable |

---

## Conclusion

**Real direction**: a document-driven apartment editor with a working command/validation core, moving next toward visible entity editing and later natural-language planning.

**Work on next**: render entities and selection in the runtime, add snapshot persistence, then layer on planner integration.

**Stop pretending**: that planner work or render polish can substitute for persistence over canonical editor state.
