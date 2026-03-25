import { validateApartmentDocument, type ApartmentDocument } from '../domain/apartment-document';

const ENVELOPE_SCHEMA_VERSION = 'apartment-snapshot-envelope/v1';
// Corruption checksum only; not a cryptographic tamper-proof digest.
const INTEGRITY_ALGORITHM = 'fnv1a-32';

export type SnapshotLoadStatus = 'loaded' | 'quarantined';
export type SnapshotQuarantineReasonCode =
  | 'invalid_envelope'
  | 'unsupported_schema'
  | 'checksum_mismatch'
  | 'invalid_payload';
export type SnapshotRecoveryAction =
  | 'retry_from_last_known_good'
  | 'inspect_snapshot_payload'
  | 're-export_snapshot';

export interface SnapshotEnvelope {
  envelopeSchemaVersion: typeof ENVELOPE_SCHEMA_VERSION;
  apartmentSchemaVersion: string;
  snapshotId: string;
  parentSnapshotId?: string;
  capturedAtIso: string;
  integrity: {
    algorithm: typeof INTEGRITY_ALGORITHM;
    payloadDigest: string;
    payloadBytes: number;
  };
  payload: unknown;
}

export interface SnapshotQuarantineRecord {
  snapshotIdentity: string;
  reasonCode: SnapshotQuarantineReasonCode;
  detectedAtIso: string;
  recommendedAction: SnapshotRecoveryAction;
}

export type SnapshotAuditEvent =
  | {
      event: 'load_applied';
      atIso: string;
      snapshotId: string;
    }
  | {
      event: 'snapshot_quarantined';
      atIso: string;
      snapshotId: string;
      reasonCode: SnapshotQuarantineReasonCode;
    }
  | {
      event: 'recovered_from_known_good_source';
      atIso: string;
      snapshotId: string;
    }
  | {
      event: 'recovery_source_rejected';
      atIso: string;
      reasonCode: SnapshotQuarantineReasonCode;
    };

export interface SnapshotLoadResult {
  status: SnapshotLoadStatus;
  committed: ApartmentDocument | null;
  quarantine?: SnapshotQuarantineRecord;
  auditTrail: SnapshotAuditEvent[];
}

export interface SnapshotLoadInput {
  envelope: unknown;
  recoveryEnvelope?: unknown;
  lastKnownGood: ApartmentDocument | null;
  now?: () => string;
}

export function createSnapshotEnvelope(document: ApartmentDocument): SnapshotEnvelope {
  const payload = structuredClone(document) as ApartmentDocument;
  const canonicalPayload = stableStringify(payload);

  return {
    envelopeSchemaVersion: ENVELOPE_SCHEMA_VERSION,
    apartmentSchemaVersion: payload.schemaVersion,
    snapshotId: payload.snapshot.snapshotId,
    parentSnapshotId: payload.snapshot.parentSnapshotId,
    capturedAtIso: payload.snapshot.capturedAtIso,
    integrity: {
      algorithm: INTEGRITY_ALGORITHM,
      payloadDigest: fnv1aHex(canonicalPayload),
      payloadBytes: utf8ByteLength(canonicalPayload)
    },
    payload
  };
}

export function loadSnapshotWithRecovery(input: SnapshotLoadInput): SnapshotLoadResult {
  const now = input.now ?? defaultNowIso;
  const detectedAtIso = now();

  try {
    const loaded = validateEnvelopeForAuthority(input.envelope);
    return {
      status: 'loaded',
      committed: loaded.document,
      auditTrail: [
        {
          event: 'load_applied',
          atIso: detectedAtIso,
          snapshotId: loaded.envelope.snapshotId
        }
      ]
    };
  } catch (caught) {
    const failure = asLoadFailure(caught);
    const quarantine: SnapshotQuarantineRecord = {
      snapshotIdentity: failure.snapshotIdentity,
      reasonCode: failure.reasonCode,
      detectedAtIso,
      recommendedAction: recommendedActionForReason(failure.reasonCode)
    };

    const auditTrail: SnapshotAuditEvent[] = [
      {
        event: 'snapshot_quarantined',
        atIso: detectedAtIso,
        snapshotId: failure.snapshotIdentity,
        reasonCode: failure.reasonCode
      }
    ];

    let committed = input.lastKnownGood;
    if (typeof input.recoveryEnvelope !== 'undefined') {
      try {
        const recovered = validateEnvelopeForAuthority(input.recoveryEnvelope);
        committed = recovered.document;
        auditTrail.push({
          event: 'recovered_from_known_good_source',
          atIso: detectedAtIso,
          snapshotId: recovered.envelope.snapshotId
        });
      } catch (recoveryFailure) {
        auditTrail.push({
          event: 'recovery_source_rejected',
          atIso: detectedAtIso,
          reasonCode: asLoadFailure(recoveryFailure).reasonCode
        });
      }
    }

    return {
      status: 'quarantined',
      committed,
      quarantine,
      auditTrail
    };
  }
}

function validateEnvelopeForAuthority(envelope: unknown): { envelope: SnapshotEnvelope; document: ApartmentDocument } {
  const parsed = parseEnvelope(envelope);

  const payloadSchemaVersion = readPayloadSchemaVersion(parsed.payload);
  if (payloadSchemaVersion && payloadSchemaVersion !== parsed.apartmentSchemaVersion) {
    throw new SnapshotLoadFailure('invalid_envelope', parsed.snapshotId);
  }

  const canonicalPayload = stableStringify(parsed.payload);
  if (parsed.integrity.payloadDigest !== fnv1aHex(canonicalPayload)) {
    throw new SnapshotLoadFailure('checksum_mismatch', parsed.snapshotId);
  }
  if (parsed.integrity.payloadBytes !== utf8ByteLength(canonicalPayload)) {
    throw new SnapshotLoadFailure('checksum_mismatch', parsed.snapshotId);
  }

  try {
    const document = validateApartmentDocument(parsed.payload);
    return { envelope: parsed, document };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    if (message.startsWith('Unsupported schemaVersion')) {
      throw new SnapshotLoadFailure('unsupported_schema', parsed.snapshotId);
    }
    throw new SnapshotLoadFailure('invalid_payload', parsed.snapshotId);
  }
}

function parseEnvelope(envelope: unknown): SnapshotEnvelope {
  if (!envelope || typeof envelope !== 'object') {
    throw new SnapshotLoadFailure('invalid_envelope');
  }

  const candidate = envelope as {
    envelopeSchemaVersion?: unknown;
    apartmentSchemaVersion?: unknown;
    snapshotId?: unknown;
    parentSnapshotId?: unknown;
    capturedAtIso?: unknown;
    integrity?: unknown;
    payload?: unknown;
  };

  if (candidate.envelopeSchemaVersion !== ENVELOPE_SCHEMA_VERSION) {
    throw new SnapshotLoadFailure('unsupported_schema', asSnapshotId(candidate.snapshotId));
  }
  if (typeof candidate.apartmentSchemaVersion !== 'string' || !candidate.apartmentSchemaVersion.length) {
    throw new SnapshotLoadFailure('invalid_envelope', asSnapshotId(candidate.snapshotId));
  }
  if (typeof candidate.snapshotId !== 'string' || !candidate.snapshotId.length) {
    throw new SnapshotLoadFailure('invalid_envelope');
  }
  if (typeof candidate.capturedAtIso !== 'string' || !candidate.capturedAtIso.length) {
    throw new SnapshotLoadFailure('invalid_envelope', candidate.snapshotId);
  }
  if (typeof candidate.parentSnapshotId !== 'undefined' && typeof candidate.parentSnapshotId !== 'string') {
    throw new SnapshotLoadFailure('invalid_envelope', candidate.snapshotId);
  }

  if (!candidate.integrity || typeof candidate.integrity !== 'object') {
    throw new SnapshotLoadFailure('invalid_envelope', candidate.snapshotId);
  }
  const integrity = candidate.integrity as {
    algorithm?: unknown;
    payloadDigest?: unknown;
    payloadBytes?: unknown;
  };

  if (integrity.algorithm !== INTEGRITY_ALGORITHM) {
    throw new SnapshotLoadFailure('invalid_envelope', candidate.snapshotId);
  }
  if (typeof integrity.payloadDigest !== 'string' || !integrity.payloadDigest.length) {
    throw new SnapshotLoadFailure('invalid_envelope', candidate.snapshotId);
  }
  if (!Number.isFinite(integrity.payloadBytes)) {
    throw new SnapshotLoadFailure('invalid_envelope', candidate.snapshotId);
  }
  if (typeof candidate.payload === 'undefined') {
    throw new SnapshotLoadFailure('invalid_envelope', candidate.snapshotId);
  }

  return {
    envelopeSchemaVersion: ENVELOPE_SCHEMA_VERSION,
    apartmentSchemaVersion: candidate.apartmentSchemaVersion,
    snapshotId: candidate.snapshotId,
    parentSnapshotId: candidate.parentSnapshotId,
    capturedAtIso: candidate.capturedAtIso,
    integrity: {
      algorithm: INTEGRITY_ALGORITHM,
      payloadDigest: integrity.payloadDigest,
      payloadBytes: integrity.payloadBytes as number
    },
    payload: candidate.payload
  };
}

function asSnapshotId(value: unknown): string {
  return typeof value === 'string' && value.length > 0 ? value : '<unknown-snapshot>';
}

function readPayloadSchemaVersion(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }
  const schemaVersion = (payload as { schemaVersion?: unknown }).schemaVersion;
  return typeof schemaVersion === 'string' ? schemaVersion : undefined;
}

function recommendedActionForReason(reasonCode: SnapshotQuarantineReasonCode): SnapshotRecoveryAction {
  switch (reasonCode) {
    case 'checksum_mismatch':
      return 'retry_from_last_known_good';
    case 'invalid_payload':
      return 'inspect_snapshot_payload';
    case 'unsupported_schema':
    case 'invalid_envelope':
    default:
      return 're-export_snapshot';
  }
}

class SnapshotLoadFailure extends Error {
  readonly reasonCode: SnapshotQuarantineReasonCode;
  readonly snapshotIdentity: string;

  constructor(reasonCode: SnapshotQuarantineReasonCode, snapshotIdentity = '<unknown-snapshot>') {
    super(reasonCode);
    this.name = 'SnapshotLoadFailure';
    this.reasonCode = reasonCode;
    this.snapshotIdentity = snapshotIdentity;
  }
}

function asLoadFailure(error: unknown): SnapshotLoadFailure {
  if (error instanceof SnapshotLoadFailure) {
    return error;
  }
  return new SnapshotLoadFailure('invalid_payload');
}

function defaultNowIso(): string {
  return new Date().toISOString();
}

function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortKeys(item));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }

  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const sorted = Object.create(null) as Record<string, unknown>;
  for (const [key, nested] of entries) {
    sorted[key] = sortKeys(nested);
  }
  return sorted;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function utf8ByteLength(input: string): number {
  return new TextEncoder().encode(input).length;
}
