# Runtime Performance Budgets

## Purpose

Define baseline hardware and scene envelope for budget evaluation, frame-time compliance thresholds, interaction latency budgets, startup/reload time budgets, and fidelity change gating.

## Requirements

### Requirement: Baseline hardware and scene envelope are fixed for budget checks

Performance compliance MUST be evaluated on a defined baseline hardware profile and bounded v1 scene complexity envelope.

Source: RFC 0010
Scope: v1-mandatory

#### Scenario: Run budget benchmark suite
- **WHEN** runtime performance validation is executed for a release candidate
- **THEN** measurements use the declared baseline profile and v1 scene envelope rather than ad hoc hardware-only results

### Requirement: Frame-time budget compliance

Under the v1 scene envelope, runtime frame-time metrics MUST satisfy declared median and percentile thresholds.

Source: RFC 0010
Scope: v1-mandatory

#### Scenario: Detect frame-time regression
- **WHEN** a runtime change raises p95 frame-time above the approved threshold
- **THEN** the change is flagged as a release blocker unless an explicit exception is approved

### Requirement: Interaction latency budget compliance

Selection, preview staging, and approval/apply feedback latencies MUST remain within declared v1 interaction thresholds.

Source: RFC 0010, RFC 0005
Scope: v1-mandatory

#### Scenario: Slow preview staging
- **WHEN** a standard single-command preview exceeds the latency budget
- **THEN** the build fails the performance gate and requires remediation or approved exception

### Requirement: Startup and reload budget compliance

Initial viewer startup and deterministic reload from valid snapshots MUST satisfy declared v1 time budgets.

Source: RFC 0010, RFC 0006
Scope: v1-mandatory

#### Scenario: Snapshot reload validation
- **WHEN** the runtime reloads a valid snapshot with typical v1 complexity
- **THEN** load-to-interactive latency remains within the approved reload budget

### Requirement: Fidelity changes are budget-gated

Visual fidelity changes MUST not be accepted if they violate runtime performance budgets or degrade authoring clarity without approved exception rationale.

Source: RFC 0010, `about/heart-and-soul/vision.md`
Scope: v1-mandatory

#### Scenario: Introduce heavier post-processing
- **WHEN** a fidelity-oriented rendering change improves visuals but causes sustained budget violations
- **THEN** the change is rejected for v1 unless a documented exception and mitigation plan are approved
