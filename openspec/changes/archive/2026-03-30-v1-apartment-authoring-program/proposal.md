# Proposal: V1 Apartment Authoring Program

## Why

The doctrine and RFCs now clearly define the product: a trustworthy apartment editor that uses an LLM as a planner over deterministic spatial state. The existing umbrella change established the foundation, but it is too broad to serve as the full product specification surface.

This program change defines the complete set of v1 capability changes that together describe what the application should support:

- canonical apartment document and command spine
- editor runtime, navigation, and selection
- curated asset and material library
- review, apply, undo, and snapshot persistence
- natural-language planning and conversational edit assistance

## Impact

This is a program-level umbrella change. It does not add implementation by itself. It creates a traceable feature map so every meaningful user-facing capability in v1 has its own normative OpenSpec change.

## Included feature changes

- `canonical-document-and-command-spine`
- `editor-runtime-and-selection`
- `curated-asset-and-material-library`
- `review-and-persistence-flow`
- `natural-language-edit-assistant`

## Out of scope

- structural wall editing
- arbitrary prompt-to-mesh generation
- multi-user collaboration
- mobile-first authoring UX
- photoreal rendering beyond believable previews
