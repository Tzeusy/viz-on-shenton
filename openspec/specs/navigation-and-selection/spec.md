# Navigation and Selection

## Purpose

Provide 3D apartment navigation and selection grounding so users can inspect, select, and issue follow-up edits against spatially coherent targets.

## Requirements

### Requirement: Apartment navigation

The application MUST let the user navigate the apartment in 3D with desktop-class controls suitable for inspection and authoring.

Source: `about/heart-and-soul/v1.md`
Scope: v1-mandatory

#### Scenario: Inspect a room before editing
- **WHEN** the user wants to inspect a room before approving a change
- **THEN** the runtime supports moving the camera through the apartment and recentering on the relevant area

### Requirement: Selection grounding for follow-up edits

The application MUST preserve current selection context so follow-up requests like "make that sofa blue" can be grounded deterministically.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Issue a deictic follow-up request
- **WHEN** a user selects a sofa and then says "make that sofa blue"
- **THEN** the runtime and assistant share the selected entity identity and relevant local context

### Requirement: Selection reset and recovery

The application MUST allow the user to clear selection and recover from stale or invalid targets gracefully.

Source: `about/heart-and-soul/vision.md`
Scope: v1-mandatory

#### Scenario: Remove a selected entity
- **WHEN** the currently selected entity is deleted or replaced
- **THEN** the runtime clears or remaps selection explicitly instead of leaving the editor in an invalid target state

### Requirement: Spatially credible inspection

The runtime MUST keep camera motion, collision handling, and target framing spatially coherent enough for a user to judge whether an edit feels plausible in the real apartment.

Source: `about/heart-and-soul/vision.md`
Scope: v1-mandatory

#### Scenario: Recenter on a selected object
- **WHEN** the user recenters the camera on a selected furniture item
- **THEN** the camera target and framing move to that object's location without losing the user's ability to continue editing
