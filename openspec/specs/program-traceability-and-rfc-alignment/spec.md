# Program Traceability and RFC Alignment

## Purpose

Ensure explicit RFC-linked traceability for all v1 capability specs, prohibit hidden product surfaces, enforce cross-change consistency, require traceability proof for acceptance, and make performance policy cross-cutting.

## Requirements

### Requirement: RFC-linked capability coverage map

The program MUST maintain explicit traceability from v1 capability specs to law-and-lore RFC contracts covering RFC 0003 through RFC 0010.

Source: `openspec/changes/v1-apartment-authoring-program/specs/program-direction/spec.md`, RFC 0003, RFC 0004, RFC 0005, RFC 0006, RFC 0007, RFC 0008, RFC 0009, RFC 0010
Scope: v1-mandatory

#### Scenario: Review a capability contract source
- **WHEN** a maintainer inspects any v1 capability requirement
- **THEN** the requirement has an explicit RFC source mapping and does not rely on implicit or undocumented behavior

### Requirement: No hidden product surfaces

User-visible behavior MUST NOT ship without spec and RFC coverage; undocumented runtime/planner/persistence behavior is prohibited as a substitute for explicit contract text.

Source: RFC 0009, `about/heart-and-soul/vision.md` rule 5
Scope: v1-mandatory

#### Scenario: Detect undocumented runtime behavior
- **WHEN** a user-visible behavior exists in runtime or assistant code but has no spec/RFC mapping
- **THEN** the behavior is treated as non-compliant until covered by explicit spec and RFC references

### Requirement: Cross-change consistency gates

Spec updates across command/runtime/library/review/assistant/performance changes MUST preserve contract consistency and SHALL flag conflicting requirement semantics before acceptance.

Source: RFC 0003, RFC 0004, RFC 0005, RFC 0006, RFC 0007, RFC 0008, RFC 0010
Scope: v1-mandatory

#### Scenario: Conflicting apply semantics across changes
- **WHEN** one spec proposes auto-apply semantics that conflict with review-state machine guards
- **THEN** consistency checks fail until requirements are reconciled and traceability links are updated

### Requirement: Capability change acceptance requires traceability proof

A capability change SHALL NOT be marked accepted unless it demonstrates traceability to doctrine principles, RFC authority, and executable requirement scenarios.

Source: RFC 0008, RFC 0009, `about/heart-and-soul/v1.md`
Scope: v1-mandatory

#### Scenario: Attempt to accept under-specified change
- **WHEN** a change lacks doctrine or RFC linkage for a user-facing requirement
- **THEN** acceptance is blocked pending completion of traceability references and scenarios

### Requirement: Performance policy is cross-cutting

Assistant and runtime capability specs MUST honor runtime performance/fidelity budgets when defining user-facing behavior and fallback paths.

Source: RFC 0010, RFC 0009, RFC 0004
Scope: v1-mandatory

#### Scenario: Add a new assistant suggestion mode
- **WHEN** a new assistant flow proposes rich preview behavior
- **THEN** the flow declares how it stays within runtime budget contracts or defines explicit fallback behavior
