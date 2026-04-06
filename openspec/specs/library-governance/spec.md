# Library Governance

## Purpose

Ensure library contents are treated as curated product data with provenance tracking, approval gating, and rejection of changes that would introduce invalid or uncatalogued entries.

## Requirements

### Requirement: Curated release boundary

The system MUST treat library contents as curated product data rather than user-generated content.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Hide unapproved entries
- **WHEN** the library is loaded in v1
- **THEN** only approved asset and material entries appear in normal selection flows

### Requirement: Provenance for catalog entries

Each catalog entry MUST carry provenance sufficient to identify its source, approval state, and revision history.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Review a catalog item
- **WHEN** a maintainer inspects a catalog entry
- **THEN** the system can show where it came from and whether it is approved for v1 use

### Requirement: Unsupported library changes

The system MUST reject catalog changes that would introduce uncatalogued materials, unsupported assets, or broken compatibility data into the v1 surface.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reject broken library data
- **WHEN** a proposed library update removes required metadata or creates an invalid compatibility reference
- **THEN** the update is rejected before it reaches the viewer or planner
