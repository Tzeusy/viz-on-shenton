# Ambiguity Handling

## Purpose

Handle ambiguous requests safely by requiring clarification, presenting reviewable alternatives, auto-applying only low-risk deterministic edits, and rejecting unsafe ambiguity outright.

## Requirements

### Requirement: Require clarification for unresolved ambiguity

The system MUST ask for clarification when a request cannot be safely mapped to one target, one asset, or one allowed edit.

#### Scenario: Multiple plausible placements
- **WHEN** the user says "put a table here" and the context does not uniquely identify the target area
- **THEN** the system asks a clarifying question instead of applying a guess

### Requirement: Present reviewable alternatives

The system MUST present reviewable candidate plans when a request has multiple plausible but valid interpretations.

#### Scenario: Multiple valid sofas
- **WHEN** the user request can map to more than one valid sofa placement or asset choice
- **THEN** the system shows the candidate plans and waits for user selection

### Requirement: Auto-apply only low-risk deterministic edits

The system MUST auto-apply only deterministic, low-risk requests that resolve cleanly to a single validated command path.

#### Scenario: Clear recolor request
- **WHEN** the user says "make that sofa blue" and the selected sofa has a valid upholstery slot
- **THEN** the system may stage or apply the deterministic edit path without an extra ambiguity review step

### Requirement: Reject unsafe ambiguity

The system MUST reject ambiguous requests that could violate constraints, mutate unsupported features, or confuse the current scene state.

#### Scenario: Risky unsupported change
- **WHEN** the user asks for an edit that could imply structural change or unvalidated geometry generation
- **THEN** the system rejects the request with an explicit reason instead of choosing a best guess
