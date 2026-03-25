# Components

## Current repository state

The current codebase contains five active components:

- Vite frontend shell: `index.html` + `src/main.ts`
- domain schema and validation: `src/domain/apartment-document.ts`
- pure geometry derivation: `src/scene/apartment-geometry.ts`
- Three.js runtime projection: `src/app/create-viewer-app.ts` + `src/scene/build-scene.ts`
- canonical apartment fixture: `public/data/apartment.json`

This is the correct foundation for future editing work because the apartment document, not the renderer, is now authoritative.

## Target v1 component map

### 1. Apartment document store

Owns the canonical apartment JSON document, snapshots, and command history.

### 2. Constraint and validation engine

Owns placement rules, collision checks, clearance checks, allowed-asset checks, and unsupported-action rejection.

### 3. Edit planner service

Owns prompt assembly, target resolution, command proposal, and explanation text behind a structured interface.

### 4. Viewer/editor runtime

Owns navigation, selection, highlighting, previews, diff display, and projection of apartment document state into Three.js meshes.

### 5. Asset registry

Owns approved furniture assets, finish swatches, thumbnails, dimensions, and semantic tags.

## Boundary rules

- The planner never writes apartment state directly.
- The runtime never owns canonical state.
- Tests should target pure domain and geometry modules before browser glue.
- Asset metadata must exist before the planner can reliably reference an object.
