# OpenSpec Acceptance and Backlog

## Decision

The decomposed v1 OpenSpec shape is accepted.

Accepted capability changes:

- `v1-apartment-authoring-program`
- `canonical-document-and-command-spine`
- `editor-runtime-and-selection`
- `curated-asset-and-material-library`
- `review-and-persistence-flow`
- `natural-language-edit-assistant`

## Split Decision

`review-and-persistence-flow` should remain one spec change.

Reasoning:

- Preview, approval, undo/redo, snapshots, reload, and recovery all share one trust boundary: committed apartment state versus transient or staged state.
- Splitting review from persistence would create more cross-change churn than clarity because preview approval, history, and reload semantics are tightly coupled.
- The right place to separate concerns is in implementation sequencing, not in the normative capability surface.

Implementation note:

- Track A: preview, approval, undo/redo
- Track B: snapshots, reload, recovery

## Prioritized Backlog

### P0. Extend the canonical document for full v1 authority

Spec references:
- `canonical-document-and-command-spine/specs/apartment-document/spec.md`
- `review-and-persistence-flow/specs/snapshots/spec.md`

Why first:
- Snapshot persistence, surface editing, provenance, and assistant planning all need a richer document contract before implementation can proceed safely.

Deliverables:
- snapshot metadata in the document
- provenance fields for commands and outcomes
- explicit surface and slot state needed for v1 finish editing
- schema version and migration rules

Acceptance criteria:
- document round-trips with snapshots and history
- schema version and upgrade behavior are explicit
- saved state is sufficient for runtime, planner, and persistence consumers

### P1. Finalize curated asset and material catalogs

Spec references:
- `curated-asset-and-material-library/specs/asset-catalog/spec.md`
- `curated-asset-and-material-library/specs/material-catalog/spec.md`
- `curated-asset-and-material-library/specs/compatibility-and-slot-overrides/spec.md`

Why here:
- The command engine and assistant both need a real library contract before they can support replace, recolor, and discovery workflows beyond the current demo assets.

Deliverables:
- full catalog schema
- discovery metadata
- compatibility rules
- slot override rules

Acceptance criteria:
- every v1-editable asset and finish resolves from the curated catalog
- unsupported combinations fail through declared compatibility rules
- planner/runtime can consume the same library metadata

### P2. Complete the command engine

Spec references:
- `canonical-document-and-command-spine/specs/command-engine/spec.md`
- `curated-asset-and-material-library/specs/compatibility-and-slot-overrides/spec.md`

Why here:
- The current command layer proves the pattern but is still below the full v1 command surface.

Deliverables:
- `replace_entity_asset`
- `update_surface_material`
- `batch_apply`
- machine-readable validation errors
- replay and migration-safe history behavior

Acceptance criteria:
- every supported v1 edit family maps to deterministic commands
- validation failures are structured and user-displayable
- command replay remains deterministic

### P3. Finish the editor runtime for the full v1 asset surface

Spec references:
- `editor-runtime-and-selection/specs/viewer-runtime/spec.md`
- `editor-runtime-and-selection/specs/navigation-and-selection/spec.md`

Why here:
- The runtime already supports the editing loop in principle, but not yet across the full asset/material/surface feature set.

Deliverables:
- rendering for the full curated asset set
- selection for all editable targets, including surfaces where applicable
- stronger target feedback and editor-state continuity
- runtime smoke coverage

Acceptance criteria:
- all supported editable objects are selectable and previewable
- selection survives runtime refreshes appropriately
- surface and asset targets are distinguishable in the UI

### P4. Implement Track A of review-and-persistence: preview, approval, undo/redo

Spec references:
- `review-and-persistence-flow/specs/preview-flow/spec.md`
- `review-and-persistence-flow/specs/approval-flow/spec.md`
- `review-and-persistence-flow/specs/undo-redo/spec.md`

Why here:
- User trust requires explicit approval and reversible history before the assistant starts driving more edits.

Deliverables:
- explicit staged preview state
- approval gating for ambiguous/high-impact edits
- redo path and divergence invalidation
- user-facing recovery from stale previews

Acceptance criteria:
- risky edits cannot bypass review
- undo/redo is coherent under divergent history
- stale previews are rejected cleanly

### P5. Implement Track B of review-and-persistence: snapshots, reload, recovery

Spec references:
- `review-and-persistence-flow/specs/snapshots/spec.md`
- `review-and-persistence-flow/specs/reload-behavior/spec.md`
- `review-and-persistence-flow/specs/failure-recovery-messaging/spec.md`

Why here:
- Once the trust loop exists in-session, the next leverage point is surviving reload and save failure without state corruption.

Deliverables:
- snapshot save/load
- snapshot quarantine/rejection behavior
- last-known-good recovery behavior
- reload semantics for selection and transient state

Acceptance criteria:
- saved snapshots restore the same visible committed state
- corrupt snapshots never become authoritative state
- preview state is not mistaken for committed state after reload

### P6. Build the planner substrate

Spec references:
- `natural-language-edit-assistant/specs/planner-input/spec.md`
- `natural-language-edit-assistant/specs/structured-command-plans/spec.md`
- `natural-language-edit-assistant/specs/provenance/spec.md`

Why here:
- The assistant should not ship until state, library, commands, and review are all stable enough to constrain it.

Deliverables:
- planner input envelope
- structured plan schema
- provenance recording
- validation handoff contract

Acceptance criteria:
- assistant output is always structured and reviewable
- plans are grounded in current apartment and catalog state
- provenance survives plan review and apply

### P7. Build assistant behavior and approval integration

Spec references:
- `natural-language-edit-assistant/specs/intent-resolution/spec.md`
- `natural-language-edit-assistant/specs/ambiguity-handling/spec.md`
- `natural-language-edit-assistant/specs/conversational-response/spec.md`

Why last:
- This is the thinnest layer over the deepest stack. Shipping it earlier would cause churn in every lower-level contract.

Deliverables:
- bounded intent resolution
- clarification and candidate-plan handling
- conversational responses for success, rejection, and approval requests
- runtime integration with review/apply flow

Acceptance criteria:
- deictic follow-ups use real selection context
- ambiguous edits route to review or clarification
- unsupported requests fail explicitly without hallucinated capability

## Not Yet

Do not prioritize these before P7:

- photoreal rendering passes
- structural wall editing
- arbitrary text-to-mesh generation
- multi-user collaboration
- mobile-first authoring UX

## Blunt Conclusion

The decomposition is good. Keep `review-and-persistence-flow` unified at the spec layer. Build the system in this order: state authority, library authority, command completeness, runtime completeness, trust loop, durability, then assistant behavior.
