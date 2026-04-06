# Preview Flow

## Purpose

Manage pending edit previews as a separate layer from committed apartment state, allowing users to stage, inspect, and cancel changes before they are applied.

## Requirements

### Requirement: Separate preview state

The system MUST keep pending edit previews separate from committed apartment state.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Stage a sofa placement
- **WHEN** the user stages a `put a sofa here` style edit
- **THEN** the system renders a preview state without mutating the canonical apartment document

### Requirement: Preview metadata

The system MUST label previewed changes with the command type, affected entity targets, and review reason when applicable.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Inspect a pending edit
- **WHEN** a preview is visible
- **THEN** the viewer can show what will change and why the preview exists

### Requirement: Preview cancellation

The system MUST allow a pending preview to be cleared without changing committed state.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Cancel a pending edit
- **WHEN** the user clears or replaces a preview
- **THEN** the committed apartment state remains unchanged and the preview disappears
