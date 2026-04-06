# Undo/Redo

## Purpose

Provide reversible command history so users can undo committed edits and redo them, with proper invalidation when the history branch diverges.

## Requirements

### Requirement: Reversible command history

The system MUST record committed edits as reversible commands in canonical history.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Undo the last accepted edit
- **WHEN** the user chooses undo after an accepted edit
- **THEN** the system restores the prior apartment document state and re-renders it deterministically

### Requirement: Redo restores reverted state

The system MUST allow a reverted command to be reapplied when the redo path is still valid.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Redo an undo
- **WHEN** the user redoes a recently undone change
- **THEN** the system reapplies the same command or equivalent reversible outcome to the current apartment document

### Requirement: History invalidation after divergence

The system MUST discard or invalidate redo entries when a new committed command diverges from the undone history branch.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Branch after undo
- **WHEN** the user undoes a change and then commits a different edit
- **THEN** the redo path for the original change is no longer offered
