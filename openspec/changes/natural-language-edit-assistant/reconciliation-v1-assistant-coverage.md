# V1 Assistant Reconciliation Coverage

Issue: `viz-z5ib.3.3`  
Date: 2026-03-25  
Audited merged baseline: `origin/main@ba8e040`

## Requirement Coverage Matrix

### Spec: planner-input

1. Bounded planning context: `covered`  
Evidence: planner envelope includes snapshot, selection, viewport, allowed assets/materials, active constraints, and recent history only (`src/domain/planner-substrate.ts:17`, `src/domain/planner-substrate.ts:108`, `src/domain/planner-substrate.ts:145`).  
Tests: `tests/domain/planner-substrate.test.ts:31`.

2. No unbounded transcript dump: `covered`  
Evidence: envelope schema has no transcript field and context assembly is limited to bounded slices/filters (`src/domain/planner-substrate.ts:17`, `src/domain/planner-substrate.ts:131`, `src/domain/planner-substrate.ts:162`).  
Tests: explicit assertion that `conversationHistory` is absent (`tests/domain/planner-substrate.test.ts:81`).

3. Stable context references: `covered`  
Evidence: selection and catalog context are emitted as stable IDs (entity/surface/space/asset/material) with slot identifiers (`src/domain/planner-substrate.ts:112`, `src/domain/planner-substrate.ts:155`, `src/domain/planner-substrate.ts:168`).  
Tests: selected entity and focused space IDs are preserved in envelope (`tests/domain/planner-substrate.test.ts:76`).

### Spec: structured-command-plans

1. Emit structured plans only: `covered`  
Evidence: plan contract requires structured fields (`planId`, `intentClass`, `riskTier`, `rationale`, `commands`) and rejects empty command sets (`src/domain/planner-substrate.ts:69`, `src/domain/planner-substrate.ts:187`, `src/domain/planner-substrate.ts:200`).  
Tests: plan creation and validation exercised via typed command arrays (`tests/domain/planner-substrate.test.ts:84`).

2. Preserve command ordering: `covered`  
Evidence: plan stores command arrays in-order and validation applies via `batch_apply` in that sequence (`src/domain/planner-substrate.ts:212`, `src/domain/planner-substrate.ts:223`).  
Tests: add-then-transform sequence validates successfully (`tests/domain/planner-substrate.test.ts:92`).

3. Validate before apply: `covered`  
Evidence: `validateStructuredCommandPlan` validates on a clone and returns rejected payloads without mutating source document (`src/domain/planner-substrate.ts:220`, `src/domain/planner-substrate.ts:233`).  
Tests: invalid outside-shell placement is rejected with validation code (`tests/domain/planner-substrate.test.ts:109`).

4. Keep plans human-reviewable: `covered`  
Evidence: plan requires rationale plus assumptions/risk tier and provenance summary serializes intent/risk/command count/review requirement for audit (`src/domain/planner-substrate.ts:74`, `src/domain/planner-substrate.ts:197`, `src/domain/planner-substrate.ts:333`).  
Tests: plan rationale and review-required staging paths are covered (`tests/domain/planner-substrate.test.ts:157`).

### Spec: provenance

1. Record assistant provenance: `covered`  
Evidence: provenance records include actor, user request, resolved intent, selected context IDs, plan summary, and validation-derived outcome metadata (`src/domain/planner-substrate.ts:273`, `src/domain/planner-substrate.ts:306`, `src/domain/planner-substrate.ts:314`).  
Tests: accepted path asserts assistant provenance and request capture (`tests/domain/planner-substrate.test.ts:122`).

2. Preserve provenance with state: `covered`  
Evidence: accepted outcomes replace final history entry after apply; non-accepted outcomes append history without mutating entities (`src/domain/planner-substrate.ts:260`, `src/domain/planner-substrate.ts:293`).  
Tests: accepted mutates state + history; staged/rejected preserve entity set and still record history (`tests/domain/planner-substrate.test.ts:142`, `tests/domain/planner-substrate.test.ts:172`, `tests/domain/planner-substrate.test.ts:194`).

3. Distinguish accepted/staged/clarified/rejected outcomes: `covered`  
Evidence: provenance recorder supports any `HistoryOutcomeStatus` target status and stores explicit outcome status/reason/validation codes (`src/domain/planner-substrate.ts:255`, `src/domain/planner-substrate.ts:314`).  
Tests: accepted/staged/rejected outcomes are asserted (`tests/domain/planner-substrate.test.ts:147`, `tests/domain/planner-substrate.test.ts:174`, `tests/domain/planner-substrate.test.ts:196`).

### Spec: intent-resolution

1. Resolve to bounded edit intents: `covered`  
Evidence: assistant turn resolution maps supported utterances into typed apartment commands and explicit routes/outcomes (`src/app/assistant-flow.ts:61`, `src/app/assistant-flow.ts:128`, `src/app/assistant-flow.ts:174`).  
Tests: bounded recolor and sofa placement intent resolution are verified (`tests/app/assistant-flow.test.ts:42`, `tests/app/assistant-flow.test.ts:86`).

2. Preserve unsupported intent boundaries: `covered`  
Evidence: structural/shell/plumbing requests are explicitly rejected as out-of-scope v1 (`src/app/assistant-flow.ts:96`, `src/app/assistant-flow.ts:271`).  
Tests: structural wall request returns unsupported rejection (`tests/app/assistant-flow.test.ts:141`).

3. Resolve deictic references: `covered`  
Evidence: recolor flow requires/uses selected entity context and add flow uses selected anchor space context (`src/app/assistant-flow.ts:143`, `src/app/assistant-flow.ts:179`).  
Tests: "make that sofa blue" resolves against selected entity context (`tests/app/assistant-flow.test.ts:42`).

4. Avoid false certainty: `covered`  
Evidence: unresolved target/color and ambiguous table utterances route to clarification rather than fabricated apply (`src/app/assistant-flow.ts:134`, `src/app/assistant-flow.ts:144`, `src/app/assistant-flow.ts:113`).  
Tests: unresolved deictic target requests clarification (`tests/app/assistant-flow.test.ts:69`).

### Spec: ambiguity-handling

1. Require clarification for unresolved ambiguity: `covered`  
Evidence: ambiguous/missing context routes to `ask_clarification` with explicit follow-up prompts (`src/app/assistant-flow.ts:113`, `src/app/assistant-flow.ts:136`, `src/app/assistant-flow.ts:146`).  
Tests: unclear deictic and color-substring cases both request clarification (`tests/app/assistant-flow.test.ts:69`, `tests/app/assistant-flow.test.ts:159`).

2. Present reviewable alternatives: `covered`  
Evidence: assistant emits multiple validated candidate plans with option labels/rationale and waits for option selection (`src/app/assistant-flow.ts:181`, `src/app/assistant-flow.ts:230`, `src/app/assistant-flow.ts:240`).  
Tests: alternatives are presented and option choice routes to staged review (`tests/app/assistant-flow.test.ts:86`, `tests/app/assistant-flow.test.ts:107`).

3. Auto-apply only low-risk deterministic edits: `covered`  
Evidence: recolor auto-apply occurs only after deterministic command validation; other uncertain flows route to review/alternatives (`src/app/assistant-flow.ts:159`, `src/app/assistant-flow.ts:169`, `src/app/assistant-flow.ts:220`).  
Tests: deterministic recolor applies; alternatives require review/approval path (`tests/app/assistant-flow.test.ts:42`, `tests/app/create-viewer-app.runtime.test.ts:344`).

4. Reject unsafe ambiguity: `covered`  
Evidence: unsafe/no-safe-candidate/unsupported requests are rejected with explicit reason codes and non-commit behavior (`src/app/assistant-flow.ts:96`, `src/app/assistant-flow.ts:216`, `src/app/assistant-flow.ts:261`).  
Tests: unsupported structural request is rejected with reason code (`tests/app/assistant-flow.test.ts:152`).

### Spec: conversational-response

1. Speak plainly about system state: `covered`  
Evidence: outcome state is converted into explicit HUD state labels (`Clarification needed`, `Preview staged`, `Review required`, `Applied`, `Rejected`) and paired with concise decision summary (`src/app/create-viewer-app.ts:305`, `src/app/create-viewer-app.ts:689`).  
Tests: runtime assertions verify `Review required` then `Applied` state transitions (`tests/app/create-viewer-app.runtime.test.ts:362`, `tests/app/create-viewer-app.runtime.test.ts:371`).

2. Do not overclaim execution: `covered`  
Evidence: review routing stages preview without commit; approval apply only claims `Applied` when `applyCurrentPreview` succeeds; failed apply paths force rejected messaging (`src/app/create-viewer-app.ts:310`, `src/app/create-viewer-app.ts:319`, `src/app/create-viewer-app.ts:399`).  
Tests: option flow stages preview first (`tests/app/create-viewer-app.runtime.test.ts:367`) and commits only after approval (`tests/app/create-viewer-app.runtime.test.ts:369`).

3. Explain rejections: `covered`  
Evidence: unsupported and validation failures emit explicit reason codes and actionable summaries (`src/app/assistant-flow.ts:97`, `src/app/assistant-flow.ts:254`, `src/app/assistant-flow.ts:261`).  
Tests: structural request asserts rejected route + explicit reason code/message (`tests/app/assistant-flow.test.ts:152`).

4. Keep responses concise and action-oriented: `covered`  
Evidence: response copy is short and next-action oriented across clarification/review/rejection/apply branches (`src/app/assistant-flow.ts:76`, `src/app/assistant-flow.ts:118`, `src/app/assistant-flow.ts:124`, `src/app/assistant-flow.ts:170`).  
Tests: response content checks for action guidance on clarify/review/apply paths (`tests/app/assistant-flow.test.ts:83`, `tests/app/assistant-flow.test.ts:103`, `tests/app/assistant-flow.test.ts:190`).

## Verification Executed

- `npm run test -- tests/domain/planner-substrate.test.ts tests/app/assistant-flow.test.ts tests/app/create-viewer-app.runtime.test.ts`
  - Result: pass (`3` files, `17` tests).

## Reconciliation Outcome

- All six `natural-language-edit-assistant` spec sections are covered by merged implementation and tests on `origin/main@ba8e040`.
- No uncovered requirements were found; no additional child beads were created from this reconciliation pass.
