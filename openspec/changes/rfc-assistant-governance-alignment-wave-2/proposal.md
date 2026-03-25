# Proposal: RFC Assistant Governance Alignment Wave 2

## Why

RFC 0008, RFC 0009, and RFC 0010 define strong assistant-side contracts, but OpenSpec still needs deeper governance requirements for how planner context is compacted, how assistant state is communicated truthfully, and how specification source attribution stays aligned as contracts evolve.

Wave 1 established broad RFC-linked expansion. This wave focuses on assistant governance hardening so bounded behavior and truthfulness remain stable under future iteration.

## Impact

This change adds new normative requirements for:

- deterministic planner-context compaction and budget policy,
- canonical assistant state vocabulary and truthfulness guarantees,
- RFC-source attribution governance to prevent contract drift.

It strengthens cross-governance between assistant behavior (RFC 0008 and RFC 0009) and runtime performance constraints (RFC 0010).

## Out of scope

- direct runtime/domain implementation changes,
- replacing existing capability changes,
- introducing new v1 feature families beyond current doctrine boundaries,
- multi-user assistant orchestration.
