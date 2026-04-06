# Assistant State Vocabulary and Truthfulness Spec

### Requirement: Outcome-state vocabulary is canonical

Assistant responses MUST use a canonical outcome-state vocabulary: `clarified`, `staged`, `awaiting_approval`, `applied`, `rejected`, `failed`.

Source: RFC 0009, RFC 0008
Scope: v1-mandatory

#### Scenario: Preview ready after ambiguity resolution
- **WHEN** a plan is generated and staged for review
- **THEN** the assistant marks the result as `staged` or `awaiting_approval`, never `applied`

### Requirement: Assistant claims must match actual workflow state

The assistant MUST NOT claim `applied` unless deterministic validation passed and committed-state mutation completed.

Source: RFC 0009, RFC 0005
Scope: v1-mandatory

#### Scenario: Validation fails during apply
- **WHEN** a user approves a staged edit but validation fails
- **THEN** the assistant reports `failed` with reason, and does not claim the change was saved

### Requirement: Rejection responses include explicit reason and next step

Rejected responses MUST include a machine-readable reason category and a concrete next-step suggestion where one is safe.

Source: RFC 0009, RFC 0003
Scope: v1-mandatory

#### Scenario: Unsupported structural request
- **WHEN** a user asks for a structural wall move
- **THEN** the assistant reports `rejected`, includes unsupported-capability reason, and suggests supported alternatives

### Requirement: Clarification prompts are scoped and bounded

Clarification prompts MUST ask only for missing disambiguation signals needed to map to bounded v1 intents.

Source: RFC 0009, RFC 0008
Scope: v1-mandatory

#### Scenario: Multiple valid targets
- **WHEN** two entities match “that sofa” equally
- **THEN** the assistant asks a focused disambiguation question rather than broad open-ended follow-up

### Requirement: Response verbosity and latency preserve edit flow

Assistant response templates MUST remain concise and action-oriented so they do not materially degrade interactive editing flow.

Source: RFC 0009, RFC 0010
Scope: v1-mandatory

#### Scenario: Fast deterministic recolor
- **WHEN** a low-risk deterministic recolor request is processed
- **THEN** the assistant responds with brief state-aligned confirmation and next action without unnecessary narrative

### Requirement: State vocabulary changes require governed rollout

Any change to canonical outcome-state labels or semantics MUST be versioned and rolled out with compatibility guidance for UI/runtime consumers.

Source: RFC 0009, RFC 0008
Scope: v1-mandatory

#### Scenario: Add a new response state
- **WHEN** maintainers propose an additional assistant outcome state
- **THEN** they publish a governed change defining semantics, transitions, and consumer compatibility

#### Governance contract for versioned rollout
- The canonical contract MUST publish an explicit `version` (semantic version string) and deterministic state fingerprint tied to labels, semantics, and transition rules.
- Every release entry MUST include compatibility guidance for:
  - UI consumers (unknown-state rendering, success-state gating, and fallback behavior)
  - Runtime consumers (state handling in automation gates, telemetry, and replay metadata)
- Outcome payloads SHOULD carry `version` alongside `state` so mixed-version consumers can apply deterministic fallback policy.

#### Rollout expectations for future expansions
- A label or semantics change without a version bump MUST fail governance checks/tests.
- A new version MUST include:
  - previous-version anchor
  - change summary
  - UI/runtime compatibility instructions for transition period behavior
- Consumers MUST treat unknown states as non-applied/non-success until upgraded.
