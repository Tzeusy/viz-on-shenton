# Discovery and Filtering

## Purpose

Provide faceted search, metadata-backed ranking, and stable suggestion labels over the curated asset and material catalogs, with discovery context visible to both the UI and the planner.

## Requirements

### Requirement: Faceted library search

The system MUST support faceted search and filtering over the curated asset and material catalogs.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Search by intent
- **WHEN** the user asks for "a compact sofa for the living room"
- **THEN** the library can filter candidates by room fit, size envelope, category, and style metadata

### Requirement: Metadata-backed ranking

The system MUST rank candidate assets and materials using catalog metadata rather than free-form generation.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Rank plausible choices
- **WHEN** multiple catalog entries satisfy the same request
- **THEN** the system orders them by declared metadata such as room fit, style tag, dimensions, and recency of prior use

### Requirement: Stable suggestion labels

The system MUST present search results with stable labels and summary metadata suitable for review and later selection.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Re-open a prior suggestion
- **WHEN** a user returns to a previously shown suggestion
- **THEN** the system can show the same catalog item with the same stable identifier and display metadata

### Requirement: Planner-visible discovery context

The system MUST make discovery metadata available to the planner so natural-language requests can be grounded against the same library that the UI exposes.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Ground a deictic request
- **WHEN** the user says "make that sofa blue"
- **THEN** the planner can inspect the selected entity and the available blue finishes from the curated catalog
