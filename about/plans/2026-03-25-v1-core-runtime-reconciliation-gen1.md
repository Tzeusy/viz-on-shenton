# v1 Core State/Runtime Reconciliation (gen-1)

Issue: `viz-z5ib.1.5`
Date: 2026-03-25
Scope: Reconcile merged implementation against these OpenSpec sections:

- `openspec/changes/canonical-document-and-command-spine/specs/apartment-document/spec.md`
- `openspec/changes/canonical-document-and-command-spine/specs/command-engine/spec.md`
- `openspec/changes/editor-runtime-and-selection/specs/viewer-runtime/spec.md`
- `openspec/changes/editor-runtime-and-selection/specs/navigation-and-selection/spec.md`
- `openspec/changes/curated-asset-and-material-library/specs/asset-catalog/spec.md`
- `openspec/changes/curated-asset-and-material-library/specs/material-catalog/spec.md`
- `openspec/changes/curated-asset-and-material-library/specs/compatibility-and-slot-overrides/spec.md`
- `openspec/changes/curated-asset-and-material-library/specs/discovery-and-filtering/spec.md`

Status legend: `covered` | `partial` | `gap`

## Evidence Matrix

| Spec | Requirement | Status | Evidence in merged code | Follow-up |
|---|---|---|---|---|
| apartment-document | Canonical apartment document authority | covered | `ApartmentDocument` includes shell/spaces/surfaces/entities/constraints/catalogs/history/metadata (`src/domain/apartment-document.ts`) and runtime load path validates document (`src/app/load-apartment.ts`) | None |
| apartment-document | Stable identity across reloads | covered | Stable IDs for entities/surfaces/openings/assets/materials in schema + fixture round-trip checks (`tests/domain/apartment-document.test.ts`) | None |
| apartment-document | Explicit schema versioning | covered | `CURRENT_SCHEMA_VERSION`, legacy migration, explicit rejection of unsupported versions (`src/domain/apartment-document.ts`) | None |
| apartment-document | Serialization-safe persistence | covered | JSON round-trip test preserves canonical state (`tests/domain/apartment-document.test.ts`) | None |
| apartment-document | Constraint declarations live in state | covered | `constraints` declared in document and enforced by command validation (`src/domain/apartment-commands.ts`) | None |
| command-engine | Deterministic edit commands | covered | Pure command application over canonical state + deterministic replay tests (`src/domain/apartment-commands.ts`, `tests/domain/apartment-commands.test.ts`) | None |
| command-engine | Bounded v1 command families (place/transform/replace/material/remove/surface/batch) | gap | Implemented union only has `add_entity`, `update_entity_transform`, `update_entity_material`, `remove_entity` (`src/domain/apartment-commands.ts`) | `viz-kvt1` |
| command-engine | Constraint-aware validation before mutation | partial | Asset existence, slot existence, shell/space/clearance/overlap validated; schema correctness and material compatibility matrix are not fully validated in command path | `viz-kvt1`, `viz-w1e6` |
| command-engine | Reversible history entries | covered | Inverse command recorded per mutation + undo test (`src/domain/apartment-commands.ts`, `tests/domain/apartment-commands.test.ts`) | None |
| command-engine | Machine-readable validation results | gap | Validation currently throws plain `Error` strings (no typed error code payloads) | `viz-kvt1` |
| viewer-runtime | Document-driven rendering | covered | Scene built directly from `ApartmentDocument` shell/spaces/entities (`src/scene/build-scene.ts`) | None |
| viewer-runtime | Distinct committed and preview state | covered | Preview objects rendered separately from committed objects (`src/scene/build-scene.ts`, `tests/scene/build-scene.test.ts`) | None |
| viewer-runtime | Stable object-to-entity mapping | partial | Entity meshes map via `userData.entityId`; no surface-level editable target mapping contract yet | `viz-dukc` |
| viewer-runtime | Clear editor-state feedback | covered | HUD and selection/preview labels differentiate selected vs pending vs committed (`src/app/create-viewer-app.ts`, `src/ui/hud.ts`) | None |
| navigation-and-selection | Apartment navigation | covered | Orbit controls + recenter affordance (`src/app/create-viewer-app.ts`) | None |
| navigation-and-selection | Selection grounding for follow-up edits | covered | Selection context is derived and published (`selectionContext`, `runtime.selection_context`) | None |
| navigation-and-selection | Selection reset and recovery | covered | Clear-selection action and stale-selection cleanup on undo path (`src/app/create-viewer-app.ts`) | None |
| navigation-and-selection | Spatially credible inspection (motion/collision/framing) | partial | Framing/recenter exists; collision handling is not implemented | `viz-dukc` |
| asset-catalog | Curated asset entries with stable ID/name/kind/dimensions/provenance | partial | Stable IDs/name/kind/dimensions/finishSlots exist; provenance is optional and not enforced | `viz-w1e6` |
| asset-catalog | Asset discovery metadata | gap | No discovery schema/validation/query surface for room fit/style/aliases/ranking metadata | `viz-w1e6`, `viz-cjrj` |
| asset-catalog | Asset placement constraints declared per asset | gap | Placement constraints are global geometry/opening rules; no per-asset declared placement constraints | `viz-w1e6` |
| asset-catalog | Finite v1 assortment | covered | Unknown asset IDs rejected in command path (`requireAsset`) | None |
| material-catalog | Curated material entries with stable metadata | partial | Only base material triples are present; richer material entry contract is absent/optional | `viz-w1e6` |
| material-catalog | Material discovery metadata | gap | No search/filter/ranking metadata surface in current material catalog model | `viz-w1e6`, `viz-cjrj` |
| material-catalog | Material application constraints (slots + asset kinds) | gap | `materialId` compatibility vs slot/asset kind is not validated against declared matrix | `viz-w1e6`, `viz-kvt1` |
| material-catalog | Finite v1 material assortment | gap | Command path accepts `materialId` without catalog lookup/allowlist enforcement | `viz-kvt1`, `viz-w1e6` |
| compatibility-and-slot-overrides | Declared compatibility matrix | gap | No compatibility matrix structure is enforced during command validation | `viz-w1e6` |
| compatibility-and-slot-overrides | Slot override contract on catalog-defined slots | covered | Unknown slots rejected against asset `finishSlots` | None |
| compatibility-and-slot-overrides | No implicit override creation | covered | Unknown slot names fail fast with explicit rejection | None |
| compatibility-and-slot-overrides | Preview before apply for ambiguous combinations | gap | Preview is deterministic scaffolding; no ambiguity-resolution review gate exists | `viz-kvt1` |
| compatibility-and-slot-overrides | Serializable override state | covered | Slot override state persists in document/entity fields and round-trips | None |
| discovery-and-filtering | Faceted library search | gap | No catalog query/filter API in runtime/domain | `viz-cjrj` |
| discovery-and-filtering | Metadata-backed ranking | gap | No ranking implementation over catalog metadata | `viz-cjrj` |
| discovery-and-filtering | Stable suggestion labels | gap | No suggestion result contract in current runtime/planner surface | `viz-cjrj` |
| discovery-and-filtering | Planner-visible discovery context | gap | No planner-facing discovery context payloads in current v1 core runtime implementation | `viz-cjrj` |

## Reconciliation Outcome

- Covered requirements are concentrated in canonical document integrity, deterministic runtime projection, and baseline selection/preview behavior.
- Major uncovered scope remains in command-surface completeness, machine-readable validation taxonomy, full catalog/compatibility contract, and discovery/filtering APIs.
- Gap beads were created as direct `discovered-from` children of `viz-z5ib.1.5` and as `parent-child` under epic `viz-z5ib.1`.
- Follow-up reconciliation bead `viz-xdre` was created to rerun this matrix after gap beads `viz-kvt1`, `viz-w1e6`, `viz-cjrj`, and `viz-dukc` land.
