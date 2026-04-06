# Epic Report: viz-z5ib.5

## Scope
- Epic: `viz-z5ib.5` (RFC command/runtime alignment wave 2)
- Specs audited:
  - `openspec/changes/rfc-command-runtime-alignment-wave-2/specs/document-invariants-and-migration/spec.md`
  - `openspec/changes/rfc-command-runtime-alignment-wave-2/specs/validation-error-taxonomy/spec.md`
  - `openspec/changes/rfc-command-runtime-alignment-wave-2/specs/runtime-target-identity-consistency/spec.md`
- Evidence baseline:
  - Local branch: `viz-z5ib.5` (worktree snapshot)
  - Latest merged upstream evidence reviewed at `origin/main` commit `5c59960d022fb67f89de415c3ef61e71696680b2` (2026-03-24)

## Child Bead Status Snapshot (2026-03-25)
- Closed implementation children: `viz-z5ib.5.1`, `viz-z5ib.5.2`, `viz-z5ib.5.3`, `viz-4d6z`, `viz-fu73`, `viz-hzfd`, `viz-c133`
- Open reconciliation child: `viz-7x4l` (gen-2 reconciliation)
- Open report child: `viz-z5ib.5.5`
- Lifecycle blocker recorded in beads: `viz-f7ax` is still marked `blocked`, while its PR commit is already merged on `origin/main` (`#22`)

## Requirement Coverage Summary

### 1) Document invariants and migration
- Canonical identity uniqueness and referential integrity: Covered
  - Evidence: strengthened document invariants and cross-reference checks in `src/domain/apartment-document.ts`
  - Test evidence: `tests/domain/apartment-document.test.ts` duplicate IDs, dangling references, missing asset/space/opening references
- Deterministic schema version declaration and migration outcomes: Covered
  - Evidence: `resolveApartmentDocument` and explicit compatibility outcomes in `src/domain/apartment-document.ts`
  - Test evidence: `tests/domain/apartment-document.test.ts` apply-migration vs reject-incompatible behavior
- Migration idempotence and reproducibility: Covered
  - Evidence: deterministic migration pipeline in `src/domain/apartment-document.ts`
  - Test evidence: repeated migration equivalence checks in `tests/domain/apartment-document.test.ts`
- Migration provenance and revision trace: Covered
  - Evidence: migration envelope on `snapshot.migration` in `src/domain/apartment-document.ts`
  - Test evidence: migrated snapshot provenance assertions in `tests/domain/apartment-document.test.ts`
- Incompatible-state quarantine behavior: Covered
  - Evidence: `resolveApartmentDocumentCompatibility` quarantine contract in `src/domain/apartment-document.ts`
  - Test evidence: unsupported-version and invariant-failing quarantine paths in `tests/domain/apartment-document.test.ts`
- Post-migration invariant revalidation: Covered
  - Evidence: migration + invariant revalidation flow in `resolveApartmentDocument` / `tryValidateResolution`
  - Test evidence: reject-incompatible outcomes for invalid migrated state in `tests/domain/apartment-document.test.ts`

### 2) Validation error taxonomy
- Stable namespaced error-code registry: Covered
  - Evidence: `APARTMENT_COMMAND_VALIDATION_CODES` in `src/domain/apartment-commands.ts`
- Structured payload schema (`code`, `stage`, `summary`, target IDs): Covered
  - Evidence: `ApartmentCommandValidationPayload` and `ApartmentCommandValidationError` in `src/domain/apartment-commands.ts`
- Validation stage attribution: Covered
  - Evidence: stage enum and stage-tagged failures across schema/existence/constraint/policy/commit-eligibility in `src/domain/apartment-commands.ts`
- Deterministic multi-error ordering: Covered
  - Evidence: batch validation + deterministic sorter in `src/domain/apartment-commands.ts`
  - Test evidence: deterministic ordering assertions in `tests/domain/apartment-commands.test.ts`
- Human-displayable summary contract: Covered
  - Evidence: stable `summary` on all payloads in `src/domain/apartment-commands.ts`
  - Test evidence: summary rendering assertions in `tests/domain/apartment-commands.test.ts`
- Evolution policy for taxonomy stability: Covered (operational)
  - Evidence: exported stable constant registry plus regression tests asserting representative code values and payload shape in `tests/domain/apartment-commands.test.ts`
  - Residual note: policy is enforced by tests/contract constants rather than a separate versioned registry document

### 3) Runtime target identity consistency
- Canonical-ID target bridge: Covered
  - Evidence: canonical target identity on selectable objects and selection context in `src/scene/build-scene.ts`
  - Test evidence: selection identity assertions in `tests/scene/build-scene.test.ts`
- Selection context schema stability and null-safe no-selection behavior: Covered
  - Evidence: stable `ApartmentSelectionContext` shape in `src/scene/build-scene.ts`
  - Test evidence: stale/no-selection context coverage in `tests/scene/build-scene.test.ts`
- Preview-target identity continuity: Covered
  - Evidence: preview userData carries canonical linkage in `src/scene/build-scene.ts`
  - Test evidence: preview identity assertions in `tests/scene/build-scene.test.ts`
- Apply-time identity equivalence checks and stale-target rejection: Covered
  - Evidence: preview/apply guard capture + validation in `src/app/preview-apply-guard.ts` and usage in `src/app/create-viewer-app.ts`
  - Test evidence: stale base revision/identity mismatch scenarios in `tests/app/preview-apply-guard.test.ts`
- Reload identity continuity: Covered
  - Evidence: canonical selection semantics preserved through rebuilt scene identity bridge in `src/scene/build-scene.ts`
  - Test evidence: serialize/reload identity continuity in `tests/scene/build-scene.test.ts`
- Identity mismatch recovery messaging: Covered
  - Evidence: explicit stale-context and stale-target recovery messaging in `src/app/create-viewer-app.ts`
  - Test evidence: stale-context user guidance assertions in `tests/app/create-viewer-app.test.ts`

## Residual Risks and Deferred Scope
- Beads lifecycle drift risk:
  - `viz-f7ax` remains blocked in beads metadata even though its PR payload appears merged on `origin/main` as of 2026-03-24 (`#22` commit present).
  - This keeps `viz-7x4l` and `viz-z5ib.5.5` operationally open despite code-level coverage appearing complete.
- Local worktree baseline drift:
  - This worktree branch is not rebased to latest `origin/main`; coverage evidence above references upstream merged state for determinism claims.

## Recommended Follow-up (Coordinator/Lifecycle)
- Reconcile bead state for `viz-f7ax` / review bead chain so `viz-7x4l` can complete.
- Run/close `viz-7x4l` with final requirement-by-requirement close reason tied to latest merged head.
- Close `viz-z5ib.5.5` after confirming the final reconciliation close reason and linking this report (or a superseding report) as artifact.
