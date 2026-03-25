# Proposal: Canonical Document and Command Spine

## Why

The apartment editor needs one trustworthy state model and one trustworthy mutation path. Without that spine, the runtime, persistence layer, and LLM boundary will drift apart.

This change defines the canonical apartment document and deterministic command engine as first-class product capabilities rather than implementation details.

## Impact

This change governs how apartment state is represented, validated, versioned, and mutated.

## Out of scope

- conversational planning behavior
- renderer-specific presentation details
- multi-user synchronization
