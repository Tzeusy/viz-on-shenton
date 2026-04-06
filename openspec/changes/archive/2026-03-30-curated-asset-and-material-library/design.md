# Design

## References

- RFC 0001: Canonical Apartment Document
- RFC 0002: Natural-Language Edit Planner and Apply Loop
- doctrine under `about/heart-and-soul/`

## Design summary

The library is a curated product surface, not a loose collection of assets. Assets and materials are represented as stable catalog entries with explicit metadata, compatibility rules, and slot semantics. The runtime and planner consume that metadata to suggest valid options, reject invalid combinations, and preview changes before commit.

## Main decisions

1. Keep the library finite and curated in v1.
2. Separate asset catalog entries from material catalog entries, but connect them through typed compatibility metadata.
3. Require search and filtering metadata on every catalog entry that can appear in user-facing suggestions.
4. Treat slot overrides as an explicit, serializable product contract rather than an ad hoc rendering detail.
5. Reject unsupported or ambiguous combinations early, with user-facing reasons that can be surfaced in the planner and UI.

## Library model

The library is shaped around five concepts:

- `asset`: a curated piece of furniture or decor that can be placed in the apartment
- `material`: a curated finish or surface treatment that can be applied to supported slots
- `slot`: a named override point on an asset or surface
- `compatibility`: declared rules that say what combinations are allowed
- `discovery metadata`: tags, aliases, dimensions, room fit, and style descriptors used for search and ranking

## Runtime expectations

- The viewer/editor should only present catalog-approved assets and materials in v1.
- Search results should be driven by catalog metadata, not prompt invention.
- The planner should ground requests against the same catalog metadata that the UI exposes.
- Any proposed asset or material change should be validated before commit.

## Constraints

- No catalog entry may depend on renderer internals for identity.
- No asset may be suggested if it cannot be validated against apartment constraints.
- No slot override may bypass declared compatibility rules.
- No unapproved asset or finish may be surfaced as a normal v1 option.
