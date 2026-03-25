# Wave-2 Reconciliation Coverage (Gen-2)

Issue: `viz-rsg3`  
Date: 2026-03-25  
Audited merged baseline: `origin/main@379f133` (includes PR #31 and PR #32)

## Dependency Reality Check

- `viz-d7ag` (PR #31) is merged and closed.
- `viz-lvqz` (PR #32) is merged and closed.
- This local checkout branch started from `main@7fd13a2` and is behind `origin/main` by 30 commits, so merged wave-2 implementation files are not present locally until sync/rebase.
- Reconciliation evidence below is grounded on merged `origin/main` files and executed tests in an `origin/main` verify worktree.

## Requirement Coverage Matrix

### Spec: review-artifact-versioning

1. Immutable lineage metadata: `covered`  
Evidence: `stageReviewArtifact` emits `reviewId`, `planId`, `planVersion`, `baseDocumentRevision`, `createdAt` in staged artifact (`src/domain/review-artifacts.ts:69`, `src/domain/review-artifacts.ts:85`); `createReviewArtifact` keeps lineage in explicit structure (`src/domain/review-artifact.ts:59`).  
Tests: `tests/domain/review-artifacts.test.ts:5`.

2. Monotonic `planVersion` per lineage: `covered`  
Evidence: `nextPlanVersion = max(existing)+1` by `reviewId/planId` stream (`src/domain/review-artifacts.ts:79`).  
Tests: `tests/domain/review-artifacts.test.ts:31`.

3. Artifact binds to committed revision snapshots: `covered`  
Evidence: lineage carries `baseDocumentRevision`; eligibility rejects revision drift (`src/domain/review-artifact.ts:119`, `src/domain/review-artifact.ts:124`, `src/domain/review-artifacts.ts:142`).  
Tests: `tests/domain/review-artifact.test.ts:107`, `tests/domain/review-artifacts.test.ts:68`.

4. Supersession/cancellation explicit states: `covered`  
Evidence: status/state unions include `superseded` and `cancelled`; explicit cancellation transition implemented (`src/domain/review-artifact.ts:1`, `src/domain/review-artifact.ts:87`, `src/domain/review-artifacts.ts:1`, `src/domain/review-artifacts.ts:111`).  
Tests: `tests/domain/review-artifact.test.ts:27`, `tests/domain/review-artifacts.test.ts:31`.

5. Deterministic approval eligibility: `covered`  
Evidence: eligibility is pure status/lineage/revision function (`src/domain/review-artifact.ts:119`, `src/domain/review-artifacts.ts:111`).  
Tests: `tests/domain/review-artifact.test.ts:107`, `tests/domain/review-artifacts.test.ts:143`.

6. Terminal outcomes retained for auditability: `covered`  
Evidence: terminal transition helper writes structured terminal audit (`status`, `reason`, `occurredAt`, `code`, lineage) (`src/domain/review-artifact.ts:148`).  
Tests: explicit approved/rejected/cancelled/stale audit retention (`tests/domain/review-artifact.test.ts:53`).

### Spec: approval-token-staleness-guards

1. Apply requires review-scoped token: `covered`  
Evidence: apply path rejects missing token before command execution (`src/domain/approval-token-guards.ts:187`, `src/domain/approval-token-guards.ts:188`).  
Tests: `tests/domain/approval-token-guards.test.ts:178`.

2. Tokens bind artifact identity and committed revision: `covered`  
Evidence: binding fields required on token and match checks enforced (`src/domain/approval-token-guards.ts:8`, `src/domain/approval-token-guards.ts:154`, `src/domain/approval-token-guards.ts:229`).  
Tests: `tests/domain/approval-token-guards.test.ts:40`, `tests/domain/approval-token-guards.test.ts:149`.

3. Single-use replay protection: `covered`  
Evidence: consumption store enforces one-time token use (`src/domain/approval-token-guards.ts:34`, `src/domain/approval-token-guards.ts:170`, `src/domain/approval-token-guards.ts:217`).  
Tests: `tests/domain/approval-token-guards.test.ts:83`, `tests/domain/approval-token-guards.test.ts:248`.

4. Freshness check immediately pre-apply: `covered`  
Evidence: apply path runs `checkApprovalToken` with current revision before command execution and consumption (`src/domain/approval-token-guards.ts:201`, `src/domain/approval-token-guards.ts:211`, `src/domain/approval-token-guards.ts:217`).  
Tests: stale revision rejection during apply (`tests/domain/approval-token-guards.test.ts:123`).

5. Structured failure reasons and actionable guidance: `covered`  
Evidence: reason taxonomy includes `stale_revision`, `token_expired`, `token_consumed`, `token_mismatch`; guidance strings emitted by reason (`src/domain/approval-token-guards.ts:4`, `src/domain/approval-token-guards.ts:104`).  
Tests: reason/message assertions across stale/mismatch/required/replay (`tests/domain/approval-token-guards.test.ts:123`, `tests/domain/approval-token-guards.test.ts:149`, `tests/domain/approval-token-guards.test.ts:178`, `tests/domain/approval-token-guards.test.ts:248`).

6. Re-approval requires regenerated artifact and new token: `covered`  
Evidence: `validateReapprovalRequirement` enforces same lineage, strictly newer `planVersion`, updated revision for stale failures, and non-reused token id (`src/domain/approval-token-guards.ts:247`).  
Tests: stale and replay recovery scenarios enforce regeneration/new token and then allow success (`tests/domain/approval-token-guards.test.ts:289`, `tests/domain/approval-token-guards.test.ts:434`).

### Spec: persistence-integrity-and-quarantine

1. Snapshot envelopes include integrity metadata: `covered`  
Evidence: envelope adds schema/version linkage and integrity payload digest/byte size (`src/persistence/snapshot-recovery.ts:76`).  
Tests: valid envelope load path (`tests/persistence/snapshot-recovery.test.ts:27`).

2. Load validates schema/integrity before authority handoff: `covered`  
Evidence: envelope parse + schema compatibility + checksum checks run before `validateApartmentDocument` authority handoff (`src/persistence/snapshot-recovery.ts:158`).  
Tests: incompatible schema quarantined before handoff (`tests/persistence/snapshot-recovery.test.ts:77`).

3. Corrupt/malformed snapshots are quarantined without partial mutation: `covered`  
Evidence: load failures produce quarantine result and preserve prior committed value unless validated recovery source supplied (`src/persistence/snapshot-recovery.ts:95`, `src/persistence/snapshot-recovery.ts:114`).  
Tests: checksum mismatch quarantines and keeps last-known-good (`tests/persistence/snapshot-recovery.test.ts:49`).

4. Last-known-good remains available after load failure: `covered`  
Evidence: failed load returns `committed = input.lastKnownGood` unless deterministic recovery source is valid (`src/persistence/snapshot-recovery.ts:131`).  
Tests: `tests/persistence/snapshot-recovery.test.ts:49`.

5. Quarantine records are auditable/actionable: `covered`  
Evidence: structured `SnapshotQuarantineRecord` and audit trail with reason codes + recommended action (`src/persistence/snapshot-recovery.ts:32`, `src/persistence/snapshot-recovery.ts:39`, `src/persistence/snapshot-recovery.ts:266`).  
Tests: quarantine assertion includes identity/reason/time/action (`tests/persistence/snapshot-recovery.test.ts:49`).

6. Deterministic retry from known-valid source: `covered`  
Evidence: optional `recoveryEnvelope` is validated by same authority gate and recovery is audit-logged (`src/persistence/snapshot-recovery.ts:133`).  
Tests: repeated invocation with same inputs returns equal result and recovers from known-good source (`tests/persistence/snapshot-recovery.test.ts:117`).

## Verification Executed (origin/main verify worktree)

- `npm run test -- tests/domain/review-artifact.test.ts tests/domain/review-artifacts.test.ts tests/domain/approval-token-guards.test.ts tests/persistence/snapshot-recovery.test.ts`
  - Result: pass (`4` files, `27` tests).
- `npm run build`
  - Result: fail due unrelated pre-existing type errors outside wave-2 reconciliation scope (`src/app/preview-apply-guard.ts`, `src/assistant/planner-context.ts`, selected tests).

## Reconciliation Outcome

- Wave-2 review/persistence requirements are fully covered on merged `origin/main` as of `379f133`.
- No additional gap beads were discovered for the three audited wave-2 specs.
