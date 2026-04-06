# Epic Report: v1 Review and Persistence Flow

Issue: `viz-z5ib.2.4`  
Date: 2026-03-25  
Spec: `review-and-persistence-flow`

## Completion Gate

This report is produced after the implementation tracks and reconciliation work items are complete:

- Track A implementation closed: `viz-z5ib.2.1` (existing `origin/main` implementation validated; PR #35 closed unmerged as redundant)
- Track B implementation closed: `viz-z5ib.2.2` (PR #41 merged)
- Reconciliation closed: `viz-z5ib.2.3` (PR #45 merged)

## Bootstrap Proof

Worker runtime context check passed before report generation:

- `PWD_REAL=<worktree-path>`
- `BRANCH=agent/viz-z5ib.2.4`
- Result: `bootstrap-ok`

## Delivered Behavior Summary

Delivered capability under this epic now includes:

- staged preview state separated from committed canonical state, with explicit clear/replace behavior
- approval-gated apply path with stale-preview rejection and deterministic command commits
- reversible command history with undo, redo, and redo invalidation after divergent commits
- snapshot save/reload flow that persists canonical document + history and preserves stable entity identity
- corrupt snapshot quarantine and last-known-good recovery behavior
- actionable user-facing failure messaging for preview/apply and save/load/reload failures

## Section-Level Coverage Mapping

Source sections:

- `openspec/changes/review-and-persistence-flow/specs/preview-flow/spec.md`
- `openspec/changes/review-and-persistence-flow/specs/approval-flow/spec.md`
- `openspec/changes/review-and-persistence-flow/specs/undo-redo/spec.md`
- `openspec/changes/review-and-persistence-flow/specs/snapshots/spec.md`
- `openspec/changes/review-and-persistence-flow/specs/reload-behavior/spec.md`
- `openspec/changes/review-and-persistence-flow/specs/failure-recovery-messaging/spec.md`

### `preview-flow/spec.md`

1. Separate preview state: covered (`src/scene/build-scene.ts`, `src/app/review-flow.ts`, `tests/scene/build-scene.test.ts`)
2. Preview metadata: covered (`src/app/create-viewer-app.ts`, `src/ui/hud.ts`, `tests/app/create-viewer-app.test.ts`)
3. Preview cancellation: covered (`src/app/review-flow.ts`, `src/app/create-viewer-app.ts`, `tests/app/create-viewer-app.test.ts`)

### `approval-flow/spec.md`

1. Review before apply for non-trivial edits: covered (`src/domain/apartment-commands.ts`, `src/app/review-flow.ts`, `tests/domain/apartment-commands.test.ts`)
2. Apply approval to canonical state: covered (`src/app/review-flow.ts`, `src/domain/apartment-commands.ts`, `tests/app/review-flow.test.ts`)
3. Reject unsafe approval (stale/invalid/incompatible): covered (`src/app/preview-apply-guard.ts`, `src/app/review-flow.ts`, `tests/app/preview-apply-guard.test.ts`, `tests/app/review-flow.test.ts`)

### `undo-redo/spec.md`

1. Reversible command history: covered (`src/domain/apartment-commands.ts`, `tests/domain/apartment-commands.test.ts`)
2. Redo restores reverted state: covered (`src/app/review-flow.ts`, `tests/app/review-flow.test.ts`)
3. History invalidation after divergence: covered (`src/app/review-flow.ts`, `tests/app/review-flow.test.ts`)

### `snapshots/spec.md`

1. Persist snapshots with reversible history: covered (`src/app/snapshot-runtime.ts`, `tests/app/snapshot-runtime.test.ts`)
2. Preserve stable identity across reload: covered (`src/app/snapshot-runtime.ts`, `tests/app/snapshot-runtime.test.ts`)
3. Reject/quarantine invalid snapshots: covered (`src/app/snapshot-runtime.ts`, `src/persistence/snapshot-recovery.ts`, `tests/app/snapshot-runtime.test.ts`, `tests/persistence/snapshot-recovery.test.ts`)

### `reload-behavior/spec.md`

1. Deterministic reload from valid snapshot: covered (`src/app/snapshot-runtime.ts`, `tests/app/snapshot-runtime.test.ts`)
2. Recover last good state on failure: covered (`src/app/snapshot-runtime.ts`, `tests/app/snapshot-runtime.test.ts`)
3. Reload clears transient review state: covered (`src/app/snapshot-runtime.ts`, `tests/app/snapshot-runtime.test.ts`)

### `failure-recovery-messaging/spec.md`

1. Explain failed preview/apply: covered (`src/app/review-flow.ts`, `src/app/create-viewer-app.ts`, `tests/app/review-flow.test.ts`)
2. Explain persistence failures: covered (`src/app/snapshot-runtime.ts`, `tests/app/snapshot-runtime.test.ts`)
3. Keep recovery actionable: covered (`src/app/snapshot-runtime.ts`, `tests/app/snapshot-runtime.test.ts`)

## Verification Snapshot

Executed on commit `af402ce53cf193d0de28b30fad2bd8adbb3d250d` (branch `agent/viz-z5ib.2.4`), rebased onto `origin/main` at commit `ec9a0520b4f2f4510d641cd6bd2359f09ca35bea`:

- `npm run test -- tests/app/review-flow.test.ts tests/app/snapshot-runtime.test.ts tests/app/preview-apply-guard.test.ts tests/domain/apartment-commands.test.ts tests/scene/build-scene.test.ts`
  - Result: pass (`5` files, `44` tests)

## Residual Risks and Open Gaps

1. Report evidence is tied to current `origin/main` behavior; future changes can silently reduce coverage unless spec-mapped tests remain enforced in CI.
2. Some coverage still depends on app-layer runtime tests rather than full browser E2E persistence UX verification; if UI flows diverge from app helpers, regressions may not be caught immediately.
3. Wave-2 contracts (`rfc-review-persistence-alignment-wave-2`) expand this capability further; continued drift between v1 and wave-2 contracts should be audited during future reconciliation passes.

## Final Outcome

`review-and-persistence-flow` epic delivery is reportable as complete for the cited v1 sections, with merged implementation/reconciliation evidence and explicit residual risks documented above.
