import { describe, expect, it } from 'vitest';
import {
  resolveCatalogReferenceForReplay,
  type CatalogLifecycleManifest,
  type CatalogSubstitutionPolicy
} from '../../src/domain/catalog-replay-resolution';

const MANIFEST: CatalogLifecycleManifest = {
  catalogRevision: 'catalog-r42',
  approvedEntryIds: ['asset-sofa-v2', 'material-oak-v2'],
  retiredEntryIds: ['asset-sofa-v1', 'material-oak-v1']
};

describe('resolveCatalogReferenceForReplay', () => {
  it('keeps retired entries replay-resolvable without substitution drift', () => {
    const result = resolveCatalogReferenceForReplay({
      kind: 'asset',
      entryId: 'asset-sofa-v1',
      lifecycleManifest: MANIFEST
    });

    expect(result.status).toBe('resolved');
    if (result.status !== 'resolved') throw new Error('Expected resolved result');
    expect(result.resolvedEntryId).toBe('asset-sofa-v1');
    expect(result.substitution).toBeNull();
  });

  it('returns explicit unresolved failure when replay reference cannot be resolved', () => {
    const result = resolveCatalogReferenceForReplay({
      kind: 'asset',
      entryId: 'asset-missing',
      lifecycleManifest: MANIFEST
    });

    expect(result.status).toBe('unresolved');
    if (result.status !== 'unresolved') throw new Error('Expected unresolved result');
    expect(result.reason).toContain('explicit substitution policy rule is required');
  });

  it('applies substitution only from explicit policy data and records provenance', () => {
    const policy: CatalogSubstitutionPolicy = {
      policyRevision: 'policy-r7',
      rules: [
        {
          id: 'rule-asset-sofa-v0-to-v2',
          kind: 'asset',
          sourceEntryId: 'asset-sofa-v0',
          targetEntryId: 'asset-sofa-v2',
          visibilityImpact: 'none'
        }
      ]
    };

    const result = resolveCatalogReferenceForReplay({
      kind: 'asset',
      entryId: 'asset-sofa-v0',
      lifecycleManifest: MANIFEST,
      substitutionPolicy: policy
    });

    expect(result.status).toBe('resolved');
    if (result.status !== 'resolved') throw new Error('Expected resolved result');
    expect(result.resolvedEntryId).toBe('asset-sofa-v2');
    expect(result.substitution).toEqual({
      sourceEntryId: 'asset-sofa-v0',
      targetEntryId: 'asset-sofa-v2',
      policyRevision: 'policy-r7',
      ruleId: 'rule-asset-sofa-v0-to-v2',
      outcomeState: 'applied'
    });
  });

  it('routes visible substitutions through review instead of auto-commit', () => {
    const policy: CatalogSubstitutionPolicy = {
      policyRevision: 'policy-r8',
      rules: [
        {
          id: 'rule-material-visible-remap',
          kind: 'material',
          sourceEntryId: 'material-oak-v0',
          targetEntryId: 'material-oak-v2',
          visibilityImpact: 'visible'
        }
      ]
    };
    const manifest: CatalogLifecycleManifest = {
      ...MANIFEST,
      approvedEntryIds: [...MANIFEST.approvedEntryIds, 'material-oak-v2']
    };

    const result = resolveCatalogReferenceForReplay({
      kind: 'material',
      entryId: 'material-oak-v0',
      lifecycleManifest: manifest,
      substitutionPolicy: policy
    });

    expect(result.status).toBe('requires_review');
    if (result.status !== 'requires_review') throw new Error('Expected requires_review result');
    expect(result.reason).toContain('requires review approval before commit');
    expect(result.substitution).toMatchObject({
      sourceEntryId: 'material-oak-v0',
      targetEntryId: 'material-oak-v2',
      policyRevision: 'policy-r8',
      ruleId: 'rule-material-visible-remap',
      outcomeState: 'review_required'
    });
  });

  it('returns unresolved when substitution policy has ambiguous matching rules', () => {
    const policy: CatalogSubstitutionPolicy = {
      policyRevision: 'policy-r9',
      rules: [
        {
          id: 'rule-a',
          kind: 'asset',
          sourceEntryId: 'asset-sofa-v0',
          targetEntryId: 'asset-sofa-v2',
          visibilityImpact: 'none'
        },
        {
          id: 'rule-b',
          kind: 'asset',
          sourceEntryId: 'asset-sofa-v0',
          targetEntryId: 'asset-sofa-v1',
          visibilityImpact: 'none'
        }
      ]
    };

    const result = resolveCatalogReferenceForReplay({
      kind: 'asset',
      entryId: 'asset-sofa-v0',
      lifecycleManifest: MANIFEST,
      substitutionPolicy: policy
    });

    expect(result.status).toBe('unresolved');
    if (result.status !== 'unresolved') throw new Error('Expected unresolved result');
    expect(result.reason).toContain('Ambiguous substitution policy');
  });

  it('returns unresolved when substitution target is unavailable in the manifest', () => {
    const policy: CatalogSubstitutionPolicy = {
      policyRevision: 'policy-r10',
      rules: [
        {
          id: 'rule-missing-target',
          kind: 'material',
          sourceEntryId: 'material-oak-v0',
          targetEntryId: 'material-oak-v9',
          visibilityImpact: 'none'
        }
      ]
    };

    const result = resolveCatalogReferenceForReplay({
      kind: 'material',
      entryId: 'material-oak-v0',
      lifecycleManifest: MANIFEST,
      substitutionPolicy: policy
    });

    expect(result.status).toBe('unresolved');
    if (result.status !== 'unresolved') throw new Error('Expected unresolved result');
    expect(result.reason).toContain('Substitution target material-oak-v9 is unavailable');
  });
});
