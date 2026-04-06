# Viewer Runtime

## Purpose

Define the viewer runtime's responsibilities for document-driven rendering, selection context, preview display, and editor-state feedback.

## Requirements

### Requirement: Document-driven rendering

The viewer MUST derive shell geometry, surfaces, entities, and material presentation from canonical apartment state.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Open a saved apartment design
- **WHEN** a saved apartment document is opened
- **THEN** the runtime reproduces the same visible apartment state without relying on hidden hardcoded scene authority

### Requirement: Distinct committed and preview state

The runtime MUST render committed state and pending preview state as distinct layers.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Review a pending layout change
- **WHEN** the user stages a change but has not applied it yet
- **THEN** the runtime shows the proposed state without mutating committed apartment state

#### Scenario: Review risky edit
- **WHEN** a plan requires approval before apply
- **THEN** the viewer highlights affected entities and shows the pending visual diff without mutating committed state

### Requirement: Stable object-to-entity mapping

Every editable runtime object MUST map back to a stable apartment entity or surface identity.

Source: RFC 0001, RFC 0002
Scope: v1-mandatory

#### Scenario: Click a visible furniture item
- **WHEN** a user selects an object in the 3D scene
- **THEN** the runtime resolves the corresponding canonical entity identity and selection context

### Requirement: Selection context for edits

The viewer MUST expose stable selection context so the planner can resolve deictic references such as "that sofa".

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Resolve selected target
- **WHEN** a user selects an entity and issues a follow-up command
- **THEN** the planner receives the selected entity ID and relevant room/viewport context

### Requirement: Clear editor-state feedback

The runtime MUST present enough visual or textual feedback for the user to distinguish current selection, pending preview, and committed state.

Source: `about/heart-and-soul/vision.md`
Scope: v1-mandatory

#### Scenario: Inspect a selected sofa with a pending recolor
- **WHEN** an entity is selected and a preview edit is staged
- **THEN** the user can tell what object is targeted and what change is pending before approval
