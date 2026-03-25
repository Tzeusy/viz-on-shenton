# Law and Lore

Design contracts for **HOW** the system works.

## Reading order

1. [RFC 0001](./rfcs/0001-canonical-apartment-document.md): canonical apartment document authority.
2. [RFC 0002](./rfcs/0002-natural-language-edit-planner.md): natural-language planning boundary and apply loop.
3. [RFC 0003](./rfcs/0003-command-engine-and-validation-contract.md): deterministic command execution and validation contract.
4. [RFC 0004](./rfcs/0004-runtime-projection-selection-and-preview-contract.md): runtime projection, selection, preview, and identity bridge.
5. [RFC 0005](./rfcs/0005-review-and-approval-state-machine.md): review/apply state machine and stale-preview safety.
6. [RFC 0006](./rfcs/0006-snapshot-persistence-undo-redo-and-recovery.md): persistence, reload, undo/redo, and recovery guarantees.
7. [RFC 0007](./rfcs/0007-curated-asset-material-and-compatibility-library-contract.md): curated asset/material library and compatibility contract.
8. [RFC 0008](./rfcs/0008-planner-context-structured-plans-and-provenance-contract.md): planner I/O envelope, structured plans, and provenance.
9. [RFC 0009](./rfcs/0009-intent-resolution-and-conversational-response-policy.md): intent resolution and conversational truthfulness policy.
10. [RFC 0010](./rfcs/0010-runtime-performance-and-fidelity-budget.md): v1 runtime performance and fidelity budgets.
11. [RFC 0011](./rfcs/0011-catalog-lifecycle-and-substitution-safety-contract.md): catalog lifecycle, retirement, substitution safety, and snapshot compatibility.

## Current status

- RFC 0001 and RFC 0002 are accepted anchor RFCs.
- RFC 0003 through RFC 0011 are draft subsystem RFCs that expand v1 contract coverage.

## Load-bearing contracts

- Canonical document is sole committed authority.
- Command engine is sole committed mutation path.
- Runtime is projection and selection bridge, not state authority.
- Review and approval state must remain distinct from committed state.
- Snapshot/reload/undo/redo behavior must preserve deterministic state recovery.
- Catalog lifecycle changes must preserve replay resolvability and never silently substitute committed design state.
- Planner and assistant behavior must remain bounded, reviewable, and truthful.
- Performance and fidelity must stay within explicit v1 budgets.
