# Apartment Document

## Purpose

Define the canonical apartment document format that serves as the single source of truth for all apartment state — geometry, entities, constraints, catalogs, and history.

## Requirements

### Requirement: Canonical apartment document authority

The system MUST store the shell, spaces, surfaces, entities, constraints, catalogs, history, and project metadata in one canonical apartment document format.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Load project state
- **WHEN** the apartment project is opened
- **THEN** the runtime and assistant load canonical apartment state from the apartment document rather than from hardcoded render constants

#### Scenario: Persist apartment state
- **WHEN** the user applies an edit
- **THEN** the updated apartment document can be serialized and reloaded without losing entity identity or visible state

### Requirement: Stable identity across reloads

Every editable apartment object and every catalog item referenced by an edit MUST have a stable identifier that survives serialization and reload.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Refer back to an existing sofa
- **WHEN** a user reopens a saved project and refers to a previously placed sofa
- **THEN** the system can resolve the same entity identity and associated metadata

#### Scenario: Re-identify an edited entity
- **WHEN** a user selects an item and later refers to it as "that sofa"
- **THEN** the system can resolve the target via stable identity and current context

### Requirement: Explicit schema versioning

The apartment document MUST carry an explicit schema version and support deterministic upgrade handling for older saved states.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Open an older saved project
- **WHEN** the runtime loads a snapshot written by an older compatible schema version
- **THEN** the system upgrades or rejects it with an explicit compatibility reason instead of silently misreading state

### Requirement: Serialization-safe persistence

The apartment document MUST round-trip through JSON serialization without losing visible scene state, entity identity, or command history integrity.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Save and restore apartment state
- **WHEN** a user saves and later reloads the apartment project
- **THEN** the visible scene, selected assets, material overrides, and reversible history are reproduced deterministically

### Requirement: Reversible command history

The system MUST represent edits as reversible commands over the apartment document.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Undo applied edit
- **WHEN** the user undoes the last accepted edit
- **THEN** the apartment document returns to the prior state and the viewer reflects that state deterministically

### Requirement: Constraint-aware validation

The system MUST reject document mutations that violate declared room, clearance, or asset constraints. Room boundaries, opening clearances, placement restrictions, and other v1 spatial constraints MUST be declared in the apartment document or referenced catalogs rather than hidden in renderer-only logic.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reject invalid placement
- **WHEN** a proposed furniture placement overlaps a blocked region or opening
- **THEN** the command is rejected with an explicit validation reason

#### Scenario: Explain a rejected placement
- **WHEN** a proposed edit is rejected because it blocks circulation or violates room placement rules
- **THEN** the system can point to a declared constraint instead of an opaque renderer-side failure
