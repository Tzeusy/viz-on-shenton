import {
  validateApartmentDocument,
  type ApartmentDocument,
  type ApartmentHistoryEntry
} from '../domain/apartment-document';
import {
  resolveCatalogReferenceForReplay,
  type CatalogEntryKind,
  type CatalogLifecycleManifest,
  type CatalogSubstitutionPolicy,
  type SubstitutionProvenanceRecord
} from '../domain/catalog-replay-resolution';

export interface CatalogReplayGovernanceOptions {
  lifecycleManifest: CatalogLifecycleManifest;
  substitutionPolicy?: CatalogSubstitutionPolicy;
  recordedAtIso?: string;
}

export interface CatalogReplayGovernanceDiagnostic {
  code: 'CATALOG_REPLAY_UNRESOLVED' | 'CATALOG_REPLAY_REVIEW_REQUIRED';
  kind: CatalogEntryKind;
  entryId: string;
  catalogRevision: string;
  reason: string;
  substitution?: SubstitutionProvenanceRecord;
}

export type CatalogReplayGovernanceResult =
  | {
      status: 'ok';
      document: ApartmentDocument;
      diagnostics: [];
    }
  | {
      status: 'unresolved';
      document: ApartmentDocument;
      diagnostics: CatalogReplayGovernanceDiagnostic[];
    }
  | {
      status: 'requires_review';
      document: ApartmentDocument;
      diagnostics: CatalogReplayGovernanceDiagnostic[];
    };

export function applyCatalogReplayGovernance(
  document: ApartmentDocument,
  options: CatalogReplayGovernanceOptions
): CatalogReplayGovernanceResult {
  const nextDocument = structuredClone(document) as ApartmentDocument;
  const recordedAtIso = options.recordedAtIso ?? new Date().toISOString();
  const diagnostics: CatalogReplayGovernanceDiagnostic[] = [];
  const appliedSubstitutions: SubstitutionProvenanceRecord[] = [];
  const reviewSubstitutions: SubstitutionProvenanceRecord[] = [];

  const resolveReference = (
    kind: CatalogEntryKind,
    entryId: string,
    onResolved: (resolvedEntryId: string) => void
  ) => {
    const resolution = resolveCatalogReferenceForReplay({
      kind,
      entryId,
      lifecycleManifest: options.lifecycleManifest,
      substitutionPolicy: options.substitutionPolicy
    });

    if (resolution.status === 'unresolved') {
      diagnostics.push({
        code: 'CATALOG_REPLAY_UNRESOLVED',
        kind,
        entryId,
        catalogRevision: resolution.catalogRevision,
        reason: resolution.reason
      });
      return;
    }

    if (resolution.status === 'requires_review') {
      reviewSubstitutions.push(resolution.substitution);
      diagnostics.push({
        code: 'CATALOG_REPLAY_REVIEW_REQUIRED',
        kind,
        entryId,
        catalogRevision: resolution.catalogRevision,
        reason: resolution.reason,
        substitution: resolution.substitution
      });
      return;
    }

    onResolved(resolution.resolvedEntryId);
    if (resolution.substitution) {
      appliedSubstitutions.push(resolution.substitution);
    }
  };

  for (const entity of nextDocument.entities) {
    resolveReference('asset', entity.assetId, (resolvedEntryId) => {
      entity.assetId = resolvedEntryId;
    });

    for (const override of entity.materialOverrides) {
      if (!override.materialId) continue;
      resolveReference('material', override.materialId, (resolvedEntryId) => {
        override.materialId = resolvedEntryId;
      });
    }
  }

  for (const surface of nextDocument.surfaces) {
    for (const finishState of surface.finishState) {
      if (!finishState.materialId) continue;
      resolveReference('material', finishState.materialId, (resolvedEntryId) => {
        finishState.materialId = resolvedEntryId;
      });
    }
  }

  if (diagnostics.some((diagnostic) => diagnostic.code === 'CATALOG_REPLAY_UNRESOLVED')) {
    return {
      status: 'unresolved',
      document: structuredClone(document) as ApartmentDocument,
      diagnostics
    };
  }

  if (reviewSubstitutions.length > 0) {
    appendHistoryEntry(
      nextDocument,
      createReplayHistoryEntry(
        'catalog_replay_substitution_review_required',
        reviewSubstitutions,
        'staged',
        recordedAtIso
      )
    );
    return {
      status: 'requires_review',
      document: validateApartmentDocument(nextDocument),
      diagnostics
    };
  }

  if (appliedSubstitutions.length > 0) {
    appendHistoryEntry(
      nextDocument,
      createReplayHistoryEntry(
        'catalog_replay_substitution_apply',
        appliedSubstitutions,
        'accepted',
        recordedAtIso
      )
    );
  }

  return {
    status: 'ok',
    document: validateApartmentDocument(nextDocument),
    diagnostics: []
  };
}

function appendHistoryEntry(document: ApartmentDocument, entry: ApartmentHistoryEntry) {
  document.history = [...(document.history ?? []), entry];
}

function createReplayHistoryEntry(
  type: 'catalog_replay_substitution_apply' | 'catalog_replay_substitution_review_required',
  substitutions: SubstitutionProvenanceRecord[],
  status: ApartmentHistoryEntry['outcome']['status'],
  recordedAtIso: string
): ApartmentHistoryEntry {
  const commandPayload = substitutions.map((substitution) => ({
    sourceEntryId: substitution.sourceEntryId,
    targetEntryId: substitution.targetEntryId,
    policyRevision: substitution.policyRevision,
    ruleId: substitution.ruleId,
    outcomeState: substitution.outcomeState
  }));

  return {
    command: {
      type,
      substitutions: commandPayload
    },
    inverse: {
      type: 'catalog_replay_substitution_noop'
    },
    recordedAtIso,
    provenance: {
      actor: 'system',
      structuredPlanSummary: 'Catalog replay substitution governance'
    },
    outcome: {
      status
    }
  };
}
