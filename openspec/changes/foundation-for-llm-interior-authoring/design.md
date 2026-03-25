# Design

## References

- RFC 0001: Canonical Apartment Document
- RFC 0002: Natural-Language Edit Planner and Apply Loop
- doctrine under `about/heart-and-soul/`

## Design summary

The system is organized around a canonical apartment document. The runtime consumes that document. The planner will propose commands over that document. A deterministic executor will validate and apply commands. Persistence stores snapshots and history.

This foundational design has now been split into feature-specific OpenSpec changes so each major capability has a dedicated normative surface.

## Main decisions

1. Keep v1 single-apartment and curated.
2. Treat the current runtime as a document-driven projection layer, not an authority.
3. Keep validation deterministic and outside the LLM boundary.
4. Start with a constrained asset registry and constrained edit grammar.
5. Require review for ambiguous or high-risk changes.
