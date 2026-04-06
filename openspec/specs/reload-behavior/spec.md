# Reload Behavior

## Purpose

Ensure deterministic restoration of apartment state from snapshots, with graceful fallback to the last known good state on failure and proper clearing of transient review state.

## Requirements

### Requirement: Deterministic reload

The system MUST reproduce the same visible and interactive apartment state after reload from a valid snapshot.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reload after a commit
- **WHEN** the editor reloads a saved apartment snapshot
- **THEN** the viewer restores the same committed entities, selection context, and preview-free state

### Requirement: Recover last good state

The system MUST preserve the last known good apartment state if reload or restore fails.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Reload fails mid-stream
- **WHEN** a snapshot cannot be restored completely
- **THEN** the system keeps the prior valid state available instead of replacing it with partial data

### Requirement: Reload clears transient review state

The system MUST not restore transient preview or approval UI state as committed scene state.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Open a saved file with no pending review
- **WHEN** the user reloads after a preview session
- **THEN** transient preview state is cleared unless it was explicitly persisted as part of the snapshot contract
