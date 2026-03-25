# Proposal: Editor Runtime and Selection

## Why

The product is not only a data model. It must let a user navigate the apartment, inspect it spatially, select targets, and preview edits safely in 3D.

This change defines the viewer/editor runtime as a first-class feature set: document-driven rendering, navigation, target selection, and editor-state presentation.

## Impact

This change governs how canonical state becomes a navigable and editable 3D experience.

## Out of scope

- planner behavior
- persistence mechanics beyond consuming committed and preview state
- photoreal rendering work beyond believable v1 previews
