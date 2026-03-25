# Structural Philosophy

## Core stance

The product should be built as an authoring system with a rendering front-end, not as a rendering demo with an AI bolt-on.

The right architecture has five durable layers:

1. Apartment document: typed JSON-like state for spaces, surfaces, openings, furniture instances, materials, constraints, and metadata.
2. Edit protocol: validated commands that add, move, replace, recolor, or remove entities in the apartment document.
3. Planning loop: LLM-driven intent parsing that proposes one or more commands and rationale, but does not apply them unilaterally.
4. Runtime projection: a viewer/editor runtime that maps apartment state to Three.js scene objects, selection affordances, and navigation.
5. Persistence and evaluation: save/load, event log, test fixtures, and acceptance checks that keep behavior honest.

## Architectural implications

- Apartment state lives in `public/data/apartment.json` today and should move behind a proper persistence layer later, but it remains the only authority.
- The runtime consumes the apartment document and derives scene geometry from it.
- The LLM boundary is text in, structured command plan out.
- The command executor and validator should be deterministic and testable without a browser.
- Asset metadata must be resolvable without reaching into renderer internals.

## Anti-patterns

- Letting prompts or tool calls mutate runtime meshes or source files directly.
- Reintroducing hardcoded apartment geometry as the source of truth.
- Coupling user intent resolution to renderer object names.
- Shipping “magic success” where failed or partial edits still appear committed.
- Adding high-fidelity polish before command validation and edit history exist.
