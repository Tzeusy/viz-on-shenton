# Snapshot Persistence

## Purpose

Persist the canonical apartment document along with its reversible history, preserving entity identity and validating snapshot integrity on load.

## Requirements

### Requirement: Persist apartment snapshots

The system MUST persist the canonical apartment document together with its reversible history.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Save current design state
- **WHEN** the user saves the apartment
- **THEN** the system writes a snapshot that can recreate the same visible state and command history

### Requirement: Preserve stable identity across reload

The system MUST preserve stable entity identity and selection-relevant metadata across snapshot save and load.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reopen a saved apartment
- **WHEN** a saved snapshot is reopened
- **THEN** entities keep their stable IDs and the viewer can resolve prior selections and references

### Requirement: Snapshot validity

The system MUST reject or quarantine snapshots that fail schema validation.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Load a corrupt snapshot
- **WHEN** the user opens a malformed or incompatible snapshot
- **THEN** the system refuses to treat it as authoritative apartment state
