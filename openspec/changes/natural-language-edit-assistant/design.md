# Design

## References

- RFC 0001: Canonical Apartment Document
- RFC 0002: Natural-Language Edit Planner and Apply Loop
- doctrine under `about/heart-and-soul/`

## Design summary

The assistant is a constrained interpreter between user language and apartment document changes. It does not invent authority. It packages runtime context, resolves intent, classifies ambiguity, proposes structured command plans, and explains outcomes.

The architecture has six contracts:

1. Planner input building gathers only the context needed for edit planning.
2. Intent resolution maps language to bounded edit intents or rejection.
3. Ambiguity handling routes uncertain requests to clarification or review.
4. Structured command plans carry deterministic commands, rationale, and risk signals.
5. Provenance records what was asked, what was inferred, and what happened.
6. Conversational responses stay concise, explicit, and truthful about state.

## Main decisions

1. Keep the assistant single-user and apartment-specific in v1.
2. Use the canonical apartment document, selection context, and allowed asset/material metadata as the only planning substrate.
3. Require deterministic validation before any plan can be applied.
4. Separate plan generation from plan execution.
5. Reject unsupported behaviors explicitly instead of silently degrading into generic generation.
6. Preserve user trust by making ambiguity visible instead of pretending certainty.
