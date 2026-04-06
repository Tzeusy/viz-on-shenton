# Proposal: Natural-Language Edit Assistant

## Why

The apartment editor now has a canonical document, deterministic commands, and a runtime that can preview and apply bounded edits. The missing product layer is the natural-language assistant that turns requests like "put a sofa here" or "make that sofa blue" into reviewable, validated apartment commands.

This change defines the assistant boundary as a planning and explanation layer, not a generative scene authoring system. It should help a single user move from intent to edit with enough structure to stay safe, reversible, and understandable.

## Impact

This change introduces the assistant-facing contract for:

- planner input assembly
- intent resolution
- ambiguity handling
- structured command plans
- provenance capture
- conversational response behavior

## Out of scope

- direct mesh mutation by the assistant
- free-form prompt-to-mesh generation
- structural wall editing
- multi-user collaboration
- automatic apply for unsupported or ambiguous requests
- unsafe or unvalidated scene changes
