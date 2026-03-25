# Design

## References

- RFC 0007: Curated Asset, Material, and Compatibility Library Contract
- RFC 0011: Catalog Lifecycle and Substitution Safety Contract
- RFC 0006: Snapshot Persistence, Undo/Redo, and Recovery
- RFC 0008: Planner Context, Structured Plans, and Provenance Contract
- RFC 0009: Intent Resolution and Conversational Response Policy
- `about/heart-and-soul/vision.md`
- `about/heart-and-soul/v1.md`
- `openspec/changes/curated-asset-and-material-library/specs/library-governance/spec.md`
- `openspec/changes/rfc-driven-contract-expansion-wave-1/specs/library-governance-and-compatibility/spec.md`

## Design summary

Wave 3 deepens library governance contracts where lifecycle evolution can violate trust if underspecified. The design is additive: it does not replace existing capability changes, but hardens them with deterministic lifecycle behavior and replay-safe catalog policies.

## Doctrine alignment

1. Preserve canonical authority and deterministic replay (vision rule 1) by binding snapshots to explicit catalog revisions.
2. Keep user trust explicit (vision rule 5) by forbidding silent substitutions and requiring clear outcome reasons.
3. Respect v1 scope boundaries (single curated library, no marketplace ingestion) from `about/heart-and-soul/v1.md`.

## Main decisions

1. Treat catalog revision manifests as first-class authoritative policy artifacts.
2. Require retired entries to remain resolvable for historical snapshots while excluded from default new suggestions.
3. Require substitution/remap behavior to be explicit, reviewable, and provenance-backed.
4. Require planner and UI candidate sets to derive from the same effective catalog policy snapshot.
5. Keep all contracts v1-bounded and scenario-backed for direct validation/test mapping.

## Contract mapping

- `specs/catalog-versioning-and-release-policy/spec.md` operationalizes revision manifests, lifecycle transitions, and release gates (RFC 0011, RFC 0007).
- `specs/retired-entry-resolution-and-substitution/spec.md` operationalizes retirement replay guarantees and substitution safety (RFC 0011, RFC 0006).
- `specs/planner-ui-catalog-parity-and-determinism/spec.md` operationalizes cross-surface policy parity and deterministic candidate behavior (RFC 0011, RFC 0008, RFC 0009).
