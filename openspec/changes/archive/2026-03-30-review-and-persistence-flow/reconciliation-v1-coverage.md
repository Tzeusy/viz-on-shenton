# v1 Review/Persistence Reconciliation Coverage

Issue: `viz-z5ib.2.3`  
Date: 2026-03-25  
Audited branch baseline: `agent/viz-z5ib.2.3@743840b`  
Mainline reference at audit time: `origin/main@33bec46` (branch is `1` ahead / `41` behind)

## Scope

This reconciliation audits `openspec/changes/review-and-persistence-flow/specs/*` against code and tests present on the assigned branch baseline.

Status legend:
- `covered`: requirement is implemented with direct tests.
- `partial`: requirement has some implementation but contract is incomplete.
- `gap`: no implementation surface found on this baseline.

## Requirement Coverage Matrix

### Spec: `preview-flow`

1. Separate preview state: `covered`  
Evidence: preview render path is isolated via `previewCommand` and `previewObjects` (`src/scene/build-scene.ts:9`, `src/scene/build-scene.ts:41`, `src/scene/build-scene.ts:121`); preview build applies transient command projection (`src/scene/build-scene.ts:176`, `src/scene/build-scene.ts:195`).  
Tests: `tests/scene/build-scene.test.ts:38`.

2. Preview metadata: `partial`  
Evidence: HUD exposes preview title/detail and command-derived labels (`src/ui/hud.ts:7`, `src/ui/hud.ts:57`, `src/app/create-viewer-app.ts:93`, `src/app/create-viewer-app.ts:402`).  
Gap detail: no explicit structured metadata contract for affected-target set + formal review reason codes beyond free-form strings.

3. Preview cancellation: `covered`  
Evidence: preview is cleared on clear-selection, selection changes, undo, and after apply without mutating committed state first (`src/app/create-viewer-app.ts:136`, `src/app/create-viewer-app.ts:158`, `src/app/create-viewer-app.ts:194`).  
Tests: committed/preview separation test remains intact (`tests/scene/build-scene.test.ts:38`).

### Spec: `approval-flow`

1. Review before apply for non-trivial edits: `partial`  
Evidence: ambiguous command combinations are rejected with `requiresPreview` validation detail (`src/domain/apartment-commands.ts:350`, `src/domain/apartment-commands.ts:395`); runtime flow stages preview before apply action (`src/app/create-viewer-app.ts:113`, `src/app/create-viewer-app.ts:125`).  
Tests: ambiguous combo routes to review-required outcome in domain validation (`tests/domain/apartment-commands.test.ts:264`).  
Gap detail: no explicit risk-tier policy enforcement and no standalone review artifact state machine in this baseline.

2. Apply approval to canonical state: `covered`  
Evidence: apply action mutates only through deterministic command engine (`src/app/create-viewer-app.ts:132`, `src/domain/apartment-commands.ts:90`).

3. Reject unsafe approval (stale/invalid/incompatible): `gap`  
Evidence: no approval token, artifact revision binding, or staleness guard module in `src/` on this branch; no matching tests under `tests/`.

### Spec: `undo-redo`

1. Reversible command history: `covered`  
Evidence: accepted commands append inverse entries to canonical history (`src/domain/apartment-commands.ts:90`, `src/domain/apartment-commands.ts:100`, `src/domain/apartment-commands.ts:289`).  
Tests: undo behavior validated across command families (`tests/domain/apartment-commands.test.ts:67`, `tests/domain/apartment-commands.test.ts:147`).

2. Redo restores reverted state: `gap`  
Evidence: no redo implementation surface found (`rg -n "redo" src tests` returned no matches).

3. History invalidation after divergence: `gap`  
Evidence: depends on redo branch tracking; no redo model/path exists in runtime or domain on this baseline.

### Spec: `snapshots`

1. Persist apartment snapshots with reversible history: `gap`  
Evidence: schema includes snapshot/history fields (`src/domain/apartment-document.ts:117`, `src/domain/apartment-document.ts:151`), but no snapshot save/load persistence subsystem exists in `src/`.

2. Preserve stable identity across reload: `partial`  
Evidence: document schema enforces entity IDs and snapshot metadata (`src/domain/apartment-document.ts:117`, `src/domain/apartment-document.ts:354`), and loader validates incoming documents (`src/app/load-apartment.ts:4`, `src/app/load-apartment.ts:11`).  
Gap detail: no persisted snapshot round-trip path proving ID/selection continuity across explicit save+reload operations.

3. Snapshot validity (reject/quarantine corrupt): `partial`  
Evidence: document validation rejects invalid snapshot fields/source (`src/domain/apartment-document.ts:283`, `src/domain/apartment-document.ts:285`).  
Tests: invalid snapshot source is rejected (`tests/domain/apartment-document.test.ts:153`).  
Gap detail: no quarantine/audit workflow for corrupt snapshot envelopes.

### Spec: `reload-behavior`

1. Deterministic reload from valid snapshot: `partial`  
Evidence: startup path deterministically loads + validates a document fixture (`src/main.ts:15`, `src/app/load-apartment.ts:4`).  
Gap detail: no explicit snapshot reload contract with persisted command history replay and selection-context restoration tests.

2. Recover last good state on reload failure: `gap`  
Evidence: no last-known-good reload recovery subsystem found in this branch.

3. Reload clears transient review state: `partial`  
Evidence: runtime preview state is transient in-memory and starts undefined (`src/app/create-viewer-app.ts:27`, `src/app/create-viewer-app.ts:28`).  
Gap detail: no persisted reload pipeline test asserting transient review state is always cleared after restore.

### Spec: `failure-recovery-messaging`

1. Explain failed preview/apply: `partial`  
Evidence: preview generation failures set user-facing HUD messages (`src/app/create-viewer-app.ts:118`, `src/app/create-viewer-app.ts:93`).  
Gap detail: apply-time validation failures are not wrapped into structured, guaranteed user-facing recovery messaging at this layer.

2. Explain persistence failures: `gap`  
Evidence: no snapshot persistence implementation in current `src/` baseline to emit save/load/restore failure UX.

3. Keep recovery actionable: `partial`  
Evidence: preview guidance message is actionable for retry/staging (`src/app/create-viewer-app.ts:404`).  
Gap detail: no actionable persistence recovery flows (retry from last-known-good/quarantine handling) implemented.

## Verification Executed

- `npm run test -- tests/domain/apartment-commands.test.ts tests/domain/apartment-document.test.ts tests/scene/build-scene.test.ts`
  - Result: pass (`24` tests).

## Reconciliation Outcome

- `covered`: 5 requirements
- `partial`: 8 requirements
- `gap`: 5 requirements

Primary missing contracts versus v1 review/persistence spec on this baseline:
- explicit approval staleness/integrity guards,
- redo and divergence invalidation behavior,
- snapshot persistence + quarantine + last-known-good recovery pipeline,
- end-to-end reload behavior guarantees with transient-state clearing assertions.
