# Runtime Target Identity Consistency Spec

### Requirement: Canonical-ID-based target bridge

Every selectable committed runtime object MUST map to canonical target identity fields sufficient for deterministic command targeting and follow-up references.

Source: RFC 0004, RFC 0008
Scope: v1-mandatory

#### Scenario: Select committed object
- **WHEN** a user clicks a selectable furniture object in the viewer
- **THEN** runtime emits canonical target identity fields rather than renderer-only object handles

### Requirement: Selection context schema stability

Selection context payload shape MUST remain stable across runtime rebuilds and include null-safe fields for no-selection states.

Source: RFC 0004, RFC 0006
Scope: v1-mandatory

#### Scenario: Clear selection after delete
- **WHEN** the selected target is removed by a committed edit
- **THEN** runtime emits a stable no-selection context instead of stale identifiers

### Requirement: Preview-target identity continuity

Preview objects MUST preserve explicit linkage to canonical target IDs or planned target IDs so review/apply semantics remain auditable.

Source: RFC 0004, RFC 0005
Scope: v1-mandatory

#### Scenario: Stage transform preview
- **WHEN** a previewed transform command is rendered
- **THEN** the preview object carries target identity linkage consistent with the staged command plan

### Requirement: Apply-time identity equivalence checks

Applying a previously previewed plan MUST verify identity equivalence against current committed revision and MUST reject stale target mismatches.

Source: RFC 0004, RFC 0005, RFC 0006
Scope: v1-mandatory

#### Scenario: Target replaced before approval
- **WHEN** target identity differs between preview base revision and apply-time committed revision
- **THEN** apply is rejected as stale and review must be regenerated

### Requirement: Reload identity continuity

After snapshot reload, runtime target identity mapping for committed objects MUST remain consistent with canonical IDs so prior references remain resolvable.

Source: RFC 0006, RFC 0004
Scope: v1-mandatory

#### Scenario: Reopen saved design and reselect prior object
- **WHEN** a previously saved apartment state is reopened
- **THEN** selecting the same visible object yields the same canonical identity semantics

### Requirement: Identity mismatch recovery messaging

When runtime detects identity mismatch or stale target context, the system MUST provide explicit recovery guidance rather than silently retargeting edits.

Source: RFC 0004, RFC 0009, `about/heart-and-soul/vision.md`
Scope: v1-mandatory

#### Scenario: Deictic follow-up on stale context
- **WHEN** a user issues a follow-up request against stale selection context
- **THEN** the system explains the mismatch and asks for re-selection or re-preview
