# Library Governance and Compatibility

## Purpose

Establish curated catalog authority boundaries, declared compatibility matrix validation, slot override discipline, governance metadata lifecycle, and retired entry resolvability for historical snapshots.

## Requirements

### Requirement: Curated catalog authority boundary

The system MUST treat asset and material catalogs as curated product data; planner/runtime flows MUST only use catalog-approved entries for normal v1 edits.

Source: RFC 0007, RFC 0001
Scope: v1-mandatory

#### Scenario: Build candidate options for placement
- **WHEN** a user requests a new furniture placement
- **THEN** candidates are sourced only from approved catalog entries, not uncatalogued runtime inventions

### Requirement: Declared compatibility matrix validation

Asset/material combinations MUST be validated against declared compatibility rules before apply.

Source: RFC 0007, RFC 0003
Scope: v1-mandatory

#### Scenario: Reject incompatible finish pairing
- **WHEN** a plan proposes a material not allowed for an asset slot/family
- **THEN** validation rejects the plan with a machine-readable compatibility reason

### Requirement: Slot overrides require declared slots

Slot-level overrides MUST apply only to declared slots on the target asset/surface and MUST fail for unknown or implicit slot names.

Source: RFC 0007, RFC 0003
Scope: v1-mandatory

#### Scenario: Unknown slot override request
- **WHEN** a plan references a slot not declared by target metadata
- **THEN** the command is rejected before committed mutation

### Requirement: Catalog governance metadata and lifecycle

Each catalog entry MUST include stable identity, provenance, lifecycle status (`draft`, `approved`, `retired`), and revision metadata sufficient for governance audits.

Source: RFC 0007, RFC 0001
Scope: v1-mandatory

#### Scenario: Inspect catalog entry audit details
- **WHEN** maintainers review a catalog entry
- **THEN** they can see source, approval status, and revision lineage

### Requirement: Retired entries remain resolvable for historical snapshots

Retired assets/materials MUST remain resolvable for prior saved snapshots while being excluded from new default suggestions.

Source: RFC 0007, RFC 0006
Scope: v1-mandatory

#### Scenario: Reopen older design using retired material
- **WHEN** a snapshot references a retired material ID
- **THEN** the material resolves for faithful reload but is not offered in new suggestion flows
