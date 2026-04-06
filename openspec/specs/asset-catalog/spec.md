# Asset Catalog

## Purpose

Maintain a curated, finite catalog of furniture and decor assets with stable identifiers, discovery metadata, and placement constraints for validated use across the editor and planner.

## Requirements

### Requirement: Curated asset entries

The system MUST represent each furniture or decor option as a curated catalog entry with a stable ID, human-readable name, asset kind, dimensions, and provenance metadata.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Load curated asset entry
- **WHEN** the viewer or planner needs to present a placeable furniture option
- **THEN** it resolves that option from the curated asset catalog rather than inventing a new asset at runtime

### Requirement: Asset discovery metadata

Each asset catalog entry MUST include discovery metadata sufficient for search, filtering, and ranking in the v1 library UI.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Filter by room fit
- **WHEN** the user searches for a sofa suitable for the living room
- **THEN** the system can filter and rank assets using declared room fit, size, style, and alias metadata

### Requirement: Asset placement constraints

Each asset catalog entry MUST declare the constraints needed to validate placement against apartment space, clearance, and anchor rules.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reject unsupported placement
- **WHEN** a proposed placement cannot satisfy the asset's declared size or anchor constraints
- **THEN** the system rejects the proposal with a validation reason

### Requirement: Finite v1 assortment

The system MUST keep the v1 asset catalog finite and curated, and MUST NOT surface uncatalogued assets as normal options.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Avoid uncatalogued furniture
- **WHEN** the planner or UI prepares an edit list
- **THEN** only approved asset IDs from the curated catalog can appear as selectable options
