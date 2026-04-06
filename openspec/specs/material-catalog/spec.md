# Material Catalog

## Purpose

Maintain a curated, finite catalog of materials (finishes, fabrics, woods, paints, textures) with stable identifiers, discovery metadata, and application constraints for validated use across the editor and planner.

## Requirements

### Requirement: Curated material entries

The system MUST represent each finish, fabric, wood, paint, or texture option as a curated catalog entry with a stable ID, display name, material family, and provenance metadata.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Load curated finish
- **WHEN** the viewer or planner needs to present a material option
- **THEN** it resolves that option from the curated material catalog rather than inventing a finish at runtime

### Requirement: Material discovery metadata

Each material catalog entry MUST include discovery metadata sufficient for search, filtering, and ranking in the v1 library UI.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Filter by finish family
- **WHEN** the user searches for a blue upholstery finish or a warm wood tone
- **THEN** the system can filter and rank materials by family, color, texture, style, and alias metadata

### Requirement: Material application constraints

Each material catalog entry MUST declare the slots and asset kinds it can validly apply to.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reject unsupported finish
- **WHEN** a proposed finish targets a slot or asset kind that is not declared compatible
- **THEN** the system rejects the proposal with an explicit validation reason

### Requirement: Finite v1 material assortment

The system MUST keep the v1 material catalog finite and curated, and MUST NOT surface uncatalogued materials as normal options.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Avoid arbitrary texture generation
- **WHEN** the planner or UI prepares an edit list
- **THEN** only approved material IDs from the curated catalog can appear as selectable options
