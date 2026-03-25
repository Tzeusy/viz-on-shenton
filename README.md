# Viz on Shenton Rig

Fresh document-driven foundation for an apartment visualization and future natural-language interior editing workflow.

## Current baseline

- Vite + TypeScript + Three.js frontend
- canonical apartment fixture at `public/data/apartment.json`
- deterministic command engine for add/move/recolor/remove/undo at `src/domain/apartment-commands.ts`
- 3D shell and entity renderer driven by apartment document state
- click selection, highlight, preview/apply, undo, and recenter controls in the runtime HUD
- room overlays and waypoint markers
- pure domain and scene tests via Vitest

## Run locally

```bash
npm install
npm run dev
```

Open the local Vite URL shown in the terminal.

## Source of truth

- apartment document: `public/data/apartment.json`
- doctrine and direction: `about/`
- capability specs: `openspec/`

## Intentionally not built yet

- natural-language planner/apply loop
- persisted design history beyond in-document undo history
- document-driven furniture/material editing UI
