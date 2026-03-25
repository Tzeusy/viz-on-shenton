# Vision

## Thesis

This product is a browser-based apartment design portal that lets one resident iteratively shape a faithful 3D model of a real home by talking to it in natural language. The LLM is not the product. The product is a reliable spatial editing system that uses an LLM as a planner and translator between human intent and validated scene changes.

The system exists to collapse the gap between “I know how I want the room to feel” and “I can see the updated apartment in 3D right now.” A user should be able to say things like “put a blue two-seat sofa against this wall,” “rotate the dining table 90 degrees,” or “swap the floor finish in the study,” then preview the change, accept it, undo it, and keep refining.

## What This Is Not

- It is not a free-form text-to-3D generator with no spatial discipline.
- It is not a BIM/CAD replacement for construction documentation.
- It is not a marketplace-first furniture catalog product in v1.
- It is not a multiplayer collaboration tool in v1.
- It is not a photoreal rendering farm in v1.

## Non-negotiable rules

1. The canonical apartment document is the source of truth. The renderer is a projection of that document, not an authority.
2. The LLM never mutates rendering code or scene meshes directly. It emits structured edit intents that must be validated before apply.
3. Every editable entity must have a stable ID, typed schema, provenance, and reversible change history.
4. Spatial edits must respect apartment constraints: room boundaries, door clearance, collisions, circulation, and anchor relationships.
5. User trust beats model fluency. The system must show what it plans to change, what it changed, and why a request was rejected.
6. Visual fidelity matters, but editability and consistency matter more than photoreal polish in v1.
7. The product is single-apartment and single-primary-user first. Generalization comes after the authoring loop is reliable.

## Success criteria

A successful v1 lets a user:

- load one apartment model derived from the real floorplan,
- navigate it in 3D,
- issue natural-language edit commands for layout, furniture, and finishes,
- see a validated diff before apply when risk is non-trivial,
- undo and redo changes safely,
- persist and reopen design states,
- trust that the resulting scene stays spatially coherent.

## Failure conditions

The product is failing if:

- the scene can only be edited by patching hardcoded geometry,
- the LLM can create invalid or untraceable state,
- the user cannot tell what changed,
- the 3D preview drifts from the saved apartment document,
- each new editing feature requires bespoke one-off logic instead of extending a stable edit protocol.
