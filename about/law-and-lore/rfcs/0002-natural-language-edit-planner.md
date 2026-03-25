# RFC 0002: Natural-Language Edit Planner and Apply Loop

**Status:** Accepted
**Author:** Codex
**Date:** 2026-03-24

## Summary

Define the boundary between free-form user intent and deterministic apartment edits. The LLM produces structured edit plans; validators and executors decide whether those plans can be applied.

## Motivation

The rebuilt runtime now has the right state substrate. The next major architectural boundary is the planner/apply loop: conversational intent cannot be allowed to mutate the apartment document directly.

Doctrine links:
- Vision rule 2: LLM emits structured edit intents only.
- Vision rule 4: edits must respect spatial constraints.
- Vision rule 5: user trust beats model fluency.

## Design

### Request lifecycle

1. User submits a natural-language request.
2. Context builder assembles apartment state, current selection, visible region, and allowed assets/materials.
3. Planner LLM returns one or more proposed commands plus rationale and confidence.
4. Validator checks schema, asset availability, spatial constraints, and ambiguity.
5. Executor either auto-applies safe edits or returns a reviewable diff.
6. Runtime re-renders from updated apartment document.
7. System records command provenance and result summary.

### Risk tiers

Low-risk requests can auto-apply in v1 only when the target and requested change are deterministic. Ambiguous or high-impact requests require review.

### Failure behavior

The system SHALL reject unsupported or unsafe plans with explicit reasons.

## Alternatives Considered

### Let the LLM write raw code or mutate runtime state

Rejected. This is untestable and unsafe.

### Auto-apply every edit without review

Rejected. Ambiguous layout edits need explicit trust-preserving review.
