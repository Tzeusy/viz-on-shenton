# Design

## References

- RFC 0003: Command Engine and Validation Contract
- RFC 0004: Runtime Projection, Selection, and Preview Contract
- RFC 0006: Snapshot Persistence, Undo/Redo, and Recovery
- `about/heart-and-soul/vision.md`
- `about/heart-and-soul/v1.md`
- `openspec/changes/canonical-document-and-command-spine/specs/apartment-document/spec.md`
- `openspec/changes/editor-runtime-and-selection/specs/viewer-runtime/spec.md`
- `openspec/changes/review-and-persistence-flow/specs/snapshots/spec.md`

## Design summary

Wave 2 tightens the command/runtime seam by turning implicit invariants into explicit normative requirements. The approach is additive and does not supersede existing changes: it provides deterministic rules for document validity and migration, validation error interoperability, and runtime identity consistency so downstream planner/review/persistence components operate on stable contracts.

## Main decisions

1. Treat document invariants and migrations as first-class deterministic contracts, not best-effort parsing behavior.
2. Require stable validation error codes and payload structure for planner/runtime interop.
3. Require runtime target identity to remain canonical-ID based across selection, preview, apply, and reload.
4. Bind all requirements to v1 authority and trust constraints from RFC 0003/0004/0006.
5. Keep requirements scenario-backed to support direct test mapping.

## Contract mapping

- `specs/document-invariants-and-migration/spec.md` operationalizes deterministic state invariants and migration behavior (RFC 0003, RFC 0006).
- `specs/validation-error-taxonomy/spec.md` operationalizes machine-readable validator error contracts (RFC 0003).
- `specs/runtime-target-identity-consistency/spec.md` operationalizes runtime identity/selection consistency guarantees (RFC 0004, RFC 0006).
