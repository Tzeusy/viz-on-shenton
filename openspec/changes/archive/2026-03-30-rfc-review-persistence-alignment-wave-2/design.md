# Design

## References

- RFC 0005: Review and Approval State Machine
- RFC 0006: Snapshot Persistence, Undo/Redo, and Recovery
- RFC 0001: Canonical Apartment Document
- RFC 0002: Natural-Language Edit Planner and Apply Loop
- `about/heart-and-soul/vision.md`
- `about/heart-and-soul/v1.md`

## Design summary

This wave is additive. It keeps the current capability map and introduces deeper normative contracts where review and persistence behavior must be deterministic, replay-safe, and trust-preserving.

The design focuses on three operational seams:

1. Review artifacts must carry explicit version lineage and supersession semantics.
2. Approval must be guarded by single-use tokens bound to immutable preview context.
3. Snapshot load path must enforce integrity checks, quarantine invalid inputs, and preserve last-known-good state.

## Main decisions

1. Treat review artifacts as versioned first-class state with explicit lifecycle transitions.
2. Require approval tokens to encode artifact identity, committed revision binding, and expiry semantics.
3. Reject stale or replayed approval attempts with structured reason codes.
4. Require integrity verification before any snapshot can become authoritative runtime state.
5. Quarantine invalid snapshots instead of best-effort partial restoration.
6. Preserve deterministic recovery path from the last-known-good committed snapshot.

## Contract mapping

- `specs/review-artifact-versioning/spec.md` defines review artifact lifecycle, version lineage, and supersession behavior.
- `specs/approval-token-staleness-guards/spec.md` defines approval token generation, binding, freshness checks, and replay prevention.
- `specs/persistence-integrity-and-quarantine/spec.md` defines load-time integrity gates, quarantine model, and recovery obligations.
