# Design

## References

- RFC 0001: Canonical Apartment Document
- RFC 0002: Natural-Language Edit Planner and Apply Loop
- `about/heart-and-soul/vision.md`
- `about/heart-and-soul/v1.md`

## Design summary

The editor runtime is a projection layer over canonical state with a small amount of ephemeral UI state: camera pose, current selection, and staged preview.

Committed state comes only from the apartment document. Preview state comes only from validated or at least parsable proposed commands. Selection exists to ground deictic follow-up instructions and direct manipulation. Navigation exists to let the user inspect the apartment credibly before approving edits.

## Main decisions

1. Keep renderer authority read-only with respect to committed apartment state.
2. Distinguish committed objects from preview objects visually and structurally.
3. Treat selection context as product data, not just UI affordance.
4. Keep navigation and editing coexisting in one runtime instead of separate modes in v1.
5. Favor deterministic geometry proxies over premature photoreal fidelity for editable objects.
