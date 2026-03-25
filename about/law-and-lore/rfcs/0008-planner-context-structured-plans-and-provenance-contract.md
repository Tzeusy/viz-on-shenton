# RFC 0008: Planner Context, Structured Plans, and Provenance Contract

**Status:** Draft
**Author:** Codex
**Date:** 2026-03-25

## Summary

Define the contractual boundary between natural-language intent and deterministic apartment mutation by specifying planner input envelope rules, structured command plan schema, risk tiering, validator handoff, and provenance records.

## Motivation

RFC 0002 sets the architectural direction for plan/review/apply, but implementation needs a concrete wire contract to keep planner behavior bounded, reviewable, and auditable.

Doctrine links:
- Vision rule 2: LLM emits structured intents and never mutates runtime state directly.
- Vision rule 3: every change is attributable and reversible.
- Vision rule 5: trust requires explicit explanation of what was proposed/applied/rejected.
- V1 scope: assistant must support bounded edit families over one curated apartment.

OpenSpec links:
- `natural-language-edit-assistant`
- `canonical-document-and-command-spine`
- `review-and-persistence-flow`
- `editor-runtime-and-selection`

## Design

### Planner authority boundary

- Planner is a proposal generator, not an executor.
- Planner SHALL output structured plans only.
- Planner SHALL NOT write apartment state, runtime objects, or source code.
- Every proposed command SHALL pass deterministic validator/executor checks before commit.

### Planner input envelope contract

Planner input SHALL be a bounded payload containing only context needed for the current edit request.

Required envelope sections:

- `request`: user utterance and request ID
- `apartment_snapshot_ref`: stable snapshot/version reference to canonical state
- `selection_context`: selected entity/surface IDs and relevant anchor/space IDs
- `viewport_context`: bounded camera/visible-region summary (no raw renderer internals)
- `allowed_catalog_context`: candidate assets/materials and compatibility constraints
- `active_constraints`: spatial and policy constraints relevant to requested edit family
- `recent_history_context`: minimal accepted/rejected events relevant for disambiguation

Normative rules:

- Full transcript dumping is forbidden when bounded context suffices.
- Context references SHALL use stable IDs from canonical state/catalog.
- Input envelope size policy SHALL cap tokens/fields to reduce hallucination surface.
- If required context is missing, planner SHALL return `needs_clarification` instead of guessing.

### Structured plan schema contract

Planner output SHALL conform to a stable schema:

- `plan_id`
- `source_request_id`
- `intent_class` (bounded v1 intent taxonomy)
- `risk_tier` (`low|medium|high`)
- `commands[]` ordered apartment commands (no freeform imperative text)
- `rationale[]` concise, user-reviewable justification
- `assumptions[]` explicit unresolved assumptions
- `requires_review` boolean with `review_reason` list
- `confidence` bounded numeric estimate for ranking, never used as authority

Normative rules:

- Empty `commands[]` with no rejection/clarification state is invalid.
- Command ordering SHALL preserve dependencies between commands.
- Plans referencing uncatalogued IDs are invalid before validation stage.

### Intent and risk tier contract

Risk tiers SHALL drive routing behavior:

- `low`: deterministic target + deterministic command path + no policy review flag.
- `medium`: valid but ambiguous among multiple acceptable targets/options.
- `high`: spatial/policy impact, multi-entity effects, or edge-case safety concerns.

Routing rules:

- `low` MAY auto-apply only after validator success and policy check.
- `medium` MUST stage review or request user selection among alternatives.
- `high` MUST require explicit review and approval before apply.

### Deterministic validation handoff contract

- Executor is the sole component that mutates canonical state.
- Validator SHALL evaluate schema, ID existence, catalog legality, compatibility, spatial constraints, and policy guards.
- Planner output SHALL be treated as untrusted input until validation passes.
- Validation failures SHALL produce machine-readable error codes + user-displayable explanation fields.

### Provenance contract

Every planner invocation SHALL produce a provenance record, including rejected attempts.

Required provenance fields:

- request metadata: request ID, timestamp, actor role
- context digest: snapshot/version refs and selected context IDs
- plan digest: plan ID, intent class, risk tier, command hashes/order
- validation outcome: accepted/rejected/staged/clarified with reason codes
- apply outcome: committed command IDs and resulting history references, if committed

Normative rules:

- Provenance SHALL be durable with canonical history for committed edits.
- Rejected and clarified outcomes SHALL still be recorded with reason codes.
- Provenance entries SHALL distinguish staged preview from committed state change.

### Reviewability and user-facing truthfulness contract

- Planner rationale SHALL be human-reviewable and tied to concrete targets.
- Assistant responses SHALL never overclaim apply state.
- If plan is staged only, user message SHALL explicitly state “previewed/staged, not committed.”
- Unsupported requests SHALL return explicit out-of-scope classification with safe alternatives when available.

### Failure behavior contract

Planner pipeline SHALL return explicit terminal states:

- `clarification_required`
- `rejected_unsupported`
- `rejected_invalid`
- `staged_for_review`
- `validated_for_apply`
- `applied`

Each state SHALL include:

- stable status code
- concise explanation text
- next action hint for UI/assistant

## Integration

- Refines RFC 0002 with concrete I/O and state contracts for planner loop behavior.
- Depends on RFC 0001 canonical IDs/schema authority for all references.
- Integrates with library policy from RFC 0007 for grounded candidate sets and compatibility checks.
- Aligns with OpenSpec:
  - `natural-language-edit-assistant/specs/planner-input/spec.md`
  - `natural-language-edit-assistant/specs/structured-command-plans/spec.md`
  - `natural-language-edit-assistant/specs/provenance/spec.md`
  - `natural-language-edit-assistant/specs/ambiguity-handling/spec.md`
  - `natural-language-edit-assistant/specs/intent-resolution/spec.md`
  - `natural-language-edit-assistant/specs/conversational-response/spec.md`
- Feeds review/apply behavior in `review-and-persistence-flow`.

## Alternatives Considered

### Allow free-form prose plans interpreted later

Rejected. Too ambiguous for deterministic validation and provenance.

### Let planner mutate canonical state directly

Rejected. Violates authority boundaries and removes deterministic safety checks.

### Use full raw transcript and full scene internals every turn

Rejected. Increases noise, privacy risk, and false grounding; bounded context is safer and more reliable.

## V1 Scope

Included in v1:

- bounded planner input envelope with stable ID references
- structured command plan schema with explicit risk tier and review flags
- deterministic validator handoff before apply
- durable provenance records for accepted, staged, clarified, and rejected outcomes
- truthful assistant state communication aligned with execution state

Deferred beyond v1:

- multi-user planner arbitration or collaborative conflict resolution
- unbounded long-horizon memory planning across many apartments
- autonomous planner execution across unsupported command families
- optimizer loops that rewrite prior accepted design history without explicit user intent
