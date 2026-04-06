# Runtime Selection and Preview

## Purpose

Define stable runtime identity for selectable objects, enforce committed/preview state separation, guarantee preview/apply equivalence, and provide explicit editor-state feedback.

## Requirements

### Requirement: Stable runtime identity bridge

Selectable runtime objects MUST expose stable identity metadata sufficient to resolve canonical entity context for planning and follow-up edits.

Source: RFC 0004, RFC 0008
Scope: v1-mandatory

#### Scenario: Resolve clicked target to canonical entity
- **WHEN** a user clicks a selectable furniture proxy
- **THEN** the runtime resolves stable canonical IDs for entity and related context without relying on renderer-only names

### Requirement: Committed and preview state stay distinct

The runtime MUST render committed state and pending preview state as distinct, non-authoritative layers.

Source: RFC 0004, RFC 0005
Scope: v1-mandatory

#### Scenario: Stage risky edit preview
- **WHEN** a non-trivial edit enters review
- **THEN** preview objects are visible without mutating committed runtime objects or canonical committed state

### Requirement: Preview/apply equivalence contract

The preview pathway MUST be derived from the same command semantics used for apply, so approval commits exactly what was previewed unless staleness invalidates the artifact.

Source: RFC 0004, RFC 0005, RFC 0003
Scope: v1-mandatory

#### Scenario: Approve unchanged preview
- **WHEN** a previewed command set is approved without state drift
- **THEN** applied committed state matches previewed intent and affected-target set

### Requirement: Selection invalidation and recovery behavior

Selection state MUST be cleared or remapped when the selected target is deleted, replaced, or otherwise invalidated by committed changes.

Source: RFC 0004, RFC 0005
Scope: v1-mandatory

#### Scenario: Selected entity removed by committed edit
- **WHEN** the selected entity no longer exists after an apply or undo operation
- **THEN** runtime selection is explicitly cleared and follow-up deictic targeting is blocked until a new valid target exists

### Requirement: Editor-state feedback is explicit

Runtime feedback MUST make current selection, preview status, and commit status visibly distinguishable before user approval decisions.

Source: RFC 0004, RFC 0009
Scope: v1-mandatory

#### Scenario: Inspect selected item with active preview
- **WHEN** a selected entity has an active pending preview
- **THEN** the interface clearly distinguishes selected target state from pending preview state and committed state
