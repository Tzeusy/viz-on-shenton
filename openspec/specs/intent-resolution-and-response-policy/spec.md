# Intent Resolution and Response Policy

## Purpose

Define bounded intent class resolution, deterministic deictic resolution, explicit ambiguity routing, truthful conversational state reporting, and action-oriented rejection messaging for the assistant.

## Requirements

### Requirement: Bounded intent class resolution

The assistant MUST resolve every request into a bounded intent class (`supported_deterministic_edit`, `supported_ambiguous_edit`, `supported_but_unsafe_without_review`, `unsupported_v1_request`, `invalid_request_shape`) before planning.

Source: RFC 0009, RFC 0002
Scope: v1-mandatory

#### Scenario: Classify an unsupported remodel request
- **WHEN** the user asks to move a structural wall
- **THEN** the resolver classifies it as `unsupported_v1_request` and does not produce a mutation plan

### Requirement: Deterministic deictic resolution policy

Deictic references (for example, "that sofa" or "here") MUST resolve via explicit precedence: active selection context, then bounded viewport context, then clarification.

Source: RFC 0009, RFC 0008
Scope: v1-mandatory

#### Scenario: Deictic reference without active selection
- **WHEN** the user says "make that table darker" and no uniquely resolvable target exists
- **THEN** the assistant requests clarification instead of guessing a target

### Requirement: Explicit ambiguity routing

Ambiguous but potentially valid requests MUST route to one of: clarification, alternative candidate plans, or review-required flow, rather than direct apply.

Source: RFC 0009, RFC 0005, `about/heart-and-soul/vision.md` rule 5
Scope: v1-mandatory

#### Scenario: Multiple plausible placement targets
- **WHEN** the request can map to more than one valid placement outcome
- **THEN** the assistant presents alternatives or asks a clarifying question before apply

### Requirement: Truthful conversational state reporting

Assistant responses MUST truthfully describe workflow state and MUST NOT claim a change is committed unless apply has succeeded on canonical state.

Source: RFC 0009, RFC 0008, `about/heart-and-soul/vision.md` rule 5
Scope: v1-mandatory

#### Scenario: Preview-only outcome
- **WHEN** an edit has been staged for review but not approved
- **THEN** the assistant states that the change is previewed/pending and not yet applied

### Requirement: Action-oriented rejection messaging

Rejected requests MUST include concise, actionable reasons tied to constraints, scope boundaries, or validation outcomes, and SHOULD include a supported next step when available.

Source: RFC 0009, RFC 0003, RFC 0010
Scope: v1-mandatory

#### Scenario: Performance-constrained request path
- **WHEN** a request implies unsupported high-cost rendering behavior outside v1 fidelity budget
- **THEN** the assistant rejects with a scope/performance reason and suggests a supported alternative edit path
