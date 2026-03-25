# Proposal: RFC Library Lifecycle Alignment Wave 3

## Why

RFC 0007 established curated asset/material authority and RFC 0011 now defines lifecycle and substitution-safety contracts across catalog revisions. Existing OpenSpec coverage includes baseline library governance, but key lifecycle mechanics remain under-specified for implementation and testing.

This wave operationalizes catalog revisioning, retirement/snapshot compatibility behavior, and planner/UI parity contracts so library evolution does not break trust or determinism.

## Impact

This change adds explicit normative requirements for:

- catalog revision manifests and release-gate policy,
- retired-entry replay guarantees and substitution safety,
- deterministic parity between planner and UI candidate sets under shared catalog policy.

## Out of scope

- marketplace ingestion or external moderation workflows,
- introducing new v1 assistant/runtime feature families,
- replacing existing capability changes,
- implementing runtime/domain code directly in this change.
