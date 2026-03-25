export type CatalogLifecycleState = 'draft' | 'approved' | 'retired';

export type CatalogReleaseGateReasonCode =
  | 'ERR_CATALOG_SCHEMA_INVALID'
  | 'ERR_CATALOG_ID_DUPLICATE'
  | 'ERR_CATALOG_COMPATIBILITY_INVALID'
  | 'ERR_CATALOG_HISTORY_UNRESOLVABLE'
  | 'ERR_CATALOG_TRANSITION_INVALID'
  | 'ERR_CATALOG_HARD_DELETE_FORBIDDEN'
  | 'ERR_CATALOG_ALREADY_PUBLISHED';

export interface CatalogReleaseGateReason {
  code: CatalogReleaseGateReasonCode;
  message: string;
  entryId?: string;
  field?: string;
}

export interface CatalogEntryDefinition {
  id: string;
  lifecycle: CatalogLifecycleState;
  compatibleEntryIds?: string[];
}

export interface CatalogRevisionProvenance {
  source: string;
  approvedBy: string;
}

export interface CatalogRevisionCandidate {
  revisionId: string;
  effectiveAtIso: string;
  compatibilityRevisionRefs: string[];
  entries: CatalogEntryDefinition[];
  historicalReferenceEntryIds: string[];
  provenance: CatalogRevisionProvenance;
}

export interface CatalogRevisionManifest {
  kind: 'catalogRevision';
  revisionId: string;
  effectiveAtIso: string;
  publishedAtIso: string;
  approvedEntryIds: readonly string[];
  retiredEntryIds: readonly string[];
  compatibilityRevisionRefs: readonly string[];
  entryLifecycleById: Readonly<Record<string, Exclude<CatalogLifecycleState, 'draft'>>>;
  provenance: Readonly<CatalogRevisionProvenance>;
}

export interface CatalogReleaseGateResult {
  ok: boolean;
  reasons: CatalogReleaseGateReason[];
}

export interface CatalogPublishResult {
  ok: true;
  manifest: CatalogRevisionManifest;
  reasons: [];
}

export interface CatalogPublishFailure {
  ok: false;
  reasons: CatalogReleaseGateReason[];
}

export type CatalogPublishAttemptResult = CatalogPublishResult | CatalogPublishFailure;

export interface CatalogPolicySnapshot {
  revisionId: string;
  approvedEntryIds: readonly string[];
  retiredEntryIds: readonly string[];
}

export interface CatalogCycleContext {
  boundSnapshot?: CatalogPolicySnapshot;
}

export interface CatalogLifecycleTransitionResult {
  ok: boolean;
  nextState?: CatalogLifecycleState;
  reasons: CatalogReleaseGateReason[];
}

export interface CatalogHardDeleteResult {
  ok: boolean;
  reasons: CatalogReleaseGateReason[];
}

const LIFECYCLE_TRANSITIONS = new Set<string>([
  'draft->draft',
  'draft->approved',
  'approved->approved',
  'approved->retired',
  'retired->retired'
]);

export function validateCatalogRevisionReleaseGates(candidate: CatalogRevisionCandidate | unknown): CatalogReleaseGateResult {
  const reasons: CatalogReleaseGateReason[] = [];
  const seenIds = new Set<string>();
  const lifecycleById = new Map<string, CatalogLifecycleState>();
  const candidateRecord = isRecord(candidate) ? candidate : undefined;
  const revisionId = typeof candidateRecord?.revisionId === 'string' ? candidateRecord.revisionId : '';
  const effectiveAtIso = typeof candidateRecord?.effectiveAtIso === 'string' ? candidateRecord.effectiveAtIso : '';
  const provenance = isRecord(candidateRecord?.provenance) ? candidateRecord.provenance : undefined;
  const provenanceSource = typeof provenance?.source === 'string' ? provenance.source : '';
  const provenanceApprovedBy = typeof provenance?.approvedBy === 'string' ? provenance.approvedBy : '';
  const compatibilityRevisionRefs = candidateRecord?.compatibilityRevisionRefs;
  const historicalReferenceEntryIds = candidateRecord?.historicalReferenceEntryIds;
  const entries = candidateRecord?.entries;

  if (!revisionId.trim()) {
    reasons.push({
      code: 'ERR_CATALOG_SCHEMA_INVALID',
      field: 'revisionId',
      message: 'revisionId must be a non-empty string'
    });
  }

  if (!isIsoInstant(effectiveAtIso)) {
    reasons.push({
      code: 'ERR_CATALOG_SCHEMA_INVALID',
      field: 'effectiveAtIso',
      message: 'effectiveAtIso must be a canonical ISO-8601 instant (Date.toISOString())'
    });
  }

  if (!provenanceSource.trim() || !provenanceApprovedBy.trim()) {
    reasons.push({
      code: 'ERR_CATALOG_SCHEMA_INVALID',
      field: 'provenance',
      message: 'provenance.source and provenance.approvedBy are required'
    });
  }

  if (
    !Array.isArray(compatibilityRevisionRefs) ||
    compatibilityRevisionRefs.some((value) => typeof value !== 'string' || !value.trim())
  ) {
    reasons.push({
      code: 'ERR_CATALOG_SCHEMA_INVALID',
      field: 'compatibilityRevisionRefs',
      message: 'compatibilityRevisionRefs must be an array of non-empty strings'
    });
  } else if (compatibilityRevisionRefs.length === 0) {
    reasons.push({
      code: 'ERR_CATALOG_COMPATIBILITY_INVALID',
      field: 'compatibilityRevisionRefs',
      message: 'compatibilityRevisionRefs must include at least one compatibility reference'
    });
  }

  if (!Array.isArray(entries)) {
    reasons.push({
      code: 'ERR_CATALOG_SCHEMA_INVALID',
      field: 'entries',
      message: 'entries must be an array'
    });
  }

  const normalizedEntries = Array.isArray(entries) ? entries : [];
  for (const entry of normalizedEntries) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || !entry.id.trim()) {
      reasons.push({
        code: 'ERR_CATALOG_SCHEMA_INVALID',
        field: 'entries.id',
        message: 'entry.id must be a non-empty string'
      });
      continue;
    }
    if (!isLifecycleState(entry.lifecycle)) {
      reasons.push({
        code: 'ERR_CATALOG_SCHEMA_INVALID',
        field: 'entries.lifecycle',
        entryId: entry.id,
        message: `entry.lifecycle must be one of: draft, approved, retired`
      });
      continue;
    }
    if (
      entry.compatibleEntryIds !== undefined &&
      (!Array.isArray(entry.compatibleEntryIds) ||
        entry.compatibleEntryIds.some((value) => typeof value !== 'string' || !value.trim()))
    ) {
      reasons.push({
        code: 'ERR_CATALOG_SCHEMA_INVALID',
        field: 'entries.compatibleEntryIds',
        entryId: entry.id,
        message: 'entry.compatibleEntryIds must be an array of non-empty strings when provided'
      });
      continue;
    }

    if (seenIds.has(entry.id)) {
      reasons.push({
        code: 'ERR_CATALOG_ID_DUPLICATE',
        entryId: entry.id,
        field: 'entries.id',
        message: `Duplicate catalog entry id "${entry.id}" detected`
      });
      continue;
    }

    seenIds.add(entry.id);
    lifecycleById.set(entry.id, entry.lifecycle);
  }

  for (const entry of normalizedEntries) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || !Array.isArray(entry.compatibleEntryIds)) {
      continue;
    }
    for (const compatibleEntryId of entry.compatibleEntryIds ?? []) {
      if (!seenIds.has(compatibleEntryId)) {
        reasons.push({
          code: 'ERR_CATALOG_COMPATIBILITY_INVALID',
          entryId: entry.id,
          message: `Entry "${entry.id}" references unknown compatible entry "${compatibleEntryId}"`
        });
      }
    }
  }

  if (
    !Array.isArray(historicalReferenceEntryIds) ||
    historicalReferenceEntryIds.some((value) => typeof value !== 'string' || !value.trim())
  ) {
    reasons.push({
      code: 'ERR_CATALOG_SCHEMA_INVALID',
      field: 'historicalReferenceEntryIds',
      message: 'historicalReferenceEntryIds must be an array of non-empty strings'
    });
  }

  const normalizedHistoricalReferenceEntryIds = Array.isArray(historicalReferenceEntryIds)
    ? (historicalReferenceEntryIds as string[])
    : [];
  for (const historicalEntryId of normalizedHistoricalReferenceEntryIds) {
    const lifecycle = lifecycleById.get(historicalEntryId);
    if (!lifecycle) {
      reasons.push({
        code: 'ERR_CATALOG_HISTORY_UNRESOLVABLE',
        entryId: historicalEntryId,
        message: `Historical reference "${historicalEntryId}" is unresolved in this revision`
      });
      continue;
    }

    if (lifecycle === 'draft') {
      reasons.push({
        code: 'ERR_CATALOG_HISTORY_UNRESOLVABLE',
        entryId: historicalEntryId,
        message: `Historical reference "${historicalEntryId}" cannot remain draft in a published revision`
      });
    }
  }

  return {
    ok: reasons.length === 0,
    reasons
  };
}

export function publishCatalogRevision(
  candidate: CatalogRevisionCandidate,
  options?: { alreadyPublished?: boolean; publishedAtIso?: string }
): CatalogPublishAttemptResult {
  const reasons: CatalogReleaseGateReason[] = [];

  if (options?.alreadyPublished) {
    reasons.push({
      code: 'ERR_CATALOG_ALREADY_PUBLISHED',
      message: `catalogRevision "${candidate.revisionId}" is immutable once published`
    });
  }

  const gateResult = validateCatalogRevisionReleaseGates(candidate);
  reasons.push(...gateResult.reasons);

  const publishedAtIso = options?.publishedAtIso ?? candidate.effectiveAtIso;
  if (!isIsoInstant(publishedAtIso)) {
    reasons.push({
      code: 'ERR_CATALOG_SCHEMA_INVALID',
      field: 'publishedAtIso',
      message: 'publishedAtIso must be a canonical ISO-8601 instant (Date.toISOString())'
    });
  }

  if (reasons.length > 0) {
    return {
      ok: false,
      reasons
    };
  }

  const approvedEntryIds = candidate.entries.filter((entry) => entry.lifecycle === 'approved').map((entry) => entry.id);
  const retiredEntryIds = candidate.entries.filter((entry) => entry.lifecycle === 'retired').map((entry) => entry.id);
  const entryLifecycleById = Object.fromEntries(
    candidate.entries
      .filter((entry) => entry.lifecycle !== 'draft')
      .map((entry) => [entry.id, entry.lifecycle] as const)
  ) as Record<string, 'approved' | 'retired'>;

  const manifest: CatalogRevisionManifest = deepFreeze({
    kind: 'catalogRevision',
    revisionId: candidate.revisionId,
    effectiveAtIso: candidate.effectiveAtIso,
    publishedAtIso,
    approvedEntryIds: [...approvedEntryIds].sort(),
    retiredEntryIds: [...retiredEntryIds].sort(),
    compatibilityRevisionRefs: [...candidate.compatibilityRevisionRefs].sort(),
    entryLifecycleById,
    provenance: {
      source: candidate.provenance.source,
      approvedBy: candidate.provenance.approvedBy
    }
  });

  return {
    ok: true,
    manifest,
    reasons: []
  };
}

export function validateLifecycleTransition(
  fromState: CatalogLifecycleState,
  toState: CatalogLifecycleState
): CatalogLifecycleTransitionResult {
  const transitionKey = `${fromState}->${toState}`;
  if (LIFECYCLE_TRANSITIONS.has(transitionKey)) {
    return {
      ok: true,
      nextState: toState,
      reasons: []
    };
  }

  return {
    ok: false,
    reasons: [
      {
        code: 'ERR_CATALOG_TRANSITION_INVALID',
        message: `Invalid catalog lifecycle transition "${transitionKey}"`
      }
    ]
  };
}

export function validateHardDeleteAllowed(entryId: string, snapshotReferenceCount: number): CatalogHardDeleteResult {
  if (!Number.isInteger(snapshotReferenceCount) || snapshotReferenceCount < 0) {
    return {
      ok: false,
      reasons: [
        {
          code: 'ERR_CATALOG_SCHEMA_INVALID',
          entryId,
          field: 'snapshotReferenceCount',
          message: 'snapshotReferenceCount must be a non-negative integer'
        }
      ]
    };
  }

  if (snapshotReferenceCount > 0) {
    return {
      ok: false,
      reasons: [
        {
          code: 'ERR_CATALOG_HARD_DELETE_FORBIDDEN',
          entryId,
          message: `Hard-delete forbidden for "${entryId}" because it is referenced by ${snapshotReferenceCount} snapshot(s)`
        }
      ]
    };
  }

  return {
    ok: true,
    reasons: []
  };
}

export function bindCatalogPolicySnapshotToCycle(
  latestManifest: CatalogRevisionManifest,
  cycleContext?: CatalogCycleContext
): CatalogPolicySnapshot {
  if (cycleContext?.boundSnapshot) {
    return cycleContext.boundSnapshot;
  }

  return deepFreeze({
    revisionId: latestManifest.revisionId,
    approvedEntryIds: [...latestManifest.approvedEntryIds],
    retiredEntryIds: [...latestManifest.retiredEntryIds]
  });
}

function isIsoInstant(value: string): boolean {
  if (!value) return false;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return false;
  return new Date(parsed).toISOString() === value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function isLifecycleState(value: unknown): value is CatalogLifecycleState {
  return value === 'draft' || value === 'approved' || value === 'retired';
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      const candidate = (value as Record<string, unknown>)[key];
      if (candidate && typeof candidate === 'object' && !Object.isFrozen(candidate)) {
        deepFreeze(candidate);
      }
    }
  }

  return value;
}
