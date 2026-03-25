# Epic Report: RFC Library Lifecycle Alignment Wave 3

Issue: `viz-z5ib.9.5`  
Date: 2026-03-25  
Spec: `rfc-library-lifecycle-alignment-wave-3`

## Completion Gate

This report is produced after the implementation and reconciliation children have completed:

- Implementation children closed: `viz-z5ib.9.1`, `viz-z5ib.9.2`, `viz-z5ib.9.3`, `viz-z5ib.9.6`, `viz-z5ib.9.7`
- Reconciliation children closed: `viz-z5ib.9.4` (gen-1), `viz-z5ib.9.8` (gen-2)
- Prior reconciliation artifact: `openspec/changes/rfc-library-lifecycle-alignment-wave-3/reconciliation-wave-3-coverage-gen-1.md`
- Post-reconciliation verification baseline for this report: `origin/main@3309bb9e37ef861e806e931c18eeb72bb61cceae`

## Child Bead Outcome Summary

- `viz-z5ib.9.1` (PR #8): delivered catalog revision manifest publication, lifecycle transition rules, hard-delete guard, and release-gate reason taxonomy.
- `viz-z5ib.9.2` (PR #15): delivered domain-level replay/substitution resolver contract and provenance payload model.
- `viz-z5ib.9.3` (PR #23): delivered planner/UI parity evaluator with deterministic ordering and explicit non-commit mismatch outcomes.
- `viz-z5ib.9.4` (PR #49): ran gen-1 reconciliation and identified runtime integration gaps, then created gap beads `viz-z5ib.9.6` and `viz-z5ib.9.7`.
- `viz-z5ib.9.6` (PR #51): bound policy snapshot across preview/apply cycle and added policy-drift non-commit rejection behavior.
- `viz-z5ib.9.7` (PR #50): integrated replay/substitution governance into load/reload paths and persisted substitution provenance history entries.
- `viz-z5ib.9.8` (PR #42): performed gen-2 reconciliation pass and recorded spec-to-code evidence trajectory for the gap closures.

## Section-Path Requirement Mapping

### `openspec/changes/rfc-library-lifecycle-alignment-wave-3/specs/catalog-versioning-and-release-policy/spec.md`

1. Requirement: `Catalog revisions are explicit and immutable once published` - covered  
   Evidence: `src/domain/catalog-policy.ts` (`publishCatalogRevision`, deep-frozen `CatalogRevisionManifest`), `tests/domain/catalog-policy.test.ts` ("publishes an explicit immutable manifest...", "rejects publication when revision is already published").
2. Requirement: `Lifecycle transitions are bounded and governed` - covered  
   Evidence: `src/domain/catalog-policy.ts` (`validateLifecycleTransition`, `validateHardDeleteAllowed`), `tests/domain/catalog-policy.test.ts` lifecycle/hard-delete cases.
3. Requirement: `Release-gate validation is required before publication` - covered  
   Evidence: `src/domain/catalog-policy.ts` (`validateCatalogRevisionReleaseGates` + machine-readable reason codes), `tests/domain/catalog-policy.test.ts` invalid/schema-invalid gate cases.
4. Requirement: `Active policy snapshot is stable for one planning/apply cycle` - covered  
   Evidence: `src/app/create-viewer-app.ts` (`bindCyclePolicySnapshot`, staged/apply policy revision binding), `src/app/review-flow.ts` (`PREVIEW_POLICY_DRIFT_CODE` non-commit guard), `tests/app/create-viewer-app.runtime.test.ts` drift rejection coverage, `tests/domain/catalog-policy.test.ts` cycle-bound snapshot test.

### `openspec/changes/rfc-library-lifecycle-alignment-wave-3/specs/retired-entry-resolution-and-substitution/spec.md`

1. Requirement: `Retired entries remain replay-resolvable` - covered  
   Evidence: `src/domain/catalog-replay-resolution.ts` (retired/approved set resolution), `src/app/load-apartment.ts` + `src/app/snapshot-runtime.ts` governance integration, `tests/domain/catalog-replay-resolution.test.ts`, `tests/app/snapshot-runtime.test.ts`.
2. Requirement: `Substitution is explicit and policy-governed` - covered  
   Evidence: `src/domain/catalog-replay-resolution.ts` (explicit substitution-rule lookup; unresolved on missing/ambiguous rule), `tests/domain/catalog-replay-resolution.test.ts`, `tests/app/load-apartment.test.ts`.
3. Requirement: `Substitution that changes visible design requires review` - covered  
   Evidence: `src/domain/catalog-replay-resolution.ts` (`requires_review` on visible-impact rule), `src/app/catalog-replay-governance.ts` + `src/app/snapshot-runtime.ts` review-required non-commit flow, `tests/domain/catalog-replay-resolution.test.ts`, `tests/app/snapshot-runtime.test.ts`.
4. Requirement: `Substitution outcomes are provenance-recorded` - covered  
   Evidence: `src/app/catalog-replay-governance.ts` (`catalog_replay_substitution_apply` / `catalog_replay_substitution_review_required` history records with source/target/policy/rule/outcome), `tests/app/snapshot-runtime.test.ts` provenance assertions.

### `openspec/changes/rfc-library-lifecycle-alignment-wave-3/specs/planner-ui-catalog-parity-and-determinism/spec.md`

1. Requirement: `Planner and UI candidate sets share one policy surface` - covered  
   Evidence: `src/domain/planner-ui-catalog-parity.ts` (`evaluatePlannerUiCatalogParity` shared policy filtering), `src/app/create-viewer-app.ts` parity-gated preview derivation, `tests/domain/planner-ui-catalog-parity.test.ts`.
2. Requirement: `Candidate ordering is deterministic` - covered  
   Evidence: `src/domain/planner-ui-catalog-parity.ts` deterministic candidate IDs + canonical sorting, `tests/domain/planner-ui-catalog-parity.test.ts` equivalent-input ordering test.
3. Requirement: `Parity mismatches are explicit failures` - covered  
   Evidence: `src/domain/planner-ui-catalog-parity.ts` (`status: parity_mismatch`, `nonCommit: true`), `src/app/create-viewer-app.ts` mismatch rejection path, `tests/domain/planner-ui-catalog-parity.test.ts`.
4. Requirement: `User-facing state remains truthful under parity failures` - covered  
   Evidence: `src/domain/planner-ui-catalog-parity.ts` truthful message+guidance, `src/app/create-viewer-app.ts` HUD non-commit messaging and trace publish, `tests/domain/planner-ui-catalog-parity.test.ts`, `tests/app/create-viewer-app.runtime.test.ts`.

## Doctrine Alignment Check (`about/heart-and-soul/vision.md`, `about/heart-and-soul/v1.md`)

Alignment result: **aligned**.

- Vision rule 1 (canonical document authority): preserved; catalog lifecycle and replay governance operate on document/state contracts, not mesh mutation shortcuts.
- Vision rule 5 (trust over fluency): preserved; policy drift/parity/replay failures are explicit non-commit outcomes with actionable guidance.
- V1 scope guardrails: preserved; changes stay inside single curated library governance/replay/parity behavior and do not introduce marketplace/multiplayer or out-of-scope feature families.

## Verification Snapshot

Executed in this report worktree after rebasing to `origin/main@3309bb9e37ef861e806e931c18eeb72bb61cceae`:

- `npm test` -> pass (`30` files, `225` tests)
- `npm run build` -> fail (pre-existing TypeScript error in `src/app/assistant-flow.ts` unrelated to wave-3 lifecycle scope)

## Residual Risks, Deferred Work, and Follow-up IDs

1. Build gate is currently red on `origin/main` due to unrelated assistant typing drift, which can mask regressions during future wave-3 maintenance.
   Follow-up bead IDs: none created in this worker run (out of scope for `viz-z5ib.9.5`).
2. Replay/parity guarantees rely on spec-mapped tests remaining mandatory in CI; if suites are weakened, trust guarantees can regress silently.
   Follow-up bead IDs: prior deferred gaps were addressed by `viz-z5ib.9.6` and `viz-z5ib.9.7` (both closed).
3. Reconciliation artifacts are point-in-time; future contract edits in RFC/OpenSpec without synchronized test updates can invalidate this report.
   Follow-up bead IDs: `viz-z5ib.9.4` and `viz-z5ib.9.8` provide the reconciliation lineage to rerun when contracts evolve.

## Final Outcome

Wave-3 epic delivery now includes:

- A human-readable child outcome summary.
- A complete requirement-section mapping across all three wave-3 spec documents.
- Doctrine-alignment status.
- Explicit residual risk/deferred-work notes with follow-up bead lineage.
