# Edit Assistant

## Purpose

Translate natural-language user requests into structured, validated command plans over the apartment document, with risk-based review and explainable rejections.

## Requirements

### Requirement: Structured command planning

The system MUST translate natural-language requests into structured command plans over the apartment document.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Place furniture from text
- **WHEN** the user says "put a sofa here" with a selected location or viewport context
- **THEN** the planner returns one or more candidate `add_entity` commands with referenced assets and placement rationale

### Requirement: No direct model mutation by the LLM

The planner MUST NOT apply changes directly to runtime meshes or source code.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Planner output
- **WHEN** the planner responds to a user request
- **THEN** its output is a structured plan subject to validation and execution, not imperative runtime mutation

### Requirement: Risk-based review

The system MUST require review for ambiguous or high-impact edit plans.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Ambiguous request
- **WHEN** the user request is under-specified or maps to multiple plausible assets or placements
- **THEN** the system shows a reviewable plan before apply

### Requirement: Explainable rejection

The system MUST explain why unsupported or invalid requests were not applied.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Unsupported request
- **WHEN** the user asks for a structural wall move in v1
- **THEN** the system rejects the request and explains that structural edits are out of scope
