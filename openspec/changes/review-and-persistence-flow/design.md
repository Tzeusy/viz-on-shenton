# Design

## References

- RFC 0001: Canonical Apartment Document
- RFC 0002: Natural-Language Edit Planner and Apply Loop
- doctrine under `about/heart-and-soul/`

## Design summary

The system SHALL maintain a single apartment document as the source of truth. User intent may create a preview state, but only validated commands may transition the canonical document. Accepted commands are recorded in reversible history. Persistence stores the document and history together. Reload restores the same visible and interactive state. Failures surface through explicit recovery messaging rather than silent state loss.

## Main decisions

1. Preview is always separate from committed state.
2. Approval is explicit when edits are ambiguous or high-impact.
3. Undo and redo operate on canonical commands, not scene mutations.
4. Snapshots persist the document and history together.
5. Reload must reproduce the same stable entity identity and selection context.
6. Save and recovery failures must be visible to the user and preserve the last known good state.
