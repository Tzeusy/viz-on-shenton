# Proposal: RFC-Driven Contract Expansion Wave 1

## Why

Law-and-lore now includes RFC 0003 through RFC 0010 as draft subsystem contracts. OpenSpec already captures the right capability boundaries, but many requirements still rely on umbrella attribution to RFC 0001 and RFC 0002 and do not yet encode the newer subsystem-level contracts.

This change introduces a focused expansion wave that operationalizes the new RFC surface into explicit, testable requirements with scenario coverage.

## Impact

This change adds deeper normative requirements for:

- command validation ordering and machine-readable failures,
- runtime selection/preview trust behavior,
- review and approval state-machine semantics,
- snapshot/undo-redo/recovery guarantees,
- curated library governance and compatibility boundaries,
- planner envelope/structured-plan/provenance behavior,
- intent resolution and conversational truthfulness policy,
- cross-change traceability to RFC 0003 through RFC 0010,
- measurable runtime performance and fidelity budgets.

It also establishes a migration path for updating existing capability changes from umbrella RFC references to subsystem RFC references where appropriate.

## Out of scope

- replacing or deleting existing capability changes,
- implementing runtime/domain code changes directly,
- redefining product scope beyond v1 doctrine boundaries,
- introducing multi-user or structural-remodeling features.
