# Proposal: RFC Command/Runtime Alignment Wave 2

## Why

RFC 0003, RFC 0004, and RFC 0006 define detailed subsystem contracts for deterministic command execution, runtime identity/selection behavior, and migration-safe persistence. Existing OpenSpec coverage is directionally correct, but still leaves critical invariants and failure semantics too implicit.

This wave adds a deeper normative layer focused on deterministic document invariants, machine-readable validation errors, and runtime target-identity consistency so command, runtime, and persistence behavior remain coherent under stress.

## Impact

This change adds stricter requirements for:

- canonical document invariant enforcement and migration determinism,
- validation-error taxonomy and stable machine-readable rejection payloads,
- runtime target identity bridge consistency across selection, preview, apply, reload, and failure recovery.

## Out of scope

- introducing new product surfaces beyond v1 scope,
- replacing existing capability changes,
- implementing runtime/domain code directly in this change,
- changing assistant intent families or catalog scope.
