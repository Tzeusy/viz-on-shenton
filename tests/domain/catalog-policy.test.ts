import { describe, expect, it } from 'vitest';
import {
  bindCatalogPolicySnapshotToCycle,
  publishCatalogRevision,
  validateCatalogRevisionReleaseGates,
  validateHardDeleteAllowed,
  validateLifecycleTransition,
  type CatalogRevisionCandidate
} from '../../src/domain/catalog-policy';

function buildValidCandidate(overrides?: Partial<CatalogRevisionCandidate>): CatalogRevisionCandidate {
  return {
    revisionId: 'catalog-r1',
    effectiveAtIso: '2026-03-25T00:00:00.000Z',
    compatibilityRevisionRefs: ['compat-r1'],
    entries: [
      { id: 'material-marble', lifecycle: 'approved', compatibleEntryIds: ['material-oak'] },
      { id: 'material-oak', lifecycle: 'retired' }
    ],
    historicalReferenceEntryIds: ['material-oak'],
    provenance: {
      source: 'maintainer-release',
      approvedBy: 'catalog-admin'
    },
    ...overrides
  };
}

describe('catalog policy release and lifecycle governance', () => {
  it('publishes an explicit immutable manifest after release-gate validation', () => {
    const result = publishCatalogRevision(buildValidCandidate());
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.manifest.kind).toBe('catalogRevision');
    expect(result.manifest.revisionId).toBe('catalog-r1');
    expect(result.manifest.approvedEntryIds).toEqual(['material-marble']);
    expect(result.manifest.retiredEntryIds).toEqual(['material-oak']);

    expect(Object.isFrozen(result.manifest)).toBe(true);
    expect(Object.isFrozen(result.manifest.approvedEntryIds)).toBe(true);
    expect(Object.isFrozen(result.manifest.retiredEntryIds)).toBe(true);
  });

  it('rejects publication when revision is already published', () => {
    const result = publishCatalogRevision(buildValidCandidate(), { alreadyPublished: true });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reasons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'ERR_CATALOG_ALREADY_PUBLISHED'
        })
      ])
    );
  });

  it('enforces bounded lifecycle transitions through draft -> approved -> retired', () => {
    expect(validateLifecycleTransition('draft', 'approved')).toMatchObject({ ok: true });
    expect(validateLifecycleTransition('approved', 'retired')).toMatchObject({ ok: true });

    const invalid = validateLifecycleTransition('retired', 'approved');
    expect(invalid.ok).toBe(false);
    expect(invalid.reasons[0]?.code).toBe('ERR_CATALOG_TRANSITION_INVALID');
  });

  it('forbids hard delete when an entry is still snapshot-referenced', () => {
    const blocked = validateHardDeleteAllowed('material-oak', 2);
    expect(blocked.ok).toBe(false);
    expect(blocked.reasons[0]?.code).toBe('ERR_CATALOG_HARD_DELETE_FORBIDDEN');

    const allowed = validateHardDeleteAllowed('material-oak', 0);
    expect(allowed.ok).toBe(true);
  });

  it('rejects hard delete when snapshotReferenceCount is not a non-negative integer', () => {
    const negative = validateHardDeleteAllowed('material-oak', -1);
    expect(negative.ok).toBe(false);
    expect(negative.reasons[0]).toMatchObject({
      code: 'ERR_CATALOG_SCHEMA_INVALID',
      field: 'snapshotReferenceCount'
    });

    const nonInteger = validateHardDeleteAllowed('material-oak', 0.5);
    expect(nonInteger.ok).toBe(false);
    expect(nonInteger.reasons[0]).toMatchObject({
      code: 'ERR_CATALOG_SCHEMA_INVALID',
      field: 'snapshotReferenceCount'
    });
  });

  it('rejects invalid revisions with machine-readable governance reason codes', () => {
    const gateResult = validateCatalogRevisionReleaseGates(
      buildValidCandidate({
        entries: [
          { id: 'material-a', lifecycle: 'approved', compatibleEntryIds: ['missing-entry'] },
          { id: 'material-a', lifecycle: 'retired' }
        ],
        historicalReferenceEntryIds: ['missing-entry']
      })
    );

    expect(gateResult.ok).toBe(false);
    expect(gateResult.reasons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'ERR_CATALOG_ID_DUPLICATE' }),
        expect.objectContaining({ code: 'ERR_CATALOG_COMPATIBILITY_INVALID' }),
        expect.objectContaining({ code: 'ERR_CATALOG_HISTORY_UNRESOLVABLE' })
      ])
    );
  });

  it('rejects schema-invalid revisions with ERR_CATALOG_SCHEMA_INVALID instead of throwing', () => {
    const malformedCandidate = {
      revisionId: 123,
      effectiveAtIso: '2026-03-25T00:00:00Z',
      compatibilityRevisionRefs: [1, ''],
      entries: [{ id: 88, lifecycle: 'approved', compatibleEntryIds: [9] }],
      historicalReferenceEntryIds: [null],
      provenance: null
    } as unknown as CatalogRevisionCandidate;

    expect(() => validateCatalogRevisionReleaseGates(malformedCandidate)).not.toThrow();
    const gateResult = validateCatalogRevisionReleaseGates(malformedCandidate);
    expect(gateResult.ok).toBe(false);
    expect(gateResult.reasons).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'ERR_CATALOG_SCHEMA_INVALID' })])
    );
  });

  it('sorts compatibility refs and validates publishedAtIso when publishing', () => {
    const publishResult = publishCatalogRevision(
      buildValidCandidate({ compatibilityRevisionRefs: ['compat-r2', 'compat-r1'] })
    );
    expect(publishResult.ok).toBe(true);
    if (publishResult.ok) {
      expect(publishResult.manifest.compatibilityRevisionRefs).toEqual(['compat-r1', 'compat-r2']);
    }

    const invalidPublishedAt = publishCatalogRevision(buildValidCandidate(), {
      publishedAtIso: '2026-03-25T00:00:00Z'
    });
    expect(invalidPublishedAt.ok).toBe(false);
    if (!invalidPublishedAt.ok) {
      expect(invalidPublishedAt.reasons).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'ERR_CATALOG_SCHEMA_INVALID',
            field: 'publishedAtIso'
          })
        ])
      );
    }
  });

  it('binds one stable active policy snapshot for an entire planning/apply cycle', () => {
    const r1 = publishCatalogRevision(buildValidCandidate({ revisionId: 'catalog-r1' }));
    const r2 = publishCatalogRevision(
      buildValidCandidate({
        revisionId: 'catalog-r2',
        entries: [
          { id: 'material-marble', lifecycle: 'approved' },
          { id: 'material-oak', lifecycle: 'approved' }
        ],
        historicalReferenceEntryIds: []
      })
    );
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    if (!r1.ok || !r2.ok) return;

    const cycleBoundSnapshot = bindCatalogPolicySnapshotToCycle(r1.manifest);
    const resolvedInSameCycle = bindCatalogPolicySnapshotToCycle(r2.manifest, {
      boundSnapshot: cycleBoundSnapshot
    });

    expect(cycleBoundSnapshot.revisionId).toBe('catalog-r1');
    expect(resolvedInSameCycle).toBe(cycleBoundSnapshot);
    expect(resolvedInSameCycle.revisionId).toBe('catalog-r1');
    expect(cycleBoundSnapshot.approvedEntryIds).toEqual(['material-marble']);
  });
});
