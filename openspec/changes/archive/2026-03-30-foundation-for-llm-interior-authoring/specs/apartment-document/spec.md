# Apartment Document Spec

### Requirement: Canonical apartment document

The system MUST store the apartment shell, spaces, surfaces, editable entities, constraints, assets, and history in one canonical document format.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Load apartment fixture
- **WHEN** the viewer starts for the apartment project
- **THEN** it loads a canonical apartment document instead of relying on hardcoded scene constants as the source of truth

#### Scenario: Persist apartment state
- **WHEN** the user applies an edit
- **THEN** the updated apartment document can be serialized and reloaded without losing entity identity or visible state

### Requirement: Stable entity identity

Every editable entity MUST have a stable ID, a typed schema, and provenance metadata.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Re-identify an edited entity
- **WHEN** a user selects an item and later refers to it as “that sofa”
- **THEN** the system can resolve the target via stable identity and current context

### Requirement: Reversible command history

The system MUST represent edits as reversible commands over the apartment document.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Undo applied edit
- **WHEN** the user undoes the last accepted edit
- **THEN** the apartment document returns to the prior state and the viewer reflects that state deterministically

### Requirement: Constraint-aware validation

The system MUST reject document mutations that violate declared room, clearance, or asset constraints.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reject invalid placement
- **WHEN** a proposed furniture placement overlaps a blocked region or opening
- **THEN** the command is rejected with an explicit validation reason
