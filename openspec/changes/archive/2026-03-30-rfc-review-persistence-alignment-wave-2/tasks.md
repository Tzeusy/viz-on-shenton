# Tasks

- [ ] Define review artifact schema with explicit lineage fields (`reviewId`, `planId`, `planVersion`, `baseDocumentRevision`).
- [ ] Define artifact supersession and stale invalidation behavior after committed-state drift.
- [ ] Define approval-token schema, issuance rules, expiry policy, and single-use guarantees.
- [ ] Define apply-time freshness checks and structured stale/replay rejection codes.
- [ ] Define snapshot integrity manifest requirements (schema/version/checksum metadata).
- [ ] Define load-time quarantine behavior for corrupt/incompatible snapshots.
- [ ] Define last-known-good recovery guarantees and required audit events.
- [ ] Cross-check these specs against RFC 0005 and RFC 0006 source language before acceptance.
