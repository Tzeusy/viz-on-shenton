# Review Artifact Versioning Spec

### Requirement: Review artifacts carry immutable lineage metadata

Every staged review artifact MUST include immutable lineage metadata: `reviewId`, `planId`, `planVersion`, `baseDocumentRevision`, and `createdAt`.

Source: RFC 0005, RFC 0001
Scope: v1-mandatory

#### Scenario: Stage a new review artifact
- **WHEN** the system stages a non-trivial edit for review
- **THEN** the artifact includes all required lineage fields before it can enter `preview_ready`

### Requirement: Plan versioning is monotonic per review stream

`planVersion` MUST be strictly monotonic for artifacts sharing the same `reviewId`/`planId` lineage.

Source: RFC 0005
Scope: v1-mandatory

#### Scenario: Replace a staged preview with a revised plan
- **WHEN** a revised candidate plan supersedes an older staged plan
- **THEN** the new artifact version is greater than the previous version and old version is marked superseded

### Requirement: Review artifacts bind to committed revision snapshots

Each artifact MUST bind to the exact committed document revision used to compute its preview.

Source: RFC 0005, RFC 0006
Scope: v1-mandatory

#### Scenario: Commit changes after preview creation
- **WHEN** committed state changes after a preview artifact was created
- **THEN** the prior artifact is considered stale for approval purposes

### Requirement: Supersession and cancellation are explicit artifact states

Artifacts MUST transition through explicit lifecycle states (`proposed`, `preview_ready`, `superseded`, `cancelled`, `approved`, `rejected`, `stale`).

Source: RFC 0005
Scope: v1-mandatory

#### Scenario: User cancels a pending review
- **WHEN** user discards a staged preview
- **THEN** artifact transitions to `cancelled` and is excluded from approval eligibility

### Requirement: Artifact eligibility is computed deterministically

Eligibility for approval MUST be a deterministic function of artifact state, lineage fields, and current committed revision.

Source: RFC 0005, RFC 0003
Scope: v1-mandatory

#### Scenario: Evaluate whether staged artifact can be approved
- **WHEN** approval is requested
- **THEN** eligibility check returns the same decision for identical artifact+revision inputs

### Requirement: Review outcomes are retained for auditability

Terminal artifact outcomes (`approved`, `rejected`, `stale`, `cancelled`) MUST be retained in review audit records.

Source: RFC 0005, RFC 0008
Scope: v1-mandatory

#### Scenario: Inspect prior rejected plan
- **WHEN** an operator audits a previously rejected review
- **THEN** the record includes terminal status, reason, and linked lineage identifiers
