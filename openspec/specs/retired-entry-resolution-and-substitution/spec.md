# Retired Entry Resolution and Substitution

## Purpose

Ensure retired catalog entries remain resolvable for historical snapshots, and that any substitution is explicit, policy-governed, review-gated, and provenance-recorded.

## Requirements

### Requirement: Retired entries remain replay-resolvable

Snapshots referencing retired catalog entries MUST remain reloadable without silent visual or semantic drift.

Source: RFC 0011, RFC 0006
Scope: v1-mandatory

#### Scenario: Reopen a design using retired sofa asset
- **WHEN** a snapshot references a retired `assetId`
- **THEN** runtime resolves that asset for faithful replay or returns an explicit unresolved-reference failure

### Requirement: Substitution is explicit and policy-governed

Catalog substitutions/remaps MUST be declared explicitly in versioned policy data; implicit fallback substitution is forbidden.

Source: RFC 0011, RFC 0007
Scope: v1-mandatory

#### Scenario: Load snapshot with unresolved retired entry and available remap
- **WHEN** an approved substitution policy exists
- **THEN** the system presents explicit substitution outcome semantics rather than silently replacing the entry

### Requirement: Substitution that changes visible design requires review

If a substitution materially changes user-visible design state, the system MUST route through review/approval before committing migrated state.

Source: RFC 0011, RFC 0005
Scope: v1-mandatory

#### Scenario: Retired finish remaps to different appearance class
- **WHEN** remap produces visible finish change
- **THEN** the change enters review with explicit reason and is not auto-committed

### Requirement: Substitution outcomes are provenance-recorded

Applied substitutions MUST emit durable provenance records including source entry, target entry, policy revision, and outcome state.

Source: RFC 0011, RFC 0008
Scope: v1-mandatory

#### Scenario: Audit remapped snapshot recovery
- **WHEN** an operator inspects a recovered snapshot path
- **THEN** the provenance record includes substitution rule identity and resulting state transition
