# Proposal: Curated Asset and Material Library

## Why

The apartment editor now has a canonical document, a validated command layer, and a runtime that can render, select, and preview entities. What it still lacks is a governed interior library that makes those edits useful in practice.

This change defines the product contract for the curated furniture and material library that the planner, viewer, and future editing UI will use. It establishes the finite asset set, the metadata needed to search and filter it, the compatibility rules that keep edits valid, and the slot-override rules that keep material changes predictable.

## Impact

This change turns the library from an implied demo asset set into an explicit product surface.

It will:

- define the schema for curated furniture and material entries
- define the metadata needed for search, filtering, and ranking
- define compatibility rules between assets, rooms, slots, and finishes
- define slot override behavior for allowed entity/material customization
- define the user-facing constraints for v1 library use

## Out of scope

- arbitrary user-imported assets
- open marketplace ingestion
- procedural generation of new furniture geometry
- unrestricted material authoring
- multi-user library curation workflows
