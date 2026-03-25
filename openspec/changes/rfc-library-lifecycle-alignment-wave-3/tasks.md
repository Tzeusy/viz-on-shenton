# Tasks

- [ ] Define catalog revision manifest schema (`catalogRevision`, approved/retired sets, compatibility-matrix refs, provenance).
- [ ] Define lifecycle-state transition policy (`draft`, `approved`, `retired`) and no-hard-delete rule for snapshot-referenced entries.
- [ ] Define release-gate checks for metadata completeness, ID integrity, compatibility integrity, and historical resolvability.
- [ ] Define retired-entry replay behavior and default suggestion-exclusion policy.
- [ ] Define explicit substitution/remap policy schema and review/provenance obligations.
- [ ] Define planner/UI parity checks for shared policy snapshot, deterministic ordering, and mismatch rejection semantics.
- [ ] Define machine-readable lifecycle/policy failure reason codes and user-facing recovery guidance obligations.
- [ ] Cross-check these contracts against RFC 0007, RFC 0011, and `about/heart-and-soul` trust constraints before acceptance.
