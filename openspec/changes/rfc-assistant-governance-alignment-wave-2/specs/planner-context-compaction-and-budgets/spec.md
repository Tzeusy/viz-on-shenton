# Planner Context Compaction and Budgets Spec

### Requirement: Planner input budget tiers are explicit

The system MUST define explicit planner-context budget tiers (`small`, `standard`, `heavy`) with deterministic field limits and token targets per tier.

Source: RFC 0008, RFC 0010
Scope: v1-mandatory

#### Scenario: Pick a context tier for a simple recolor
- **WHEN** the user issues a low-complexity deterministic request
- **THEN** the planner input builder uses the `small` tier and excludes unrelated history/context fields

### Requirement: Context compaction ordering is deterministic

Context compaction MUST apply a fixed priority order: request anchors, canonical target IDs, active constraints, minimum catalog candidates, then bounded recent history.

Source: RFC 0008, RFC 0010
Scope: v1-mandatory

#### Scenario: Compaction under pressure
- **WHEN** available planner budget is lower than the uncompressed envelope size
- **THEN** lower-priority fields are dropped in the declared order while high-priority anchors are preserved

### Requirement: Mandatory context anchors cannot be dropped

The planner input MUST always retain `request_id`, canonical snapshot/revision reference, selected target IDs (if present), and relevant active constraints.

Source: RFC 0008, RFC 0010, `about/heart-and-soul/vision.md` rule 2
Scope: v1-mandatory

#### Scenario: Token overflow with active selection
- **WHEN** context exceeds budget and selection is present
- **THEN** selected target IDs and revision references remain in input, and compaction removes lower-priority enrichment fields first

### Requirement: Overflow fallback is explicit and safe

If compaction cannot satisfy minimum required anchors within the selected budget tier, the planner path MUST return `needs_clarification` or `needs_rescope` instead of sending partial unsafe context.

Source: RFC 0008, RFC 0009, RFC 0010
Scope: v1-mandatory

#### Scenario: Unsatisfiable minimal envelope
- **WHEN** required anchors plus constraints exceed available budget
- **THEN** the system declines planning for that turn and requests clarification/rescoping with explicit reason

### Requirement: Context compaction emits audit metadata

Every compacted planner input MUST emit machine-readable compaction metadata including selected tier, fields removed, and overflow reason (if any).

Source: RFC 0008, RFC 0010
Scope: v1-mandatory

#### Scenario: Investigate planning mismatch
- **WHEN** a reviewer inspects an unexpected assistant plan
- **THEN** the trace includes compaction metadata showing what context was retained or dropped

### Requirement: Budget policy changes are compatibility-governed

Planner budget tier thresholds and mandatory-anchor sets MUST be versioned and updated only through spec/RFC-aligned governance updates.

Source: RFC 0008, RFC 0010
Scope: v1-mandatory

#### Scenario: Tighten budget defaults
- **WHEN** maintainers propose lower default planner budgets
- **THEN** they must publish a governed update with versioned policy and compatibility assessment
