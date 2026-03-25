# Deployment

## Current state

Current deployment is local-first: `npm run dev` serves the frontend through Vite and the browser loads a canonical apartment fixture from `public/data/apartment.json`.

## V1 target

V1 should support two modes:

### Local development mode

- local Vite frontend host
- local apartment document fixtures and snapshots
- configurable planner adapter for local/mock/remote LLM backends
- deterministic fixture scenes for test and review

### Hosted review mode

- static frontend bundle
- API endpoint for planner calls and persisted apartment documents
- authenticated single-user or invite-only access
- asset registry storage and versioned apartment snapshots

## Non-goals for v1 deployment

- high-scale multi-tenant SaaS
- collaborative real-time editing
- complex offline sync beyond local snapshot persistence
