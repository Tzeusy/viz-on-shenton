# Viewer Runtime Spec

### Requirement: Document-driven rendering

The viewer MUST derive apartment geometry, materials, and editable entity instances from the canonical apartment document.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Render saved apartment state
- **WHEN** a saved apartment document is opened
- **THEN** the viewer reproduces the same visible state deterministically

### Requirement: Selection context for edits

The viewer MUST expose stable selection context so the planner can resolve deictic references such as “that sofa”.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Resolve selected target
- **WHEN** a user selects an entity and issues a follow-up command
- **THEN** the planner receives the selected entity ID and relevant room/viewport context

### Requirement: Safe preview of pending changes

The viewer MUST be able to display pending edits before commit when the system requires review.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Review risky edit
- **WHEN** a plan requires approval before apply
- **THEN** the viewer highlights affected entities and shows the pending visual diff without mutating committed state
