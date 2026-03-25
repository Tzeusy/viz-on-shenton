# Proposal: RFC Review/Persistence Alignment Wave 2

## Why

RFC 0005 and RFC 0006 establish the trust boundary for review, approval, snapshot durability, and recovery. Existing OpenSpec coverage defines the major capabilities but still leaves key operational mechanics under-specified for implementation sequencing and testability.

This change deepens that surface with explicit contracts for:

- review artifact versioning and lifecycle,
- approval-token staleness and replay guards,
- persistence integrity verification, quarantine, and recovery behavior.

## Impact

This change adds implementation-grade requirements for the `review-and-persistence-flow` capability so runtime, planner, and persistence layers share one deterministic interpretation of review artifacts and snapshot safety.

## Out of scope

- replacing the existing `review-and-persistence-flow` change,
- introducing multi-user approvals or remote collaboration semantics,
- changing v1 product boundaries defined in doctrine and RFCs,
- implementing persistence backends directly.
