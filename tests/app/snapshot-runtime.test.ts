import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { applyApartmentCommand, type ApartmentCommand } from '../../src/domain/apartment-commands';
import { validateApartmentDocument, type ApartmentDocument } from '../../src/domain/apartment-document';
import { createMemorySnapshotStorage, reloadSnapshot, saveSnapshot } from '../../src/app/snapshot-runtime';
import type { CatalogLifecycleManifest, CatalogSubstitutionPolicy } from '../../src/domain/catalog-replay-resolution';

function makeAddSofaCommand(overrides?: Partial<Extract<ApartmentCommand, { type: 'add_entity' }>['entity']>): ApartmentCommand {
  return {
    type: 'add_entity',
    entity: {
      id: 'entity-sofa-1',
      kind: 'furniture',
      assetId: 'asset-sofa-2seat',
      anchorSpaceId: 'space-living-dining',
      positionM: { x: 3.06, z: 0.59 },
      rotationDeg: 0,
      materialOverrides: [],
      ...overrides
    }
  };
}

function makeState(document: ApartmentDocument) {
  return {
    currentDocument: document,
    lastKnownGoodDocument: document,
    selectedEntityId: undefined,
    previewCommand: undefined,
    previewError: null,
    notice: null
  } as const;
}

function allCatalogEntryIds(document: ApartmentDocument): string[] {
  return [
    ...(document.assetCatalog?.map((asset) => asset.id) ?? []),
    ...(document.materialCatalog?.entries.map((material) => material.id) ?? [])
  ];
}

describe('snapshot runtime', () => {
  it('saves and reloads committed state and history with stable entity IDs', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const storage = createMemorySnapshotStorage();

    const saved = saveSnapshot(makeState(withEntity), storage, {
      nowIso: '2099-03-25T00:00:00.000Z'
    });
    const diverged = applyApartmentCommand(saved.currentDocument, {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1',
      patch: {
        positionM: { x: 2.36, z: -0.03 },
        rotationDeg: 90
      }
    });

    const reloaded = reloadSnapshot(
      {
        ...saved,
        currentDocument: diverged,
        lastKnownGoodDocument: diverged,
        selectedEntityId: 'entity-sofa-1'
      },
      storage
    );

    expect(reloaded.currentDocument).toEqual(saved.currentDocument);
    expect(reloaded.currentDocument.history).toEqual(saved.currentDocument.history);
    expect(reloaded.currentDocument.entities.map((entity) => entity.id)).toEqual(['entity-sofa-1']);
    expect(reloaded.selectedEntityId).toBe('entity-sofa-1');
  });

  it('quarantines invalid snapshots and keeps last known good state authoritative', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    let quarantinePayload: string | null = null;
    const storage = {
      readSnapshot: () =>
        JSON.stringify({
          payloadVersion: 1,
          savedAtIso: '2026-03-25T00:00:00.000Z',
          document: {
            ...apartment,
            snapshot: { ...apartment.snapshot, source: 'archive' }
          }
        }),
      writeSnapshot: () => undefined,
      writeQuarantine: (serialized: string) => {
        quarantinePayload = serialized;
      }
    };

    const reloaded = reloadSnapshot(makeState(apartment), storage, {
      nowIso: '2026-03-25T00:10:00.000Z'
    });

    expect(reloaded.currentDocument).toEqual(apartment);
    expect(reloaded.lastKnownGoodDocument).toEqual(apartment);
    expect(reloaded.notice?.severity).toBe('error');
    expect(reloaded.notice?.recoveryAction).toBe('discard-corrupt-snapshot');
    expect(quarantinePayload).not.toBeNull();

    const quarantine = JSON.parse(quarantinePayload ?? '{}') as { reason?: string; rawSnapshot?: string; capturedAtIso?: string };
    expect(quarantine.reason).toContain('snapshot.source must be one of');
    expect(quarantine.capturedAtIso).toBe('2026-03-25T00:10:00.000Z');
    expect(quarantine.rawSnapshot).toContain('"payloadVersion":1');
  });

  it('falls back to last known good state when restore fails mid-stream', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const storage = createMemorySnapshotStorage();
    const saved = saveSnapshot(makeState(withEntity), storage, {
      nowIso: '2099-03-25T00:00:00.000Z'
    });

    const reloaded = reloadSnapshot(saved, storage, {
      restoreDocument: () => {
        throw new Error('Renderer restore failed');
      }
    });

    expect(reloaded.currentDocument).toEqual(saved.lastKnownGoodDocument);
    expect(reloaded.notice?.severity).toBe('error');
    expect(reloaded.notice?.detail).toContain('Last known good state is still active');
    expect(reloaded.notice?.recoveryAction).toBe('retry-load');
  });

  it('clears transient preview state on reload while preserving resolvable selection', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const storage = createMemorySnapshotStorage();
    const saved = saveSnapshot(makeState(withEntity), storage, {
      nowIso: '2099-03-25T00:00:00.000Z'
    });

    const stagedReload = reloadSnapshot(
      {
        ...saved,
        selectedEntityId: 'entity-sofa-1',
        previewCommand: {
          type: 'update_entity_material',
          entityId: 'entity-sofa-1',
          materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
        },
        previewError: 'Preview blocked'
      },
      storage
    );

    expect(stagedReload.previewCommand).toBeUndefined();
    expect(stagedReload.previewError).toBeNull();
    expect(stagedReload.selectedEntityId).toBe('entity-sofa-1');
    expect(stagedReload.currentDocument.entities[0].materialOverrides).toEqual([]);
    expect(stagedReload.notice?.severity).toBe('info');
  });

  it('resolves retired replay references without substitution drift', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withRetiredAssetCatalog = structuredClone(apartment);
    withRetiredAssetCatalog.assetCatalog = [
      ...(withRetiredAssetCatalog.assetCatalog ?? []),
      {
        id: 'asset-retired-sofa',
        kind: 'furniture',
        name: 'Retired Sofa',
        widthM: 1.8,
        depthM: 0.9,
        heightM: 0.86,
        finishSlots: withRetiredAssetCatalog.assetCatalog?.[0]?.finishSlots ?? [],
        discovery: {
          roomFit: ['living-room'],
          styleTags: ['legacy'],
          aliases: ['retired sofa'],
          sizeEnvelope: 'standard'
        },
        placement: { anchor: 'free' },
        provenance: { source: 'test', revision: 'r1' },
        status: 'retired'
      }
    ];
    const withRetiredAsset = applyApartmentCommand(withRetiredAssetCatalog, makeAddSofaCommand({ assetId: 'asset-retired-sofa' }));
    const storage = createMemorySnapshotStorage();
    const saved = saveSnapshot(makeState(withRetiredAsset), storage, { nowIso: '2099-03-25T00:00:00.000Z' });
    const manifest: CatalogLifecycleManifest = {
      catalogRevision: 'catalog-r100',
      approvedEntryIds: allCatalogEntryIds(withRetiredAsset).filter((entryId) => entryId !== 'asset-retired-sofa'),
      retiredEntryIds: ['asset-retired-sofa']
    };

    const reloaded = reloadSnapshot(saved, storage, {
      catalogReplay: {
        lifecycleManifest: manifest
      }
    });

    expect(reloaded.currentDocument.entities[0].assetId).toBe('asset-retired-sofa');
    expect(reloaded.notice?.severity).toBe('info');
  });

  it('fails reload explicitly with machine-readable unresolved replay diagnostics', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withLegacyAssetCatalog = structuredClone(apartment);
    withLegacyAssetCatalog.assetCatalog = [
      ...(withLegacyAssetCatalog.assetCatalog ?? []),
      {
        id: 'asset-legacy-sofa',
        kind: 'furniture',
        name: 'Legacy Sofa',
        widthM: 1.8,
        depthM: 0.9,
        heightM: 0.86,
        finishSlots: withLegacyAssetCatalog.assetCatalog?.[0]?.finishSlots ?? [],
        discovery: {
          roomFit: ['living-room'],
          styleTags: ['legacy'],
          aliases: ['legacy sofa'],
          sizeEnvelope: 'standard'
        },
        placement: { anchor: 'free' },
        provenance: { source: 'test', revision: 'r2' },
        status: 'draft'
      }
    ];
    const withLegacyAsset = applyApartmentCommand(withLegacyAssetCatalog, makeAddSofaCommand({ assetId: 'asset-legacy-sofa' }));
    const storage = createMemorySnapshotStorage();
    const saved = saveSnapshot(makeState(withLegacyAsset), storage, { nowIso: '2099-03-25T00:00:00.000Z' });
    const diverged = applyApartmentCommand(saved.currentDocument, {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1',
      patch: { positionM: { x: 2.36, z: -0.03 } }
    });
    const manifest: CatalogLifecycleManifest = {
      catalogRevision: 'catalog-r101',
      approvedEntryIds: allCatalogEntryIds(apartment),
      retiredEntryIds: []
    };

    const reloaded = reloadSnapshot(
      {
        ...saved,
        currentDocument: diverged,
        lastKnownGoodDocument: saved.currentDocument
      },
      storage,
      {
        catalogReplay: {
          lifecycleManifest: manifest
        }
      }
    );

    expect(reloaded.currentDocument).toEqual(saved.currentDocument);
    expect(reloaded.notice?.severity).toBe('error');
    expect(reloaded.notice?.reasonCode).toBe('catalog_replay_unresolved');
    expect(reloaded.notice?.diagnostics?.[0]).toMatchObject({
      code: 'CATALOG_REPLAY_UNRESOLVED',
      kind: 'asset',
      entryId: 'asset-legacy-sofa'
    });
  });

  it('routes visible substitutions into review-required non-commit flow and records staged provenance', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withLegacyAssetCatalog = structuredClone(apartment);
    withLegacyAssetCatalog.assetCatalog = [
      ...(withLegacyAssetCatalog.assetCatalog ?? []),
      {
        id: 'asset-legacy-visible',
        kind: 'furniture',
        name: 'Legacy Visible Sofa',
        widthM: 1.8,
        depthM: 0.9,
        heightM: 0.86,
        finishSlots: withLegacyAssetCatalog.assetCatalog?.[0]?.finishSlots ?? [],
        discovery: {
          roomFit: ['living-room'],
          styleTags: ['legacy'],
          aliases: ['legacy visible sofa'],
          sizeEnvelope: 'standard'
        },
        placement: { anchor: 'free' },
        provenance: { source: 'test', revision: 'r3' },
        status: 'draft'
      }
    ];
    const withLegacyAsset = applyApartmentCommand(withLegacyAssetCatalog, makeAddSofaCommand({ assetId: 'asset-legacy-visible' }));
    const storage = createMemorySnapshotStorage();
    const saved = saveSnapshot(makeState(withLegacyAsset), storage, { nowIso: '2099-03-25T00:00:00.000Z' });
    const manifest: CatalogLifecycleManifest = {
      catalogRevision: 'catalog-r102',
      approvedEntryIds: allCatalogEntryIds(apartment),
      retiredEntryIds: []
    };
    const substitutionPolicy: CatalogSubstitutionPolicy = {
      policyRevision: 'policy-r102',
      rules: [
        {
          id: 'rule-visible-substitute',
          kind: 'asset',
          sourceEntryId: 'asset-legacy-visible',
          targetEntryId: 'asset-sofa-2seat',
          visibilityImpact: 'visible'
        }
      ]
    };

    const reloaded = reloadSnapshot(saved, storage, {
      nowIso: '2099-03-25T00:05:00.000Z',
      catalogReplay: {
        lifecycleManifest: manifest,
        substitutionPolicy
      }
    });

    expect(reloaded.currentDocument.entities[0].assetId).toBe('asset-legacy-visible');
    expect(reloaded.lastKnownGoodDocument).toEqual(saved.lastKnownGoodDocument);
    expect(reloaded.notice?.severity).toBe('error');
    expect(reloaded.notice?.reasonCode).toBe('catalog_replay_review_required');
    const staged = reloaded.currentDocument.history?.at(-1);
    expect(staged?.recordedAtIso).toBe('2099-03-25T00:05:00.000Z');
    expect(staged?.outcome.status).toBe('staged');
    expect(staged?.command.type).toBe('catalog_replay_substitution_review_required');
    expect(staged?.command).toMatchObject({
      substitutions: [
        {
          sourceEntryId: 'asset-legacy-visible',
          targetEntryId: 'asset-sofa-2seat',
          policyRevision: 'policy-r102',
          ruleId: 'rule-visible-substitute',
          outcomeState: 'review_required'
        }
      ]
    });
  });

  it('persists substitution provenance when non-visible replay substitutions are applied', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withLegacyAssetCatalog = structuredClone(apartment);
    withLegacyAssetCatalog.assetCatalog = [
      ...(withLegacyAssetCatalog.assetCatalog ?? []),
      {
        id: 'asset-legacy-applied',
        kind: 'furniture',
        name: 'Legacy Applied Sofa',
        widthM: 1.8,
        depthM: 0.9,
        heightM: 0.86,
        finishSlots: withLegacyAssetCatalog.assetCatalog?.[0]?.finishSlots ?? [],
        discovery: {
          roomFit: ['living-room'],
          styleTags: ['legacy'],
          aliases: ['legacy applied sofa'],
          sizeEnvelope: 'standard'
        },
        placement: { anchor: 'free' },
        provenance: { source: 'test', revision: 'r4' },
        status: 'draft'
      }
    ];
    const withLegacyAsset = applyApartmentCommand(withLegacyAssetCatalog, makeAddSofaCommand({ assetId: 'asset-legacy-applied' }));
    const storage = createMemorySnapshotStorage();
    const saved = saveSnapshot(makeState(withLegacyAsset), storage, { nowIso: '2099-03-25T00:00:00.000Z' });
    const manifest: CatalogLifecycleManifest = {
      catalogRevision: 'catalog-r103',
      approvedEntryIds: allCatalogEntryIds(apartment),
      retiredEntryIds: []
    };
    const substitutionPolicy: CatalogSubstitutionPolicy = {
      policyRevision: 'policy-r103',
      rules: [
        {
          id: 'rule-applied-substitute',
          kind: 'asset',
          sourceEntryId: 'asset-legacy-applied',
          targetEntryId: 'asset-sofa-2seat',
          visibilityImpact: 'none'
        }
      ]
    };

    const reloaded = reloadSnapshot(saved, storage, {
      nowIso: '2099-03-25T00:06:00.000Z',
      catalogReplay: {
        lifecycleManifest: manifest,
        substitutionPolicy
      }
    });

    expect(reloaded.currentDocument.entities[0].assetId).toBe('asset-sofa-2seat');
    const replayHistoryEntry = reloaded.currentDocument.history?.at(-1);
    expect(replayHistoryEntry?.recordedAtIso).toBe('2099-03-25T00:06:00.000Z');
    expect(replayHistoryEntry?.outcome.status).toBe('accepted');
    expect(replayHistoryEntry?.command.type).toBe('catalog_replay_substitution_apply');
    expect(replayHistoryEntry?.command).toMatchObject({
      substitutions: [
        {
          sourceEntryId: 'asset-legacy-applied',
          targetEntryId: 'asset-sofa-2seat',
          policyRevision: 'policy-r103',
          ruleId: 'rule-applied-substitute',
          outcomeState: 'applied'
        }
      ]
    });
  });
});
