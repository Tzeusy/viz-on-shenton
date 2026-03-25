# Validation Error Taxonomy Spec

### Requirement: Stable error-code namespace

Validation failures MUST emit stable, namespaced error codes so planner/runtime integrations can branch behavior without string parsing.

Source: RFC 0003, RFC 0002
Scope: v1-mandatory

#### Scenario: Unsupported command family
- **WHEN** validation receives a command family outside the supported v1 contract
- **THEN** it returns a stable code in the unsupported-command namespace

### Requirement: Structured error payload schema

Each validation failure MUST include a structured payload with at least `code`, `stage`, `summary`, and optional target identifiers (`entityId`, `spaceId`, `assetId`, `surfaceId`) when applicable.

Source: RFC 0003
Scope: v1-mandatory

#### Scenario: Space containment failure
- **WHEN** a transform command places an entity outside anchor space bounds
- **THEN** the error payload includes the containment code, validation stage, and affected entity/space IDs

### Requirement: Validation stage attribution

Validation errors MUST attribute the pipeline stage where failure occurred (schema, existence, constraint, policy, commit-eligibility).

Source: RFC 0003
Scope: v1-mandatory

#### Scenario: Schema shape rejection
- **WHEN** required command payload fields are missing
- **THEN** the error marks the failure stage as schema validation

### Requirement: Deterministic multi-error ordering

When multiple validation errors are returned for one request, the error list MUST be deterministically ordered by pipeline stage and stable target ordering.

Source: RFC 0003, RFC 0006
Scope: v1-mandatory

#### Scenario: Batch with multiple invalid targets
- **WHEN** two commands in a batch fail at different validation stages
- **THEN** the reported errors are returned in deterministic order for reproducible review and testing

### Requirement: Human-displayable summary contract

Validation errors MUST provide concise human-displayable summaries that are consistent with machine codes and safe for direct UI/assistant presentation.

Source: RFC 0003, RFC 0009
Scope: v1-mandatory

#### Scenario: Surface planner rejection to user
- **WHEN** a planner proposal is rejected by deterministic validation
- **THEN** the system can render a user-facing explanation without reinterpreting raw exception text

### Requirement: Error taxonomy evolution policy

New validation error codes MAY be added, but existing codes used by accepted integrations MUST remain stable or be explicitly versioned with migration notes.

Source: RFC 0003, RFC 0006
Scope: v1-mandatory

#### Scenario: Introduce new constraint check
- **WHEN** a new constraint class adds a new validator rejection path
- **THEN** it introduces a new code without silently changing semantics of previously published codes
