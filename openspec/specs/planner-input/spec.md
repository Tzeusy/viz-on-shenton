# Planner Input

## Purpose

Assemble a bounded, stable planning context from the apartment document and surrounding state so the assistant can resolve edit requests without unbounded transcript dumps.

## Requirements

### Requirement: Bounded planning context

The system MUST assemble a bounded planner input from the canonical apartment document, current selection, viewport context, allowed assets, allowed materials, active constraints, and recent command history.

#### Scenario: Build context for a furniture request
- **WHEN** the user asks "put a sofa here" with a visible selection or viewport focus
- **THEN** the planner input includes the apartment snapshot, the selected target context, relevant room metadata, and the allowed sofa assets

### Requirement: No unbounded transcript dump

The system MUST NOT pass the full conversation history or unrelated scene internals into planner input when a smaller context envelope is sufficient.

#### Scenario: Keep the prompt focused
- **WHEN** the user requests a small edit
- **THEN** the planner input includes only the context needed to resolve that request and its nearby constraints

### Requirement: Stable context references

The system MUST use stable entity IDs, space IDs, and asset IDs in planner input so the assistant can refer back to the same apartment state across turns.

#### Scenario: Follow-up reference
- **WHEN** the user says "make that sofa blue" after selecting a sofa
- **THEN** the planner input identifies the selected entity by stable ID and includes the sofa's editable material slots
