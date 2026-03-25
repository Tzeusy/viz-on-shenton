# Gen-2 Reconciliation Coverage (`viz-xdre`)

Issue: `viz-xdre`  
Date: 2026-03-25  
Audited merged baseline: `origin/main@fc78da2`

## Scope

Second-pass reconciliation for the same eight v1 sections audited in gen-1:

1. `canonical-document-and-command-spine/specs/apartment-document/spec.md`
2. `canonical-document-and-command-spine/specs/command-engine/spec.md`
3. `editor-runtime-and-selection/specs/viewer-runtime/spec.md`
4. `editor-runtime-and-selection/specs/navigation-and-selection/spec.md`
5. `curated-asset-and-material-library/specs/asset-catalog/spec.md`
6. `curated-asset-and-material-library/specs/material-catalog/spec.md`
7. `curated-asset-and-material-library/specs/compatibility-and-slot-overrides/spec.md`
8. `curated-asset-and-material-library/specs/discovery-and-filtering/spec.md`

This gen-2 pass specifically re-checks gen-1 partial/gap areas closed by `viz-kvt1`, `viz-w1e6`, `viz-cjrj`, and `viz-dukc`.

## Coverage Matrix

### 1) Apartment document

Status: `full`

- Canonical authority + stable IDs + serialization-safe round-trips are implemented in `src/domain/apartment-document.ts` and exercised in `tests/domain/apartment-document.test.ts`.
- Explicit schema versioning and deterministic migration (`0.1.0 -> 1.0.0`) are validated in `validateApartmentDocument` and migration tests.
- Constraint declarations remain state-driven (`constraints`, `assetCatalog.placement`, `compatibilityMatrix`) and are enforced by command validation paths.

### 2) Command engine

Status: `full` (gen-1 gaps closed)

- Bounded v1 command families now include `replace_entity_asset`, `update_surface_material`, and `batch_apply` in `src/domain/apartment-commands.ts`.
- Machine-readable validation payload taxonomy (`code`, `stage`, typed metadata) is enforced via `ApartmentCommandValidationError` + validators.
- Deterministic undo/redo invariants and inverse-history behavior are covered in `tests/domain/apartment-commands.test.ts`.
- Structured rejection outcomes for unsupported/invalid commands are covered in `validateApartmentCommand*` tests.

### 3) Viewer runtime

Status: `full` (gen-1 partials closed)

- Rendering is document-driven via `buildApartmentScene(document, ...)` in `src/scene/build-scene.ts`.
- Committed vs preview layers remain distinct (`entityObjects` vs `previewObjects`) with non-mutating preview rendering.
- Stable object-to-entity/surface mapping and selection context contract are provided by `targetObjects`, `selectionTargetKey`, and `selectionContext`.
- Covered by `tests/scene/build-scene.test.ts` and `tests/app/create-viewer-app.runtime.test.ts`.

### 4) Navigation and selection

Status: `full` (gen-1 partials closed)

- Selection grounding/recovery flows are implemented in `src/app/create-viewer-app.ts` and `src/app/preview-apply-guard.ts`.
- Surface target selection/reset behavior is covered in runtime + preview derivation tests.
- Spatially credible inspection (collision-safe framing and floor clearance) is implemented in `src/app/inspection.ts` and covered in `tests/app/inspection.test.ts`.

### 5) Asset catalog

Status: `full` (gen-1 gaps closed)

- Curated asset schema includes stable IDs, dimensions, provenance, discovery metadata, placement constraints, and lifecycle status in `src/domain/apartment-document.ts`.
- Finite assortment and schema validation are enforced by document validation and command/catalog-policy tests.
- Coverage: `tests/domain/apartment-document.test.ts`, `tests/domain/apartment-commands.test.ts`, `tests/domain/catalog-policy.test.ts`.

### 6) Material catalog

Status: `full` (gen-1 gaps closed)

- Curated material schema includes stable IDs, family, provenance, discovery metadata, compatibility slots/kinds, lifecycle status.
- Finite assortment and unknown-material rejection are enforced at validation boundary.
- Coverage: `tests/domain/apartment-document.test.ts`, `tests/domain/apartment-commands.test.ts`, `tests/domain/catalog-discovery.test.ts`.

### 7) Compatibility and slot overrides

Status: `full` (gen-1 gaps closed)

- Declared compatibility matrix and slot-level override validation are enforced by `assertMaterialOverridesAreAllowed` / command policy checks.
- No implicit slot creation: unknown/undeclared slots reject with explicit machine-readable policy errors.
- Ambiguous non-commit handling is represented by planner/UI parity mismatch outcomes (`nonCommit: true`) and guardrail messaging in `src/domain/planner-ui-catalog-parity.ts`.
- Serializable override state persists in canonical document entities/surfaces and is round-trip validated.

### 8) Discovery and filtering

Status: `full` (gen-1 gaps closed)

- Faceted search and filtering over curated catalogs are implemented in `src/domain/catalog-discovery.ts`.
- Deterministic metadata-backed ranking and stable suggestion IDs/labels are implemented by query + ranking logic.
- Planner/runtime parity is enforced by shared discovery context + helper entry points.
- Coverage: `tests/domain/catalog-discovery.test.ts`, `tests/domain/planner-ui-catalog-parity.test.ts`.

## Verification

Executed on this `origin/main`-synced worktree:

- `npm test -- tests/domain/apartment-document.test.ts tests/domain/apartment-commands.test.ts tests/domain/catalog-discovery.test.ts tests/domain/catalog-policy.test.ts tests/domain/planner-ui-catalog-parity.test.ts tests/app/create-viewer-app.test.ts tests/app/create-viewer-app.runtime.test.ts tests/app/inspection.test.ts tests/scene/build-scene.test.ts`
  - Result: **pass** (`9` files, `86` tests).

## Outcome

Gen-2 reconciliation for `viz-xdre` is **closable** on `origin/main@fc78da2`:

- All eight audited v1 sections are fully covered.
- Prior gen-1 gap/partial areas targeted by `viz-kvt1`, `viz-w1e6`, `viz-cjrj`, `viz-dukc` now show full coverage with code + test evidence.
- No additional discovered gap beads were identified in this pass.
