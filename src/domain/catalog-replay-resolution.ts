export type CatalogEntryKind = 'asset' | 'material';

export interface CatalogLifecycleManifest {
  catalogRevision: string;
  approvedEntryIds: string[];
  retiredEntryIds: string[];
}

export type SubstitutionVisibilityImpact = 'none' | 'visible';

export interface CatalogSubstitutionRule {
  id: string;
  kind: CatalogEntryKind;
  sourceEntryId: string;
  targetEntryId: string;
  visibilityImpact: SubstitutionVisibilityImpact;
}

export interface CatalogSubstitutionPolicy {
  policyRevision: string;
  rules: CatalogSubstitutionRule[];
}

export type SubstitutionOutcomeState = 'applied' | 'review_required';

export interface SubstitutionProvenanceRecord {
  sourceEntryId: string;
  targetEntryId: string;
  policyRevision: string;
  ruleId: string;
  outcomeState: SubstitutionOutcomeState;
}

export interface ResolvedCatalogReference {
  status: 'resolved';
  resolvedEntryId: string;
  catalogRevision: string;
  substitution: SubstitutionProvenanceRecord | null;
}

export interface ReviewRequiredCatalogReference {
  status: 'requires_review';
  resolvedEntryId: string;
  catalogRevision: string;
  reason: string;
  substitution: SubstitutionProvenanceRecord;
}

export interface UnresolvedCatalogReference {
  status: 'unresolved';
  unresolvedEntryId: string;
  catalogRevision: string;
  reason: string;
}

export type CatalogReferenceResolution =
  | ResolvedCatalogReference
  | ReviewRequiredCatalogReference
  | UnresolvedCatalogReference;

export interface ResolveCatalogReferenceInput {
  kind: CatalogEntryKind;
  entryId: string;
  lifecycleManifest: CatalogLifecycleManifest;
  substitutionPolicy?: CatalogSubstitutionPolicy;
}

export function resolveCatalogReferenceForReplay(input: ResolveCatalogReferenceInput): CatalogReferenceResolution {
  const { entryId, kind, lifecycleManifest, substitutionPolicy } = input;
  const availableEntryIds = new Set([
    ...lifecycleManifest.approvedEntryIds,
    ...lifecycleManifest.retiredEntryIds
  ]);

  if (availableEntryIds.has(entryId)) {
    return {
      status: 'resolved',
      resolvedEntryId: entryId,
      catalogRevision: lifecycleManifest.catalogRevision,
      substitution: null
    };
  }

  const matchingRules = substitutionPolicy?.rules.filter((rule) =>
    rule.kind === kind && rule.sourceEntryId === entryId
  ) ?? [];

  if (matchingRules.length === 0) {
    return {
      status: 'unresolved',
      unresolvedEntryId: entryId,
      catalogRevision: lifecycleManifest.catalogRevision,
      reason: `No replay-safe resolution for ${kind} ${entryId}; explicit substitution policy rule is required`
    };
  }

  if (matchingRules.length > 1) {
    return {
      status: 'unresolved',
      unresolvedEntryId: entryId,
      catalogRevision: lifecycleManifest.catalogRevision,
      reason: `Ambiguous substitution policy for ${kind} ${entryId}; exactly one rule is required`
    };
  }

  const [rule] = matchingRules;
  if (!availableEntryIds.has(rule.targetEntryId)) {
    return {
      status: 'unresolved',
      unresolvedEntryId: entryId,
      catalogRevision: lifecycleManifest.catalogRevision,
      reason: `Substitution target ${rule.targetEntryId} is unavailable in catalog revision ${lifecycleManifest.catalogRevision}`
    };
  }

  if (!substitutionPolicy || !substitutionPolicy.policyRevision) {
    return {
      status: 'unresolved',
      unresolvedEntryId: entryId,
      catalogRevision: lifecycleManifest.catalogRevision,
      reason: `Substitution policy for ${kind} ${entryId} is missing or invalid; a valid policyRevision is required`
    };
  }

  const substitution: SubstitutionProvenanceRecord = {
    sourceEntryId: rule.sourceEntryId,
    targetEntryId: rule.targetEntryId,
    policyRevision: substitutionPolicy.policyRevision,
    ruleId: rule.id,
    outcomeState: rule.visibilityImpact === 'visible' ? 'review_required' : 'applied'
  };

  if (substitution.outcomeState === 'review_required') {
    return {
      status: 'requires_review',
      resolvedEntryId: rule.targetEntryId,
      catalogRevision: lifecycleManifest.catalogRevision,
      reason: `Substitution for ${kind} ${entryId} changes visible design state and requires review approval before commit`,
      substitution
    };
  }

  return {
    status: 'resolved',
    resolvedEntryId: rule.targetEntryId,
    catalogRevision: lifecycleManifest.catalogRevision,
    substitution
  };
}
