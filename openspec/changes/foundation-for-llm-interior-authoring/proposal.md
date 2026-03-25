# Proposal: Foundation for LLM Interior Authoring

## Why

The repository already proves that one apartment can be turned into a navigable Three.js walkthrough. It does not yet prove the desired product: issuing natural-language interior-design edits and seeing safe, persistent, validated 3D changes.

This change establishes the minimum product spine needed to deliver that result:

- canonical apartment state
- deterministic edit commands
- document-driven viewer runtime
- LLM planning boundary
- reversible history

## Impact

This is a foundational change. It will redirect the codebase away from hardcoded scene assembly and toward state-driven authoring.

## Status note

This change remains useful as the original foundation record, but the normative v1 product surface is now decomposed into dedicated capability changes under:

- `v1-apartment-authoring-program`
- `canonical-document-and-command-spine`
- `editor-runtime-and-selection`
- `curated-asset-and-material-library`
- `review-and-persistence-flow`
- `natural-language-edit-assistant`

Future feature-level specification work should extend those changes instead of expanding this umbrella document.

## Out of scope

- structural wall editing
- arbitrary prompt-to-mesh generation
- multi-user collaboration
- photoreal rendering work beyond what is needed for believable previews
