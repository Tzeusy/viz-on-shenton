# Design

## References

- RFC 0003: Command Engine and Validation Contract
- RFC 0004: Runtime Projection, Selection, and Preview Contract
- RFC 0005: Review and Approval State Machine
- RFC 0006: Snapshot Persistence, Undo/Redo, and Recovery
- RFC 0007: Curated Asset, Material, and Compatibility Library Contract
- RFC 0008: Planner Context, Structured Plans, and Provenance Contract
- RFC 0009: Intent Resolution and Conversational Response Policy
- RFC 0010: Runtime Performance and Fidelity Budget
- `about/heart-and-soul/vision.md`
- `about/heart-and-soul/v1.md`
- `openspec/changes/v1-apartment-authoring-program/specs/program-direction/spec.md`

## Design summary

This expansion wave keeps the existing capability decomposition intact and adds a denser normative layer where requirements are still underspecified. The design is intentionally additive: it does not supersede existing changes, but tightens them with concrete contracts, state semantics, and quality gates.

## Main decisions

1. Expand each major capability with subsystem-level RFC contracts instead of umbrella-only attribution.
2. Encode explicit trust-loop state semantics for review, approval, persistence, and recovery.
3. Encode assistant-side boundedness and truthfulness rules as normative product contracts.
4. Add hard runtime performance/fidelity budgets to prevent polish-first drift.
5. Keep all new requirements v1-bounded and traceable to RFC 0003 through RFC 0010.
6. Require scenario-level requirements so implementation and tests can map directly.

## Contract mapping

- `specs/command-engine-validation/spec.md` operationalizes RFC 0003 and refines command-engine capability requirements.
- `specs/runtime-selection-preview/spec.md` operationalizes RFC 0004 and refines runtime/selection trust-loop behavior.
- `specs/review-approval-state-machine/spec.md` operationalizes RFC 0005 for preview/review/apply semantics.
- `specs/snapshot-undo-redo-recovery/spec.md` operationalizes RFC 0006 for durability and recovery guarantees.
- `specs/library-governance-and-compatibility/spec.md` operationalizes RFC 0007 for curated library authority.
- `specs/planner-context-structured-plans-provenance/spec.md` operationalizes RFC 0008 for planner I/O and provenance.
- `specs/intent-resolution-and-response-policy/spec.md` operationalizes RFC 0009 for assistant intent and response behavior.
- `specs/program-traceability-and-rfc-alignment/spec.md` operationalizes cross-change traceability and consistency gates.
- `specs/runtime-performance-budgets/spec.md` operationalizes RFC 0010 and adds measurable quality gates for v1 runtime delivery.
