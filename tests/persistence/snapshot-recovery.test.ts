import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import {
  CURRENT_SCHEMA_VERSION,
  LEGACY_SCHEMA_VERSION,
  validateApartmentDocument,
  type ApartmentDocument
} from '../../src/domain/apartment-document';
import {
  createSnapshotEnvelope,
  loadSnapshotWithRecovery,
  type SnapshotLoadResult
} from '../../src/persistence/snapshot-recovery';

function makeDocument(snapshotId: string): ApartmentDocument {
  const document = validateApartmentDocument(apartmentFixture);
  return {
    ...document,
    snapshot: {
      ...document.snapshot,
      snapshotId
    }
  };
}

describe('snapshot recovery', () => {
  it('loads a valid envelope and applies committed authority', () => {
    const committed = makeDocument('snapshot-committed');
    const envelope = createSnapshotEnvelope(committed);

    const result = loadSnapshotWithRecovery({
      envelope,
      lastKnownGood: null,
      now: () => '2026-03-25T02:00:00.000Z'
    });

    expect(result.status).toBe('loaded');
    expect(result.committed?.snapshot.snapshotId).toBe('snapshot-committed');
    expect(result.quarantine).toBeUndefined();
    expect(result.auditTrail).toEqual([
      {
        event: 'load_applied',
        atIso: '2026-03-25T02:00:00.000Z',
        snapshotId: 'snapshot-committed'
      }
    ]);
  });

  it('quarantines checksum mismatch and preserves last-known-good authority', () => {
    const lastKnownGood = makeDocument('snapshot-lkg');
    const badEnvelope = createSnapshotEnvelope(makeDocument('snapshot-corrupt'));
    const badPayload = badEnvelope.payload as ApartmentDocument;
    badEnvelope.payload = {
      ...badPayload,
      metadata: {
        ...badPayload.metadata,
        name: 'Corrupted payload'
      }
    };

    const result = loadSnapshotWithRecovery({
      envelope: badEnvelope,
      lastKnownGood,
      now: () => '2026-03-25T02:01:00.000Z'
    });

    expect(result.status).toBe('quarantined');
    expect(result.committed).toEqual(lastKnownGood);
    expect(result.quarantine).toMatchObject({
      snapshotIdentity: 'snapshot-corrupt',
      reasonCode: 'checksum_mismatch',
      detectedAtIso: '2026-03-25T02:01:00.000Z',
      recommendedAction: 'retry_from_last_known_good'
    });
  });

  it('quarantines incompatible schema snapshots before authority handoff', () => {
    const lastKnownGood = makeDocument('snapshot-lkg');
    const incompatibleEnvelope = createSnapshotEnvelope(makeDocument('snapshot-incompatible'));
    incompatibleEnvelope.apartmentSchemaVersion = '9.9.9';
    const payload = structuredClone(incompatibleEnvelope.payload) as ApartmentDocument;
    payload.schemaVersion = '9.9.9';
    incompatibleEnvelope.payload = payload;
    refreshEnvelopeIntegrityForTest(incompatibleEnvelope);

    const result = loadSnapshotWithRecovery({
      envelope: incompatibleEnvelope,
      lastKnownGood,
      now: () => '2026-03-25T02:02:00.000Z'
    });

    expect(result.status).toBe('quarantined');
    expect(result.committed).toEqual(lastKnownGood);
    expect(result.quarantine?.reasonCode).toBe('unsupported_schema');
  });

  it('accepts supported legacy schema envelopes and migrates payload before authority handoff', () => {
    const committed = makeDocument('snapshot-legacy');
    const envelope = createSnapshotEnvelope(committed);
    const payload = structuredClone(envelope.payload) as ApartmentDocument;
    payload.schemaVersion = LEGACY_SCHEMA_VERSION;
    envelope.apartmentSchemaVersion = LEGACY_SCHEMA_VERSION;
    envelope.payload = payload;
    refreshEnvelopeIntegrityForTest(envelope);

    const result = loadSnapshotWithRecovery({
      envelope,
      lastKnownGood: null,
      now: () => '2026-03-25T02:02:30.000Z'
    });

    expect(result.status).toBe('loaded');
    expect(result.committed?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(result.committed?.snapshot.snapshotId).toBe('viz-on-shenton-snapshot-migrated');
  });

  it('recovers deterministically from an explicit known-good source after quarantine', () => {
    const lastKnownGood = makeDocument('snapshot-lkg');
    const corruptEnvelope = createSnapshotEnvelope(makeDocument('snapshot-corrupt'));
    corruptEnvelope.integrity.payloadDigest = 'deadbeef';

    const recoveryEnvelope = createSnapshotEnvelope(makeDocument('snapshot-recovery-source'));

    const input = {
      envelope: corruptEnvelope,
      recoveryEnvelope,
      lastKnownGood,
      now: () => '2026-03-25T02:03:00.000Z'
    };

    const first = loadSnapshotWithRecovery(input);
    const second = loadSnapshotWithRecovery(input);

    expect(first).toEqual(second);
    expect(first.status).toBe('quarantined');
    expect(first.committed?.snapshot.snapshotId).toBe('snapshot-recovery-source');
    expectAuditContainsRecovery(first, 'snapshot-recovery-source');
  });
});

function expectAuditContainsRecovery(result: SnapshotLoadResult, recoveredSnapshotId: string) {
  expect(result.auditTrail).toContainEqual({
    event: 'recovered_from_known_good_source',
    atIso: '2026-03-25T02:03:00.000Z',
    snapshotId: recoveredSnapshotId
  });
}

function refreshEnvelopeIntegrityForTest(envelope: { integrity: { payloadDigest: string; payloadBytes: number }; payload: unknown }) {
  const canonicalPayload = JSON.stringify(sortKeysForTest(envelope.payload));
  envelope.integrity.payloadDigest = fnv1aHexForTest(canonicalPayload);
  envelope.integrity.payloadBytes = new TextEncoder().encode(canonicalPayload).length;
}

function sortKeysForTest(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortKeysForTest(item));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const sorted = Object.create(null) as Record<string, unknown>;
  for (const [key, nested] of entries) {
    sorted[key] = sortKeysForTest(nested);
  }
  return sorted;
}

function fnv1aHexForTest(input: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
