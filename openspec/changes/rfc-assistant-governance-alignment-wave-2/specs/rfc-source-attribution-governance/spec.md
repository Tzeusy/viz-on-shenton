# RFC Source Attribution Governance Spec

### Requirement: Assistant-facing specs require subsystem RFC sources

Assistant-facing requirements MUST cite subsystem RFC sources (RFC 0008, RFC 0009, RFC 0010, and related contracts) rather than relying only on umbrella references.

Source: RFC 0008, RFC 0009, RFC 0010
Scope: v1-mandatory

#### Scenario: Add a new assistant requirement
- **WHEN** a new assistant requirement is drafted
- **THEN** it includes at least one subsystem RFC source aligned to the behavior contract

### Requirement: Umbrella-only attribution is flagged as drift

If an assistant-facing requirement cites only umbrella RFC sources while relevant subsystem RFCs exist, the change MUST be flagged for attribution drift before acceptance.

Source: RFC 0009, `openspec/changes/v1-apartment-authoring-program/specs/program-direction/spec.md`
Scope: v1-mandatory

#### Scenario: Review a stale source line
- **WHEN** a spec update references only RFC 0001/RFC 0002 for assistant-response policy
- **THEN** review tooling/process marks it for correction before merge

### Requirement: Source updates are versioned and reviewable

Source-attribution changes MUST be versioned in change history and include rationale for why a source was added, replaced, or removed.

Source: RFC 0008, RFC 0009
Scope: v1-mandatory

#### Scenario: Replace an attribution target
- **WHEN** a requirement source changes from RFC 0002 to RFC 0009
- **THEN** the update records rationale and impact on dependent specs/review checks

### Requirement: Cross-change source consistency is enforced

Overlapping assistant requirements across change folders MUST reference compatible source contracts and not encode contradictory authority boundaries.

Source: RFC 0008, RFC 0009, RFC 0010
Scope: v1-mandatory

#### Scenario: Conflicting source authority
- **WHEN** two assistant specs define the same behavior with incompatible source references
- **THEN** the change is blocked until source alignment and behavior semantics are reconciled

### Requirement: Acceptance gates require traceability proof

Assistant-governance changes MUST provide a traceability proof mapping requirements to RFC clauses and affected capability specs.

Source: RFC 0008, `about/heart-and-soul/v1.md`
Scope: v1-mandatory

#### Scenario: Propose assistant governance wave acceptance
- **WHEN** maintainers mark this change ready for acceptance
- **THEN** they supply a traceability matrix covering requirement-to-RFC mappings and impacted OpenSpec files

### Requirement: Performance-policy references are preserved where relevant

Assistant policies that affect interaction pacing, verbosity, or workflow latency MUST include RFC 0010 source linkage to keep cross-cutting performance governance explicit.

Source: RFC 0010, RFC 0009
Scope: v1-mandatory

#### Scenario: Expand assistant explanation template
- **WHEN** a new response template materially increases response length/latency risk
- **THEN** the spec source lines include RFC 0010 and document expected performance impact constraints
