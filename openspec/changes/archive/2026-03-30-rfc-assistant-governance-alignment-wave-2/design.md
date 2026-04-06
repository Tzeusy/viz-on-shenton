# Design

## References

- RFC 0008: Planner Context, Structured Plans, and Provenance Contract
- RFC 0009: Intent Resolution and Conversational Response Policy
- RFC 0010: Runtime Performance and Fidelity Budget
- RFC 0005: Review and Approval State Machine
- `about/heart-and-soul/vision.md`
- `about/heart-and-soul/v1.md`
- `openspec/changes/rfc-driven-contract-expansion-wave-1/specs/planner-context-structured-plans-provenance/spec.md`
- `openspec/changes/rfc-driven-contract-expansion-wave-1/specs/intent-resolution-and-response-policy/spec.md`

## Design summary

This change adds a governance layer on top of the assistant capability surface. It focuses on deterministic context shaping, truthful and stable assistant messaging states, and explicit source-attribution controls so OpenSpec remains aligned with the expanded law-and-lore RFC stack.

## Main decisions

1. Treat planner context budgets as first-class normative constraints, not implementation heuristics.
2. Standardize assistant outcome-state vocabulary so all user messaging is truthful and state-consistent.
3. Require deterministic compaction ordering to keep planner behavior reproducible.
4. Add explicit governance rules that prevent source-attribution drift back to umbrella-only references.
5. Keep all requirements bounded to v1 single-user, single-apartment constraints.

## Contract mapping

- `specs/planner-context-compaction-and-budgets/spec.md` operationalizes RFC 0008 and RFC 0010 for bounded context assembly.
- `specs/assistant-state-vocabulary-and-truthfulness/spec.md` operationalizes RFC 0009 and RFC 0008 for user-facing state language and truthfulness.
- `specs/rfc-source-attribution-governance/spec.md` operationalizes RFC-linked OpenSpec maintenance governance across assistant-related capability specs.

## Acceptance gate workflow

Assistant-governance acceptance is blocked unless `npm run verify:rfc-source-attribution-governance` passes with no violations.

The gate consumes:

- assistant-governance spec files under `openspec/changes/rfc-assistant-governance-alignment-wave-2/specs/**/spec.md`
- governance metadata at `openspec/changes/rfc-assistant-governance-alignment-wave-2/governance/rfc-source-attribution-gate.json`

The command emits machine-readable JSON for CI/review gates and exits non-zero on governance failures.
