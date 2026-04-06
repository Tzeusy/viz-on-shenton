# Persistence Integrity and Quarantine Spec

### Requirement: Snapshot envelopes include integrity metadata

Persisted snapshot envelopes MUST include integrity metadata sufficient to validate payload completeness and consistency before load.

Source: RFC 0006, RFC 0001
Scope: v1-mandatory

#### Scenario: Save committed apartment state
- **WHEN** a snapshot is persisted
- **THEN** envelope contains required integrity fields and revision linkage metadata

### Requirement: Load path validates schema and integrity before authority handoff

Snapshot load MUST validate schema compatibility and integrity metadata before treating payload as authoritative committed state.

Source: RFC 0006, RFC 0001
Scope: v1-mandatory

#### Scenario: Load incompatible schema snapshot
- **WHEN** snapshot schema is unsupported
- **THEN** system rejects authority handoff and enters quarantine path

### Requirement: Corrupt or malformed snapshots are quarantined

Snapshots failing integrity/schema checks MUST be quarantined and MUST NOT partially mutate committed state.

Source: RFC 0006
Scope: v1-mandatory

#### Scenario: Detect checksum mismatch
- **WHEN** persisted checksum does not match loaded payload
- **THEN** snapshot is quarantined and not applied

### Requirement: Last-known-good committed state remains available after load failure

On load failure, runtime MUST preserve last-known-good committed state and continue operating in a recoverable mode.

Source: RFC 0006, RFC 0005
Scope: v1-mandatory

#### Scenario: Snapshot load fails during session restore
- **WHEN** restore attempt fails integrity validation
- **THEN** runtime keeps previous committed state active and reports recoverable failure

### Requirement: Quarantine records are auditable and actionable

Quarantine events MUST record snapshot identity, failure reason code, detection time, and recommended recovery action.

Source: RFC 0006, RFC 0008
Scope: v1-mandatory

#### Scenario: Operator inspects quarantined snapshot
- **WHEN** quarantine log is queried
- **THEN** record includes structured failure metadata and next-step guidance

### Requirement: Recovery path supports deterministic retry from valid source

Recovery workflow MUST support deterministic reload from a known-valid snapshot source after quarantine.

Source: RFC 0006
Scope: v1-mandatory

#### Scenario: Retry restore from previous valid snapshot
- **WHEN** user chooses recovery from last valid snapshot
- **THEN** system restores a deterministic committed state matching the selected valid source
