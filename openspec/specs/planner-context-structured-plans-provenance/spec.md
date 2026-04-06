# Planner Context, Structured Plans, and Provenance

## Purpose

Define bounded planner input assembly, stable ID-only command references, ordered structured plan payloads, deterministic validation handoff, and durable provenance records for planner outcomes.

## Requirements

### Requirement: Bounded planner input envelope

The system MUST assemble planner input from a bounded envelope containing only request-local context: canonical snapshot reference, selection context, viewport context summary, active constraints, catalog scope, and relevant recent history.

Source: RFC 0008, `about/heart-and-soul/vision.md` rule 2
Scope: v1-mandatory

#### Scenario: Build planner input for a local furniture edit
- **WHEN** the user asks "move that sofa slightly left" with an active selection
- **THEN** planner input includes selected entity ID, compatible move constraints, and local room context without dumping unrelated transcript or renderer internals

### Requirement: Stable ID-only command references

Structured plans MUST reference entities, spaces, assets, materials, and surfaces by canonical stable IDs only.

Source: RFC 0008, RFC 0003, RFC 0001
Scope: v1-mandatory

#### Scenario: Resolve a follow-up deictic request
- **WHEN** the planner emits a transform plan for an already selected entity
- **THEN** all command targets reference canonical IDs and no renderer object handles appear in plan payloads

### Requirement: Ordered structured plan payloads

Planner output MUST be structured and ordered, including `plan_id`, `intent_class`, `risk_tier`, ordered command list, rationale, assumptions, and review requirement metadata.

Source: RFC 0008
Scope: v1-mandatory

#### Scenario: Multi-step add-and-adjust plan
- **WHEN** a user request requires adding an entity and then applying a material override
- **THEN** the planner returns an ordered command sequence with rationale and explicit review requirement state

### Requirement: Deterministic validation handoff

Every structured plan MUST be validated by the deterministic command/validation layer before any apply path can mutate committed state.

Source: RFC 0008, RFC 0003, `about/heart-and-soul/vision.md` rule 5
Scope: v1-mandatory

#### Scenario: Reject invalid planned placement
- **WHEN** a planner proposes a placement that violates opening clearance or overlap constraints
- **THEN** validation rejects the plan before mutation and returns structured failure details for review/messaging

### Requirement: Durable provenance records

The system MUST record provenance for planner outcomes including request, envelope snapshot reference, resolved intent, emitted plan, validation result, and terminal outcome (`previewed`, `approved`, `applied`, `rejected`, or `clarified`).

Source: RFC 0008, RFC 0005, RFC 0006
Scope: v1-mandatory

#### Scenario: Audit a prior assistant-led edit
- **WHEN** a user reopens a saved apartment and inspects a past change
- **THEN** the system can show what was asked, what was planned, how validation evaluated it, and whether it was ultimately applied or rejected
