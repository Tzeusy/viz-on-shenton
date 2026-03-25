# Apartment Document Spec

### Requirement: Canonical apartment document authority

The system MUST store the shell, spaces, surfaces, entities, constraints, catalogs, history, and project metadata in one canonical apartment document format.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Load project state
- **WHEN** the apartment project is opened
- **THEN** the runtime and assistant load canonical apartment state from the apartment document rather than from hardcoded render constants

### Requirement: Stable identity across reloads

Every editable apartment object and every catalog item referenced by an edit MUST have a stable identifier that survives serialization and reload.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Refer back to an existing sofa
- **WHEN** a user reopens a saved project and refers to a previously placed sofa
- **THEN** the system can resolve the same entity identity and associated metadata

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

### Requirement: Constraint declarations live in state

Room boundaries, opening clearances, placement restrictions, and other v1 spatial constraints MUST be declared in the apartment document or referenced catalogs rather than hidden in renderer-only logic.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Explain a rejected placement
- **WHEN** a proposed edit is rejected because it blocks circulation or violates room placement rules
- **THEN** the system can point to a declared constraint instead of an opaque renderer-side failure
