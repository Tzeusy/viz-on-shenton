import { afterEach, describe, expect, it, vi } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { CatalogReplayLoadError, loadApartmentDocument } from '../../src/app/load-apartment';

describe('loadApartmentDocument', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads a valid apartment document from fetch response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => structuredClone(apartmentFixture)
    } as Response);

    const document = await loadApartmentDocument('/data/apartment.json');
    expect(document.apartmentId).toBe('viz-on-shenton');
  });

  it('fails explicitly when replay governance cannot resolve catalog references', async () => {
    const payload = structuredClone(apartmentFixture) as any;
    payload.assetCatalog.push({
      id: 'asset-legacy-sofa',
      kind: 'furniture',
      name: 'Legacy Sofa',
      widthM: 1.8,
      depthM: 0.9,
      heightM: 0.86,
      finishSlots: payload.assetCatalog[0].finishSlots,
      discovery: {
        roomFit: ['living-room'],
        styleTags: ['legacy'],
        aliases: ['legacy sofa'],
        sizeEnvelope: 'standard'
      },
      placement: { anchor: 'free' },
      provenance: { source: 'test', revision: 'r5' },
      status: 'draft'
    });
    payload.entities.push({
      id: 'entity-legacy-1',
      kind: 'furniture',
      assetId: 'asset-legacy-sofa',
      anchorSpaceId: 'space-living-dining',
      positionM: { x: 3.06, z: 0.59 },
      rotationDeg: 0,
      materialOverrides: []
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => payload
    } as Response);

    await expect(() =>
      loadApartmentDocument('/data/apartment.json', {
        catalogReplay: {
          lifecycleManifest: {
            catalogRevision: 'catalog-r200',
            approvedEntryIds: [
              ...apartmentFixture.assetCatalog.map((asset) => asset.id),
              ...apartmentFixture.materialCatalog.entries.map((material) => material.id)
            ],
            retiredEntryIds: []
          }
        }
      })
    ).rejects.toThrow(CatalogReplayLoadError);

    await expect(() =>
      loadApartmentDocument('/data/apartment.json', {
        catalogReplay: {
          lifecycleManifest: {
            catalogRevision: 'catalog-r200',
            approvedEntryIds: [
              ...apartmentFixture.assetCatalog.map((asset) => asset.id),
              ...apartmentFixture.materialCatalog.entries.map((material) => material.id)
            ],
            retiredEntryIds: []
          }
        }
      })
    ).rejects.toMatchObject({
      code: 'CATALOG_REPLAY_UNRESOLVED'
    });
  });
});
