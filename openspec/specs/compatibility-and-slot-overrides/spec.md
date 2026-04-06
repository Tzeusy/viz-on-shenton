# Compatibility and Slot Overrides

## Purpose

Enforce a declared compatibility matrix between assets and materials, govern slot-level overrides on catalog-defined slots, and ensure override state is serializable and previewable.

## Requirements

### Requirement: Declared compatibility matrix

The system MUST validate proposed asset and material combinations against a declared compatibility matrix.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reject invalid pairing
- **WHEN** a planner proposes a material or asset combination that the catalog does not allow
- **THEN** the command is rejected before it can mutate the apartment document

### Requirement: Slot override contract

The system MUST support slot-level overrides only on catalog-defined slots.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Override a supported slot
- **WHEN** the user requests "make the sofa blue"
- **THEN** the system maps the request to a supported slot override and validates it against the material catalog

### Requirement: No implicit override creation

The system MUST NOT create ad hoc override slots at runtime.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Unknown slot name
- **WHEN** the planner or UI refers to a slot that is not declared on the asset
- **THEN** the system rejects the request with an explicit reason instead of inventing a new slot

### Requirement: Preview before apply for ambiguous combinations

The system MUST show a reviewable preview when a requested asset or material change could apply in more than one valid way.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Ambiguous finish request
- **WHEN** multiple catalog materials satisfy the user's requested style or color
- **THEN** the system presents a preview or review step before committing the choice

### Requirement: Serializable override state

The system MUST serialize slot overrides as part of the apartment document so previews and applied edits stay consistent across reloads.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reload a customized sofa
- **WHEN** a saved apartment document is reopened
- **THEN** the overridden slot values appear exactly as previously applied
