# Design

## References

- `about/heart-and-soul/vision.md`
- `about/heart-and-soul/v1.md`
- RFC 0001: Canonical Apartment Document
- RFC 0002: Natural-Language Edit Planner and Apply Loop
- `about/plans/2026-03-24-openspec-acceptance-and-backlog.md`

## Design summary

The v1 product is specified as a stack of bounded capabilities, each with a single authority boundary:

1. The apartment document holds canonical state.
2. The command engine validates and mutates that state deterministically.
3. The runtime renders and selects from canonical state.
4. The review and persistence flow makes changes previewable, reversible, and durable.
5. The natural-language assistant translates human intent into reviewable command plans.
6. The asset and material library constrains what the planner and runtime are allowed to manipulate.

This decomposition prevents the common failure mode where the renderer, prompt layer, and persistence layer each become separate authorities.

## Acceptance review

The decomposition is accepted as the normative v1 product surface.

Decision on `review-and-persistence-flow`:
- keep it as one capability change
- split implementation into two tracks: review loop first, persistence/reload second

This keeps the spec surface organized around one trust boundary while still allowing low-churn execution sequencing.

## Main decisions

1. Keep one change per capability cluster so specs stay reviewable.
2. Keep all LLM-facing behavior downstream of deterministic state and validation contracts.
3. Treat curated asset/material vocabulary as a product surface, not incidental metadata.
4. Treat preview/review/persistence as first-class trust features, not polish.
5. Use this program change as the v1 map, not as a replacement for the capability changes beneath it.
6. Use the accepted backlog plan as the ordering authority for implementation.
