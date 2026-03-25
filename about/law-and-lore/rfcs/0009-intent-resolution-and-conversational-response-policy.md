# RFC 0009: Intent Resolution and Conversational Response Policy

**Status:** Draft
**Author:** Codex
**Date:** 2026-03-25

## Summary

Define the normative contract for how natural-language requests become bounded edit intents, how ambiguity is handled, and how the assistant speaks about system state without overclaiming execution.

This RFC sharpens RFC 0002 by specifying the intent taxonomy, deictic resolution policy, ambiguity routing, and response truthfulness rules required by `natural-language-edit-assistant` OpenSpec capabilities.

## Motivation

RFC 0002 establishes the planner/apply boundary but remains high-level for day-to-day implementation and review. As assistant-facing behavior expands, the project needs explicit contracts for:

- what intents are valid in v1,
- when clarification or review is mandatory,
- how deictic references are grounded,
- how the assistant reports staged/applied/rejected outcomes.

Doctrine links:
- Vision rule 2: the LLM emits structured edit intents only.
- Vision rule 4: edits must respect spatial constraints.
- Vision rule 5: user trust beats model fluency.
- V1 scope: supported command families and plan/review/apply loop.

OpenSpec links:
- `natural-language-edit-assistant/specs/intent-resolution/spec.md`
- `natural-language-edit-assistant/specs/ambiguity-handling/spec.md`
- `natural-language-edit-assistant/specs/conversational-response/spec.md`

## Design

### Intent class boundary

The resolver SHALL map each user request into exactly one of these classes:

1. `supported_deterministic_edit`
2. `supported_ambiguous_edit`
3. `supported_but_unsafe_without_review`
4. `unsupported_v1_request`
5. `invalid_request_shape`

No request may bypass this classification step.

### Supported v1 intent families

The resolver SHALL only emit bounded intents that can compile into v1 command families:

- add entity
- update transform
- update entity material
- remove entity

When downstream command surface expands (for example, replace asset or update surface material), this RFC SHALL be amended to add corresponding intent families.

### Unsupported boundary policy

The resolver SHALL classify as `unsupported_v1_request` when intent implies:

- structural shell/wall/plumbing changes,
- unconstrained text-to-mesh generation,
- multi-user workflow or approvals beyond the current single-user loop,
- non-canonical mutation paths.

Unsupported classification SHALL include a machine-readable reason code and a human-facing explanation.

### Deictic resolution policy

For phrases like "that sofa", "this table", or "here", resolution SHALL follow this precedence:

1. explicit canonical IDs mentioned in tool-aware contexts,
2. active selection context from runtime,
3. local viewport focus context,
4. recent accepted target from session provenance.

If two or more candidates remain plausible after precedence rules, the resolver SHALL mark target ambiguity and MUST NOT silently guess.

### Ambiguity routing

After intent classification and deictic binding, the resolver SHALL choose exactly one action:

1. `ask_clarification` when target/asset/change is unresolved,
2. `present_alternatives` when multiple valid plans exist,
3. `route_to_review` when risk is non-trivial,
4. `route_to_validation` for deterministic low-risk edits,
5. `reject_request` for unsupported/unsafe cases.

### Clarification contract

Clarification prompts SHALL:

- ask one concrete disambiguation question at a time,
- include candidate labels that map to stable IDs,
- avoid claiming that a command has already been applied,
- preserve the original user intent in provenance.

### Alternative-plan contract

When `present_alternatives` is selected, each candidate SHALL include:

- target identity,
- command sequence preview,
- key trade-off or risk note,
- required user action to proceed.

Alternatives SHALL be bounded to catalog-approved assets/materials and canonical constraints.

### Truthfulness response policy

Assistant responses SHALL use explicit execution-state verbs:

- `clarified`: intent narrowed but not yet staged,
- `staged`: preview generated but not committed,
- `review_required`: waiting for approval,
- `applied`: command validated and committed,
- `rejected`: request not executed.

The assistant MUST NOT use language implying persistence or commit when state is only planned or previewed.

### Rejection behavior

For `reject_request`, response payload SHALL include:

- `reasonCode` (stable token),
- `reasonSummary` (plain language),
- `nextSafeAction` (if available),
- `outcomeState = rejected`.

Rejection reasons SHALL distinguish:

- unsupported capability,
- unresolved ambiguity,
- validation failure,
- policy guardrail failure.

### Response style and length

Default assistant responses SHOULD be concise and action-oriented. Verbosity MAY increase only when:

- the user asks for deeper explanation,
- rejection needs remediation detail,
- review includes multiple candidate plans.

### Auditability and provenance

Every resolver decision SHALL be recorded with:

- input utterance,
- resolved intent class,
- binding evidence used,
- ambiguity outcome,
- response state token,
- applied/rejected identifiers when applicable.

This record is consumed by provenance contracts defined in RFC 0008.

## Integration

- Builds on RFC 0002 planner/apply boundary.
- Consumes canonical identity guarantees from RFC 0001.
- Depends on structured planner payload and provenance schema from RFC 0008.
- Aligns with review/approval outcomes in RFC 0005 and persistence semantics in RFC 0006.
- Maps directly to OpenSpec `natural-language-edit-assistant` capability specs for intent resolution, ambiguity handling, and conversational response.

## Alternatives Considered

### Free-form conversational generation without explicit intent classes

Rejected. This weakens determinism and makes rejection behavior inconsistent.

### Always ask clarification for any ambiguity

Rejected. Some ambiguity is better handled by presenting bounded alternatives for faster user flow.

### Silent best-guess resolution for deictic references

Rejected. Violates trust and can mutate the wrong target.

### Treat response policy as UX copy guidance only

Rejected. Truthfulness is a system contract, not merely writing style.

## V1 Scope

In scope for v1:

- bounded intent classes,
- deictic precedence and ambiguity routing,
- truthful state-labeled responses,
- explicit rejection taxonomy for supported assistant surfaces.

Out of scope for v1:

- multilingual intent policy,
- personalized conversation style tuning,
- autonomous background retries without explicit user consent,
- open-ended generative design ideation detached from command plans.
