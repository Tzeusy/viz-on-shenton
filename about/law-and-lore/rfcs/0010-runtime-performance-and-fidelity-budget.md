# RFC 0010: Runtime Performance and Fidelity Budget

**Status:** Draft
**Author:** Codex
**Date:** 2026-03-25

## Summary

Define concrete v1 runtime performance budgets, measurement scenarios, and fidelity guardrails so the editor stays responsive and trustworthy while avoiding polish-first drift.

This RFC turns doctrine-level quality intent into enforceable thresholds for rendering, preview/apply interaction latency, and visual-complexity constraints.

## Motivation

Doctrine states that visual fidelity matters, but editability and consistency matter more than photoreal polish in v1. Current quality language is directionally correct but lacks explicit numbers and test scenarios.

Without hard budgets, the project risks:

- regressions that make editing feel sluggish,
- accidental prioritization of visual effects over authoring reliability,
- feature churn from performance surprises discovered late.

Doctrine links:
- Vision rule 5: user trust beats model fluency.
- Vision rule 6: editability/consistency over photoreal polish in v1.
- V1 quality bar: interactive runtime and deterministic scene reproduction.

OpenSpec links:
- `editor-runtime-and-selection/specs/viewer-runtime/spec.md`
- `editor-runtime-and-selection/specs/navigation-and-selection/spec.md`
- `v1-apartment-authoring-program/specs/program-direction/spec.md`

## Design

### Baseline hardware profile

Performance budgets SHALL be evaluated on a representative baseline machine profile:

- laptop-class CPU from the last 4 years,
- integrated or mid-tier mobile GPU,
- 16 GB RAM,
- Chrome-class desktop browser.

Additional higher-end measurements MAY be collected but SHALL NOT replace baseline compliance.

### Scene complexity envelope for v1

Budget evaluation SHALL use a bounded v1 scene envelope:

- one canonical apartment shell,
- up to 120 editable entities,
- active room overlays and selection affordances,
- one pending preview at a time.

### Frame-time and FPS budgets

Under the v1 scene envelope, runtime SHALL meet:

- median frame time <= 20 ms (about 50 FPS),
- p95 frame time <= 28 ms,
- p99 frame time <= 40 ms.

Sustained degradation beyond these thresholds is a release blocker for runtime changes.

### Interaction-latency budgets

From user action to visible feedback, targets SHALL be:

- selection highlight <= 80 ms,
- preview stage (single-command candidate) <= 250 ms,
- preview clear/cancel <= 120 ms,
- apply committed edit and re-render <= 500 ms,
- undo one committed command <= 350 ms,
- recenter camera to selected object <= 180 ms.

### Startup and reload budgets

For local-first v1 flows:

- initial interactive viewer after document load <= 2500 ms,
- reload from valid snapshot to interactive state <= 1800 ms,
- failure recovery message on invalid snapshot <= 500 ms after detection.

### Memory budgets

Steady-state memory guidance at v1 envelope:

- JS heap target <= 350 MB,
- GPU memory target <= 1000 MB,
- no unbounded per-frame allocations in hot loops.

Exceeding targets requires explicit justification and a mitigation plan before merge.

### Fidelity guardrails

Allowed in v1:

- deterministic proxy geometry for editable entities,
- simple PBR-ish materials,
- clear visual distinction between committed and preview state,
- selection highlighting that favors clarity over realism.

Disallowed in v1 unless a documented exception is approved:

- path tracing,
- real-time global illumination experiments on hot path,
- ultra-high-resolution texture workflows as default,
- post-processing stacks that materially reduce interaction responsiveness.

### Anti-polish drift policy

Any rendering enhancement SHALL include a budget impact note covering:

- frame-time impact under the v1 envelope,
- interaction-latency impact,
- fallback behavior if thresholds are exceeded,
- rationale for why the enhancement helps authoring clarity.

If no authoring clarity benefit exists, the change is deferred.

### Measurement scenarios

At minimum, measure these scenarios on baseline profile:

1. idle navigation through apartment with no preview,
2. select entity and recenter camera repeatedly,
3. stage/apply/undo loop for 25 commands,
4. mixed entity scene near v1 envelope with one active preview,
5. reload from valid snapshot and invalid snapshot.

Each scenario SHALL report median, p95, and p99 timings for relevant metrics.

### Regression policy

A regression SHALL be considered significant when:

- any hard budget is exceeded, or
- any key metric worsens by >=10% with no compensating benefit and no accepted exception.

Significant regressions block release for affected runtime changes until mitigated.

### Exception mechanism

Temporary exceptions MAY be granted only when:

- they are time-bounded,
- they include a rollback or mitigation plan,
- they do not violate canonical-state correctness or trust-loop clarity.

Exceptions SHALL be documented in the related implementation change.

## Integration

- Builds on RFC 0001 canonical-state authority and deterministic reproduction intent.
- Complements RFC 0002 by ensuring planner/review/apply loops remain interactive.
- Pairs with runtime/selection contracts in RFC 0004 and review/persistence contracts in RFC 0005 and RFC 0006.
- Supports OpenSpec `editor-runtime-and-selection` and `v1-apartment-authoring-program` requirements by adding measurable quality gates.

## Alternatives Considered

### No explicit performance budgets in v1

Rejected. Leads to subjective quality debates and late regression discovery.

### Optimize only for high-end hardware

Rejected. Conflicts with desktop-browser-first v1 accessibility goals.

### Prioritize photoreal quality first, optimize later

Rejected. Inverts doctrine priorities and increases trust-loop latency risk.

### Enforce FPS only, ignore interaction latency

Rejected. Editing quality depends on end-to-end action feedback, not just render-loop averages.

## V1 Scope

In scope for v1:

- baseline hardware profile,
- concrete frame-time/latency/startup budgets,
- required measurement scenarios,
- fidelity guardrails and anti-polish drift policy.

Out of scope for v1:

- platform-specific console/VR budgets,
- mobile-first authoring budgets,
- full photoreal benchmark suites,
- multi-user synchronization performance budgets.
