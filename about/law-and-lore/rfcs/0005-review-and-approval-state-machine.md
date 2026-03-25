# RFC 0005: Review and Approval State Machine

**Status:** Draft
**Author:** Codex
**Date:** 2026-03-25

## Summary

Define the authoritative review and approval state machine for non-trivial apartment edits. This RFC formalizes how proposed command plans move through preview, approval, apply, rejection, cancellation, and stale invalidation while preserving canonical document authority.

This RFC extends RFC 0002's planner/apply boundary with explicit state transitions, transition guards, and user-visible trust behavior.

## Motivation

Doctrine and v1 scope make review a product requirement, not a UI convenience:

- Vision rule 5: user trust beats model fluency.
- Vision rule 1: canonical apartment document remains the source of truth.
- Vision rule 2: planner emits intents but cannot apply directly.
- `about/heart-and-soul/v1.md` requires a plan/review/apply loop for ambiguous or high-impact edits.

RFC 0002 establishes lifecycle intent, but does not define a strict state machine. Without this RFC, implementations tend to diverge in preview handling, stale approval safety, and auditability.

## Design

### Core model

The system maintains two distinct state domains:

1. `committed_state`: canonical apartment document plus committed history (RFC 0001 authority).
2. `review_state`: transient review artifact for one proposed plan version.

`review_state` is never authoritative. It is disposable and must not mutate committed state without explicit approval and successful validation.

### Review artifact contract

A review artifact SHALL include:

- `reviewId`: stable ID for the current review session
- `planId`: stable ID for the proposed plan payload
- `planVersion`: monotonic version for stale detection
- `riskTier`: `low` | `medium` | `high`
- `createdAt`
- `source`: `assistant` | `manual`
- `baseDocumentRevision`: committed revision hash/version used to build preview
- `commands`: ordered command list (RFC 0002 + command engine contracts)
- `diffSummary`: affected targets and intended effect summary
- `reviewReason`: ambiguity, high-impact, policy gate, or manual-forced-review

### Risk tiers and review gate

Risk tiers SHALL be assigned before apply:

- `low`: deterministic target, deterministic command sequence, no policy boundary risk.
- `medium`: deterministic but user-significant or multi-target edits.
- `high`: ambiguity, major layout impact, or elevated constraint sensitivity.

Policy:

- `low` MAY auto-apply if all guards pass and policy allows.
- `medium` SHALL enter explicit review before apply.
- `high` SHALL enter explicit review and require user approval.

### State machine

Canonical state machine:

- `idle`
- `proposed`
- `preview_ready`
- `awaiting_approval`
- `approved_pending_apply`
- `applied`
- `rejected`
- `cancelled`
- `stale`
- `failed`

Transition table:

1. `idle -> proposed`
Condition: planner/manual path produced a structured plan candidate.

2. `proposed -> preview_ready`
Condition: plan passes schema checks and preview generation succeeds.

3. `preview_ready -> awaiting_approval`
Condition: `riskTier` requires review or policy forces review.

4. `preview_ready -> approved_pending_apply`
Condition: `riskTier=low` and auto-apply policy allows immediate commit path.

5. `awaiting_approval -> approved_pending_apply`
Condition: explicit user approval with matching `reviewId` and `planVersion`.

6. `awaiting_approval -> rejected`
Condition: explicit user reject.

7. `awaiting_approval -> cancelled`
Condition: user cancels review or starts a new incompatible request.

8. `awaiting_approval -> stale`
Condition: committed state revision changes from `baseDocumentRevision`.

9. `approved_pending_apply -> applied`
Condition: validation + command execution succeed against current committed revision.

10. `approved_pending_apply -> stale`
Condition: pre-apply stale check fails.

11. `approved_pending_apply -> failed`
Condition: validation/execution/persistence fail.

12. `stale -> proposed`
Condition: system re-plans from latest committed state.

13. `rejected|cancelled|failed|applied -> idle`
Condition: review artifact disposed or archived.

### Transition guards

The following guards SHALL be enforced before `applied`:

- `guard.review_identity_match`: approval token must match current `reviewId` and `planVersion`.
- `guard.base_revision_match`: committed revision must equal review base revision.
- `guard.validation_pass`: all commands validate on current committed state.
- `guard.policy_pass`: command family/risk policy permits apply.

If any guard fails, state SHALL transition to `stale` or `failed`, never `applied`.

### Preview semantics

Preview is representational, not committed:

- Preview SHALL be derived from the same command path used for apply (clone/simulate then render).
- Preview SHALL remain visually distinct from committed state.
- Clearing preview SHALL leave committed state unchanged.
- Preview artifacts SHALL be invalidated when selected targets disappear or document revision changes.

### Approval semantics

- Approval is for one exact plan version, not a class of future changes.
- Approval SHALL be idempotent: repeated approval on an already-consumed review token must not duplicate apply.
- Approval SHALL be rejected when stale, invalid, or policy-incompatible.
- On approval failure, the system SHALL emit explicit, machine-readable failure reason codes.

### Stale preview handling

A review artifact is stale if any of the following occur:

- committed revision changed
- targeted entity/surface identity changed or removed
- catalog compatibility context changed
- policy/risk classification changed in a way that invalidates prior approval

When stale:

- UI SHALL show stale status explicitly.
- prior approval tokens SHALL be invalid.
- user MAY request refresh/re-plan.

### Outcome and audit contract

Each review lifecycle SHALL emit a durable outcome record:

- `outcome`: `applied` | `rejected` | `cancelled` | `stale` | `failed`
- `reasonCode`
- `reviewId`, `planId`, `planVersion`
- `baseDocumentRevision`, `finalDocumentRevision` when applied
- timestamp and actor (`user`, `system`)

This record supports RFC 0008 provenance and user trust explanations.

### Failure behavior

Failure behavior SHALL be explicit and non-destructive:

- Validation failure: remain uncommitted; produce explicit reason.
- Apply failure: remain uncommitted; preserve last known good committed state.
- Persistence failure after apply intent: treat as failed commit and surface recovery action.

## Integration

- Depends on RFC 0001 canonical authority and immutable committed state semantics.
- Extends RFC 0002 lifecycle by making review/apply transitions normative.
- Provides execution contract for OpenSpec `review-and-persistence-flow`:
  - `preview-flow`
  - `approval-flow`
  - `failure-recovery-messaging`
- Connects to OpenSpec `natural-language-edit-assistant` for risk and conversational truthfulness.
- Should align with runtime projection contract and command engine validation semantics.

## Alternatives Considered

### Auto-apply all edits

Rejected. Violates trust requirement for ambiguous or high-impact edits and increases irreversible mistakes.

### UI-only review semantics without a domain state machine

Rejected. Leads to inconsistent behavior across runtime, planner, and persistence layers.

### Keep stale handling best-effort

Rejected. Approval on stale previews creates silent drift between user intent and committed result.

### Merge review state into canonical document by default

Rejected for v1. Transient review artifacts should not become authority unless explicitly committed.

## V1 Scope

In scope:

- Explicit review state machine and guards
- Risk-tier gate policy
- Stale detection and stale approval rejection
- Outcome records and reason codes
- Preview/apply separation guarantees

Out of scope:

- Multi-user approval workflows
- Role-based policy variations beyond single-primary-user model
- Distributed consensus for concurrent reviewers
- Long-lived collaborative review branches
