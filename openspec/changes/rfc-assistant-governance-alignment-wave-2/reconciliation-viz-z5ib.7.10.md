# Gen-2 Reconciliation Evidence (`viz-z5ib.7.10`)

Evaluated against `origin/main` commit `9bac05a` (includes merged gap fix `viz-z5ib.7.11` / PR #34).

## Requirement-to-code coverage

### planner-context-compaction-and-budgets

| Requirement | Coverage | Evidence |
| --- | --- | --- |
| Planner input budget tiers are explicit | Full | `src/assistant/planner-context.ts` defines deterministic tier policy and limits; `tests/assistant/planner-context.test.ts` asserts exact tier behavior. |
| Context compaction ordering is deterministic | Full | `compactToBudgetAndTierLimits` applies fixed drop order and deterministic normalization in `src/assistant/planner-context.ts`; ordering is asserted in `tests/assistant/planner-context.test.ts`. |
| Mandatory context anchors cannot be dropped | Full | Mandatory anchor enforcement lives in `src/assistant/planner-context.ts` and is covered by overflow/retention scenarios in `tests/assistant/planner-context.test.ts`. |
| Overflow fallback is explicit and safe | Full | Explicit `needs_clarification` / `needs_rescope` fallback outcomes are emitted from `src/assistant/planner-context.ts`; guarded fallback paths are tested in `tests/assistant/planner-context.test.ts`. |
| Context compaction emits audit metadata | Full | Compaction metadata contract + emission are implemented in `src/assistant/planner-context.ts`; machine-readable metadata is asserted in `tests/assistant/planner-context.test.ts`. |
| Budget policy changes are compatibility-governed | Full | Governance evaluator and assertion path enforce version/compatibility evidence in `src/assistant/planner-context.ts`; pass/fail governance transitions are covered in `tests/assistant/planner-context.test.ts`. |

### assistant-state-vocabulary-and-truthfulness

| Requirement | Coverage | Evidence |
| --- | --- | --- |
| Outcome-state vocabulary is canonical | Full | Canonical vocabulary lives in `src/assistant/response-contract.ts` and `src/config/assistant-outcome-vocabulary.ts`; exact label contracts are tested in `tests/assistant/response-contract.test.ts` and `tests/config/assistant-outcome-vocabulary.test.ts`. |
| Assistant claims must match actual workflow state | Full | `createAppliedResponse` in `src/assistant/response-contract.ts` gates `applied` claims on deterministic validation + committed mutation; covered in `tests/assistant/response-contract.test.ts`. |
| Rejection responses include explicit reason and next step | Full | Rejection payload guards in `src/assistant/response-contract.ts` require reason category + actionable next step; validated in `tests/assistant/response-contract.test.ts`. |
| Clarification prompts are scoped and bounded | Full | Signal allowlists, dedupe, and bounded clarification prompts are implemented in `src/assistant/response-contract.ts`; bounded behavior is verified in `tests/assistant/response-contract.test.ts`. |
| Response verbosity and latency preserve edit flow | Full | Verbosity/actionability guardrails are enforced in `src/assistant/response-contract.ts`; regression checks exist in `tests/assistant/response-contract.test.ts`. |
| State vocabulary changes require governed rollout | Full | Versioned vocabulary governance and compatibility guidance checks are implemented in `src/config/assistant-outcome-vocabulary.ts`; rollout discipline is tested in `tests/config/assistant-outcome-vocabulary.test.ts`. |

### rfc-source-attribution-governance

| Requirement | Coverage | Evidence |
| --- | --- | --- |
| Assistant-facing specs require subsystem RFC sources | Full | Enforcement in `src/config/rfc-source-attribution-governance.ts`; coverage in `tests/config/rfc-source-attribution-governance.test.ts`. |
| Umbrella-only attribution is flagged as drift | Full | Umbrella-only detection in `src/config/rfc-source-attribution-governance.ts`; coverage in `tests/config/rfc-source-attribution-governance.test.ts`. |
| Source updates are versioned and reviewable | Full | Baseline-vs-candidate source-diff rationale/history checks in `src/config/rfc-source-attribution-governance.ts`; covered in `tests/config/rfc-source-attribution-governance.test.ts`. |
| Cross-change source consistency is enforced | Full | Cross-change conflict detection + reconciliation behavior in `src/config/rfc-source-attribution-governance.ts`; covered in `tests/config/rfc-source-attribution-governance.test.ts`. |
| Acceptance gates require traceability proof | Full | Traceability proof enforcement in `src/config/rfc-source-attribution-governance.ts`, gate metadata in `openspec/changes/rfc-assistant-governance-alignment-wave-2/governance/rfc-source-attribution-gate.json`, and gate integration coverage in `tests/config/rfc-source-attribution-governance-gate.test.ts`. |
| Performance-policy references are preserved where relevant | Full | Performance-sensitive RFC 0010 requirement check is enforced in `src/config/rfc-source-attribution-governance.ts`; planner-context spec now includes RFC 0010 on relevant `Source:` lines (`openspec/changes/rfc-assistant-governance-alignment-wave-2/specs/planner-context-compaction-and-budgets/spec.md`: lines 18, 29, 40) and the real gate run returns zero violations. |

## Verification

- `npm test -- tests/assistant/planner-context.test.ts tests/assistant/response-contract.test.ts tests/config/assistant-outcome-vocabulary.test.ts tests/config/rfc-source-attribution-governance.test.ts tests/config/rfc-source-attribution-governance-gate.test.ts` -> **pass** (`46/46`).
- `npm run verify:rfc-source-attribution-governance -- --baseline-ref '' --pretty` -> **pass** (`status: pass`, `violationCount: 0`).

## Reconciliation outcome

Gen-2 reconciliation is **closable**: all 18/18 wave-2 assistant-governance requirements are fully covered with executable verification evidence.
