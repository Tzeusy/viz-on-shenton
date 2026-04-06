# Epic Report: viz-z5ib.7.5

## Scope
- Epic: `viz-z5ib.7` (wave-2 assistant governance alignment)
- Report bead: `viz-z5ib.7.5`
- Specs audited:
  - `openspec/changes/rfc-assistant-governance-alignment-wave-2/specs/planner-context-compaction-and-budgets/spec.md`
  - `openspec/changes/rfc-assistant-governance-alignment-wave-2/specs/assistant-state-vocabulary-and-truthfulness/spec.md`
  - `openspec/changes/rfc-assistant-governance-alignment-wave-2/specs/rfc-source-attribution-governance/spec.md`
- Evidence baseline:
  - Merged upstream snapshot reviewed at `origin/main@6204a9df51497fe9af321abbe19a14e7b859c8d0` (2026-03-25)
  - Prior reconciliation artifacts:
    - `openspec/changes/rfc-assistant-governance-alignment-wave-2/reconciliation-viz-z5ib.7.10.md`

## Child Bead Status Snapshot (2026-03-25)
- Initial implementation beads merged: `viz-z5ib.7.1` (PR #10), `viz-z5ib.7.2` (PR #11), `viz-z5ib.7.3` (PR #13)
- Reconciliation chain merged: `viz-z5ib.7.4` (PR #43), `viz-z5ib.7.10` (PR #36)
- Gap-closure beads merged: `viz-z5ib.7.6` (PR #29), `viz-z5ib.7.7` (PR #26), `viz-z5ib.7.8` (PR #25), `viz-z5ib.7.9` (PR #28), `viz-z5ib.7.11` (PR #34)

## Delivered Behavior Summary

### 1) Planner context compaction and budgets
- Deterministic tier policy is implemented with explicit `small|standard|heavy` thresholds and token targets.
  - Evidence: `src/assistant/planner-context.ts` (`PLANNER_CONTEXT_BUDGET_POLICY`, `PLANNER_CONTEXT_BUDGET_POLICY_VERSION`)
- Compaction ordering and anchor preservation are deterministic.
  - Evidence: `compactPlannerContext` / `compactToBudgetAndTierLimits` in `src/assistant/planner-context.ts`
- Unsafe overflow paths return explicit safe outcomes (`needs_clarification` / `needs_rescope`) with machine-readable overflow reason.
  - Evidence: `PlannerContextCompactionResult` + fallback branches in `src/assistant/planner-context.ts`
- Audit metadata is emitted for each compaction.
  - Evidence: `PlannerContextCompactionMetadata` payload in `src/assistant/planner-context.ts`
- Budget policy changes are now governance-gated (version bump + compatibility evidence required).
  - Evidence: `evaluatePlannerContextBudgetPolicyGovernance` and release snapshot assertions in `src/assistant/planner-context.ts`
- Test coverage:
  - `tests/assistant/planner-context.test.ts` (tier behavior, ordering, overflow safety, metadata, governance pass/fail cases)

### 2) Assistant outcome-state vocabulary and truthfulness
- Canonical outcome-state vocabulary is enforced: `clarified`, `staged`, `awaiting_approval`, `applied`, `rejected`, `failed`.
  - Evidence: `CANONICAL_ASSISTANT_OUTCOME_STATES` in `src/assistant/response-contract.ts`
- `applied` is guarded by deterministic validation + committed mutation checks.
  - Evidence: `createAppliedResponse` in `src/assistant/response-contract.ts`
- Rejections require machine-readable reason category and concrete safe next step.
  - Evidence: `createRejectedResponse` in `src/assistant/response-contract.ts`
- Clarification prompts are bounded and intent-scoped.
  - Evidence: `createClarificationResponse` signal allowlists + caps in `src/assistant/response-contract.ts`
- Response verbosity/latency guardrails preserve edit flow.
  - Evidence: `ASSISTANT_RESPONSE_GUARDRAILS` + message/next-step constraints in `src/assistant/response-contract.ts`
- Vocabulary rollout governance is versioned with fingerprint locking and consumer compatibility guidance.
  - Evidence: `assertAssistantOutcomeVocabularyGovernance` and release metadata in `src/config/assistant-outcome-vocabulary.ts`
- Test coverage:
  - `tests/assistant/response-contract.test.ts`
  - `tests/config/assistant-outcome-vocabulary.test.ts`

### 3) RFC source-attribution governance
- Assistant-facing requirements are checked for subsystem RFC sources and umbrella-only drift.
  - Evidence: `evaluateRfcSourceAttributionGovernance` in `src/config/rfc-source-attribution-governance.ts`
- Source-diff rationale/history requirements and cross-change conflict checks are enforced.
  - Evidence: same evaluator (`SOURCE_CHANGE_MISSING_RATIONALE`, `CROSS_CHANGE_SOURCE_CONFLICT` paths)
- Traceability proof requirements and performance-policy RFC 0010 linkage checks are enforced.
  - Evidence: same evaluator (`TRACEABILITY_PROOF_MISSING`, `PERFORMANCE_POLICY_RFC0010_REQUIRED`)
- Acceptance-time gate integration exists with machine-readable pass/fail output and non-zero exit behavior.
  - Evidence: `runRfcSourceAttributionGovernanceGate` in `src/config/rfc-source-attribution-governance-gate.ts`, CLI script `scripts/verify-rfc-source-attribution-governance.mjs`, and npm script `verify:rfc-source-attribution-governance`
- Test coverage:
  - `tests/config/rfc-source-attribution-governance.test.ts`
  - `tests/config/rfc-source-attribution-governance-gate.test.ts`

## Coverage Status vs Wave-2 Specs

### planner-context-compaction-and-budgets
- Requirement count: 6
- Coverage: 6/6 full
- Status: complete

### assistant-state-vocabulary-and-truthfulness
- Requirement count: 6
- Coverage: 6/6 full
- Status: complete

### rfc-source-attribution-governance
- Requirement count: 6
- Coverage: 6/6 full
- Status: complete

### Overall wave-2 governance coverage
- Total requirement count: 18
- Coverage: 18/18 full
- Status: complete

## Verification Evidence (recorded in merged reconciliation chain)
- Targeted governance suites: pass (`46/46`) as recorded in
  - `openspec/changes/rfc-assistant-governance-alignment-wave-2/reconciliation-viz-z5ib.7.10.md`
- Real governance gate command: pass (`violationCount: 0`) after PR #34 gap closure, as recorded in
  - `openspec/changes/rfc-assistant-governance-alignment-wave-2/reconciliation-viz-z5ib.7.10.md`

## Residual Risks
- Workflow enforcement risk:
  - Source-attribution governance remains effective only if `verify:rfc-source-attribution-governance` is consistently run in acceptance/review paths.
- Contract drift risk:
  - Future edits to planner thresholds or outcome-state semantics can bypass intent unless maintainers keep governance assertions/tests mandatory in CI and review checklists.
- Branch skew risk:
  - Worker worktrees may lag `origin/main`; governance conclusions should continue to cite explicit audited commit SHAs.

## Follow-up Recommendations
- Keep `verify:rfc-source-attribution-governance` as a required gate for assistant-governance spec changes.
- Add/maintain CI wiring that runs:
  - `npm test -- tests/assistant/planner-context.test.ts tests/assistant/response-contract.test.ts tests/config/assistant-outcome-vocabulary.test.ts tests/config/rfc-source-attribution-governance.test.ts tests/config/rfc-source-attribution-governance-gate.test.ts`
  - `npm run verify:rfc-source-attribution-governance -- --baseline-ref '' --pretty`
- When governance constants/policies change, require:
  - explicit version bump
  - compatibility rationale
  - updated release metadata and consumer guidance
