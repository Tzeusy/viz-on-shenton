# Structured Command Plans

## Purpose

Express all assistant output as structured, validated command plans over the apartment document, preserving ordering, enabling human review, and preventing raw or unvalidated mutations.

## Requirements

### Requirement: Emit structured plans only

The system MUST express assistant output as structured command plans over the apartment document, not as raw code, raw mesh instructions, or free-form prose-only suggestions.

#### Scenario: Planner output
- **WHEN** the planner responds to an edit request
- **THEN** it returns a structured plan containing one or more apartment commands, rationale, and a risk classification

### Requirement: Preserve command ordering

The system MUST preserve command ordering when multiple commands are needed for one request.

#### Scenario: Add then tune
- **WHEN** a request requires an entity to be added and then recolored or repositioned
- **THEN** the plan orders the commands so downstream commands reference the post-add state

### Requirement: Validate before apply

The system MUST send every proposed command through deterministic validation before application.

#### Scenario: Invalid placement plan
- **WHEN** a proposed placement fails a shell, clearance, or collision rule
- **THEN** the plan is rejected or revised before any document mutation occurs

### Requirement: Keep plans human-reviewable

The system MUST include enough rationale in the plan for a user to understand what will change and why.

#### Scenario: Review a furniture move
- **WHEN** the system proposes moving a sofa
- **THEN** the plan explains the intended target, the resulting placement, and any tradeoff or constraint that influenced the choice
