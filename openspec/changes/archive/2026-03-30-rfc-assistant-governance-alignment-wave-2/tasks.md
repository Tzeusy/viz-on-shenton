# Tasks

- [ ] Define planner-context compaction tiers, deterministic ordering, and overflow behavior under explicit budget limits.
- [ ] Define mandatory context anchors that cannot be dropped during compaction.
- [ ] Define canonical assistant outcome-state vocabulary and forbidden overclaim patterns.
- [ ] Define rejection/clarification response obligations with machine-readable reason coverage.
- [ ] Define attribution-governance checks preventing fallback to umbrella-only source references.
- [ ] Define acceptance gates requiring RFC-traceability proof for assistant-related spec updates.
- [ ] Cross-check assistant-facing OpenSpec specs against RFC 0008, RFC 0009, and RFC 0010 at each review/update cycle.

## Acceptance workflow requirement

- Run `npm run verify:rfc-source-attribution-governance` before assistant-governance acceptance/review.
- Include `openspec/changes/rfc-assistant-governance-alignment-wave-2/governance/rfc-source-attribution-gate.json` updates whenever traceability proof or source-change rationale changes.
