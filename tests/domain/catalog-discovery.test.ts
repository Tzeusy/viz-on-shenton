import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import {
  buildCatalogDiscoveryContext,
  queryCatalogSuggestions,
  queryCatalogSuggestionsForPlanner,
  queryCatalogSuggestionsForRuntime
} from '../../src/domain/catalog-discovery';

function makeDiscoveryDocument() {
  const candidate = JSON.parse(JSON.stringify(apartmentFixture));
  candidate.snapshot.capturedAtIso = '2026-03-22T08:00:00.000Z';

  candidate.assetCatalog = [
    {
      id: 'asset-sofa-compact',
      kind: 'furniture',
      name: 'Compact Sofa',
      widthM: 1.8,
      depthM: 0.9,
      heightM: 0.86,
      finishSlots: [
        { slot: 'upholstery', allowDirectColorOverrides: true },
        { slot: 'frame', allowDirectColorOverrides: false }
      ],
      discovery: {
        roomFit: ['space-living-dining'],
        aliases: ['small couch', 'compact sofa'],
        styleTags: ['modern'],
        sizeEnvelope: 'compact',
        categories: ['seating', 'sofa'],
        roomFitSpaceIds: ['space-living-dining']
      },
      placement: { anchor: 'free' },
      provenance: { source: 'test', revision: 'asset-r3' },
      status: 'approved',
      lifecycle: { status: 'approved', revision: 'asset-r3' }
    },
    {
      id: 'asset-sofa-wide',
      kind: 'furniture',
      name: 'Wide Sofa',
      widthM: 2.4,
      depthM: 1.1,
      heightM: 0.86,
      finishSlots: [{ slot: 'upholstery', allowDirectColorOverrides: true }],
      discovery: {
        roomFit: ['space-living-dining'],
        aliases: ['family couch'],
        styleTags: ['modern'],
        sizeEnvelope: 'large',
        categories: ['seating', 'sofa'],
        roomFitSpaceIds: ['space-living-dining']
      },
      placement: { anchor: 'free' },
      provenance: { source: 'test', revision: 'asset-r2' },
      status: 'approved',
      lifecycle: { status: 'approved', revision: 'asset-r2' }
    },
    {
      id: 'asset-sofa-retired',
      kind: 'furniture',
      name: 'Legacy Sofa',
      widthM: 1.7,
      depthM: 0.88,
      heightM: 0.86,
      finishSlots: [{ slot: 'upholstery', allowDirectColorOverrides: true }],
      discovery: {
        roomFit: ['space-living-dining'],
        aliases: ['compact sofa'],
        styleTags: ['modern'],
        sizeEnvelope: 'compact',
        categories: ['seating', 'sofa'],
        roomFitSpaceIds: ['space-living-dining']
      },
      placement: { anchor: 'free' },
      provenance: { source: 'test', revision: 'asset-r1' },
      status: 'retired',
      lifecycle: { status: 'retired', revision: 'asset-r1' }
    }
  ];

  candidate.entities = [
    {
      id: 'entity-sofa-1',
      kind: 'furniture',
      assetId: 'asset-sofa-compact',
      anchorSpaceId: 'space-living-dining',
      positionM: { x: 2.9, z: 0.4 },
      rotationDeg: 0,
      materialOverrides: [{ slot: 'upholstery', materialId: 'material-blue-linen' }]
    }
  ];
  candidate.compatibilityMatrix = [];

  candidate.materialCatalog = {
    entries: [
      {
        id: 'material-floor-base',
        displayName: 'Floor Base',
        baseColorTextureUri: '/assets/materials/floor_from_video.jpg',
        family: 'wood',
        discovery: {
          aliases: ['oak floor'],
          styleTags: ['modern'],
          colorTags: ['brown'],
          colorDescriptors: ['brown'],
          textureDescriptors: ['wood']
        },
        provenance: { source: 'test', revision: 'mat-base-floor' },
        status: 'approved'
      },
      {
        id: 'material-wall-base',
        displayName: 'Wall Base',
        baseColorTextureUri: '/assets/materials/wall_from_video.jpg',
        family: 'paint',
        discovery: {
          aliases: ['white wall'],
          styleTags: ['modern'],
          colorTags: ['white'],
          colorDescriptors: ['white'],
          textureDescriptors: ['matte']
        },
        provenance: { source: 'test', revision: 'mat-base-wall' },
        status: 'approved'
      },
      {
        id: 'material-ceiling-base',
        displayName: 'Ceiling Base',
        baseColorTextureUri: '/assets/materials/ceiling_from_video.jpg',
        family: 'paint',
        discovery: {
          aliases: ['ceiling paint'],
          styleTags: ['modern'],
          colorTags: ['white'],
          colorDescriptors: ['white'],
          textureDescriptors: ['matte']
        },
        provenance: { source: 'test', revision: 'mat-base-ceiling' },
        status: 'approved'
      },
      {
        id: 'material-blue-linen',
        displayName: 'Blue Linen',
        baseColorTextureUri: '/assets/materials/blue_linen.jpg',
        family: 'upholstery',
        compatibleAssetKinds: ['furniture'],
        compatibleSlots: ['upholstery'],
        discovery: {
          aliases: ['blue linen'],
          styleTags: ['modern'],
          colorTags: ['blue'],
          colorDescriptors: ['blue'],
          textureDescriptors: ['linen']
        },
        provenance: { source: 'test', revision: 'mat-r3' },
        status: 'approved',
        lifecycle: { status: 'approved', revision: 'mat-r3' }
      },
      {
        id: 'material-blue-velvet',
        displayName: 'Blue Velvet',
        baseColorTextureUri: '/assets/materials/blue_velvet.jpg',
        family: 'upholstery',
        compatibleAssetKinds: ['furniture'],
        compatibleSlots: ['upholstery'],
        discovery: {
          aliases: ['blue velvet'],
          styleTags: ['modern'],
          colorTags: ['blue'],
          colorDescriptors: ['blue'],
          textureDescriptors: ['velvet']
        },
        provenance: { source: 'test', revision: 'mat-r2' },
        status: 'approved',
        lifecycle: { status: 'approved', revision: 'mat-r2' }
      },
      {
        id: 'material-blue-basic',
        displayName: 'Blue Basic',
        baseColorTextureUri: '/assets/materials/blue_basic.jpg',
        family: 'upholstery',
        compatibleAssetKinds: ['furniture'],
        compatibleSlots: ['upholstery'],
        discovery: {
          aliases: ['basic blue'],
          styleTags: ['modern'],
          colorTags: ['blue'],
          colorDescriptors: ['blue'],
          textureDescriptors: ['plain']
        },
        provenance: { source: 'test', revision: 'mat-r1' },
        status: 'approved',
        lifecycle: { status: 'approved', revision: 'mat-r1' }
      }
    ],
    surfaceDefaults: {
      floor: 'material-floor-base',
      wall: 'material-wall-base',
      ceiling: 'material-ceiling-base'
    },
    revision: 'catalog-r3'
  };

  candidate.history = [
    {
      command: {
        type: 'update_entity_material',
        entityId: 'entity-sofa-1',
        materialOverrides: [{ slot: 'upholstery', materialId: 'material-blue-velvet' }]
      },
      inverse: {
        type: 'update_entity_material',
        entityId: 'entity-sofa-1',
        materialOverrides: [{ slot: 'upholstery', materialId: 'material-blue-basic' }]
      },
      recordedAtIso: '2026-03-20T08:00:00.000Z',
      provenance: { actor: 'assistant', structuredPlanSummary: 'history seed' },
      outcome: { status: 'accepted' }
    },
    {
      command: {
        type: 'update_entity_material',
        entityId: 'entity-sofa-1',
        materialOverrides: [{ slot: 'upholstery', materialId: 'material-blue-linen' }]
      },
      inverse: {
        type: 'update_entity_material',
        entityId: 'entity-sofa-1',
        materialOverrides: [{ slot: 'upholstery', materialId: 'material-blue-velvet' }]
      },
      recordedAtIso: '2026-03-21T08:00:00.000Z',
      provenance: { actor: 'assistant', structuredPlanSummary: 'history seed' },
      outcome: { status: 'accepted' }
    }
  ];

  return validateApartmentDocument(candidate);
}

describe('catalog discovery', () => {
  it('supports faceted asset filtering by room fit, size envelope, category, and style tags', () => {
    const document = makeDiscoveryDocument();
    const context = buildCatalogDiscoveryContext(document, {
      selectedEntityId: 'entity-sofa-1',
      selectedAnchorSpaceId: 'space-living-dining',
      selectedAssetId: 'asset-sofa-compact'
    });

    const results = queryCatalogSuggestions(context, {
      target: 'asset',
      text: 'compact sofa',
      anchorSpaceId: 'space-living-dining',
      categories: ['seating'],
      styleTags: ['modern'],
      maxWidthM: 2,
      maxDepthM: 1
    });

    expect(results.map((item) => item.catalogId)).toEqual(['asset-sofa-compact']);
    expect(results[0]).toMatchObject({
      suggestionId: 'asset:asset-sofa-compact',
      label: 'Compact Sofa'
    });
  });

  it('orders equal-score candidates deterministically and boosts recent prior use', () => {
    const document = makeDiscoveryDocument();
    const context = buildCatalogDiscoveryContext(document, {
      selectedEntityId: 'entity-sofa-1',
      selectedAnchorSpaceId: 'space-living-dining',
      selectedAssetId: 'asset-sofa-compact'
    });

    const query = {
      target: 'material',
      text: 'blue upholstery',
      slot: 'upholstery',
      compatibleAssetId: 'asset-sofa-compact',
      family: 'upholstery',
      colorDescriptors: ['blue'],
      styleTags: ['modern']
    } as const;

    const first = queryCatalogSuggestions(context, query);
    const second = queryCatalogSuggestions(context, query);

    expect(first.map((item) => item.catalogId)).toEqual([
      'material-blue-linen',
      'material-blue-velvet',
      'material-blue-basic'
    ]);
    expect(second).toEqual(first);
  });

  it('keeps planner/runtime discovery parity by using the same context authority', () => {
    const document = makeDiscoveryDocument();
    const query = {
      target: 'material',
      text: 'make that sofa blue',
      slot: 'upholstery',
      colorDescriptors: ['blue']
    } as const;

    const runtimeResults = queryCatalogSuggestionsForRuntime(document, query, {
      selectedEntityId: 'entity-sofa-1',
      selectedAnchorSpaceId: 'space-living-dining',
      selectedAssetId: 'asset-sofa-compact'
    });
    const plannerResults = queryCatalogSuggestionsForPlanner(document, query, {
      selectedEntityId: 'entity-sofa-1',
      selectedAnchorSpaceId: 'space-living-dining',
      selectedAssetId: 'asset-sofa-compact'
    });

    expect(plannerResults).toEqual(runtimeResults);
    expect(runtimeResults.every((item) => item.suggestionId.startsWith('material:'))).toBe(true);
    expect(runtimeResults.every((item) => item.label.length > 0)).toBe(true);
  });

  it('accepts a prebuilt discovery context for runtime/planner helper reuse', () => {
    const document = makeDiscoveryDocument();
    const context = buildCatalogDiscoveryContext(document, {
      selectedEntityId: 'entity-sofa-1',
      selectedAnchorSpaceId: 'space-living-dining',
      selectedAssetId: 'asset-sofa-compact'
    });

    const query = {
      target: 'material',
      text: 'blue upholstery',
      slot: 'upholstery',
      family: 'upholstery',
      colorDescriptors: ['blue']
    } as const;

    const runtimeResults = queryCatalogSuggestionsForRuntime(document, query, context);
    const plannerResults = queryCatalogSuggestionsForPlanner(document, query, context);
    expect(runtimeResults).toEqual(queryCatalogSuggestions(context, query));
    expect(plannerResults).toEqual(runtimeResults);
  });
});
