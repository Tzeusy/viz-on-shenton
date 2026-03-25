# Data Flow

## Bootstrap path

1. Floorplan and reference media are ingested.
2. The shell is converted into a canonical apartment document.
3. The runtime loads the apartment document plus curated assets/materials.
4. The runtime builds the Three.js scene from document state.

## Editing path

1. User issues a request in chat or through direct manipulation context.
2. Context builder gathers selection, room, visible region, and relevant asset/material options.
3. Planner proposes structured commands.
4. Validator checks schema, constraints, and scope.
5. Accepted commands mutate the apartment document.
6. Runtime re-projects the new state and shows updated geometry/materials.
7. History is persisted for undo/redo and session reload.

## Critical trust boundaries

- Between raw user language and structured commands.
- Between proposed commands and validated/applied commands.
- Between canonical apartment state and derived render caches.

## Current gap

The current repo collapses bootstrap path and runtime path into one hand-authored file. That gap must be closed before LLM-driven editing is credible.
