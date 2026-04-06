# Design

## References

- RFC 0001: Canonical Apartment Document
- `about/heart-and-soul/vision.md`
- `about/heart-and-soul/v1.md`

## Design summary

The document and command spine is the product's center of gravity.

The apartment document stores shell, spaces, surfaces, assets, entities, constraints, history, and metadata in a serialization-safe form. The command engine is the only write path. Commands are deterministic, validated, reversible, attributable, and replayable.

The runtime, planner, and persistence systems are consumers of this spine. They do not get independent mutation rights.

## Main decisions

1. Keep one canonical JSON-shaped document for v1.
2. Keep all edits command-based, never freeform state patching.
3. Separate validation from planning and presentation.
4. Require stable identifiers for every editable object and supporting catalog item.
5. Version the document schema explicitly so migrations stay tractable.
