# Proposal: Review and Persistence Flow

## Why

The editor now has a canonical apartment document, deterministic commands, and a runtime that can select and preview entities. The missing product spine is the trust loop around that state: preview, approval, undo/redo, snapshot persistence, reload behavior, and failure recovery.

This change defines the minimal v1 contract for that loop. It makes edit outcomes visible before commit, keeps accepted edits reversible, and ensures the apartment can be saved, reopened, and recovered without losing identity or user trust.

## Impact

This change turns the editor from a live prototype into a recoverable authoring surface. It creates the operational contract that future planner work will rely on.

## Out of scope

- natural-language planner improvements beyond review/apply integration
- multi-user collaboration or remote presence
- structural remodeling or wall editing
- arbitrary scene history beyond the canonical apartment document and command log
