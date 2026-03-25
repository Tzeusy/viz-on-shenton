import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import {
  CURRENT_SCHEMA_VERSION,
  LEGACY_SCHEMA_VERSION,
  validateApartmentDocument
} from '../../src/domain/apartment-document';

describe('validateApartmentDocument', () => {
  it('accepts a minimal apartment document with one space and one opening', () => {
    const document = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      apartmentId: 'viz-on-shenton',
      snapshot: {
        snapshotId: 'viz-on-shenton-seed',
        source: 'seed',
        capturedAtIso: '2026-01-01T00:00:00.000Z'
      },
      metadata: {
        name: 'Viz on Shenton',
        targetAreaM2: 69
      },
      shell: {
        wallHeightM: 2.85,
        wallThicknessM: 0.16,
        floorThicknessM: 0.08,
        ceilingThicknessM: 0.12,
        footprintPx: [
          [0, 0],
          [10, 0],
          [10, 5],
          [0, 5]
        ],
        openings: [
          {
            id: 'opening-entry',
            edgeIndex: 0,
            startRatio: 0.2,
            endRatio: 0.5,
            kind: 'entry'
          }
        ]
      },
      spaces: [
        {
          id: 'space-living',
          name: 'Living',
          polygonPx: [
            [0, 0],
            [10, 0],
            [10, 5],
            [0, 5]
          ]
        }
      ],
      surfaces: [],
      entities: [],
      constraints: []
    };

    expect(() => validateApartmentDocument(document)).not.toThrow();
  });

  it('accepts the seeded apartment fixture with stable shell and space data', () => {
    const document = validateApartmentDocument(apartmentFixture);

    expect(document.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(document.apartmentId).toBe('viz-on-shenton');
    expect(document.snapshot).toMatchObject({
      snapshotId: 'viz-on-shenton-seed',
      source: 'seed'
    });
    expect(document.shell.footprintPx).toHaveLength(15);
    expect(document.shell.openings).toHaveLength(2);
    expect(document.spaces.map((space) => space.id)).toEqual([
      'space-living-dining',
      'space-kitchen',
      'space-bath',
      'space-bedroom',
      'space-study',
      'space-balcony'
    ]);
    expect(document.materialCatalog).toBeDefined();
    expect(document.materialCatalog?.floor.baseColorTextureUri).toBe('/assets/materials/floor_from_video.jpg');
    expect(document.assetCatalog).toBeDefined();
    expect(document.assetCatalog?.[0].id).toBe('asset-sofa-2seat');
    expect(document.assetCatalog?.[0].finishSlots).toContain('upholstery');
    expect(document.waypoints).toBeDefined();
    expect(document.waypoints?.[0]).toMatchObject({
      id: 'waypoint-entry',
      pointPx: [70, 345]
    });
    expect(document.surfaces).toHaveLength(3);
    expect(document.history).toEqual([]);
  });

  it('migrates a legacy schema document into the current schema with deterministic defaults', () => {
    const legacy = {
      schemaVersion: LEGACY_SCHEMA_VERSION,
      apartmentId: 'legacy-apartment',
      metadata: {
        name: 'Legacy Apartment',
        targetAreaM2: 50
      },
      shell: {
        wallHeightM: 2.85,
        wallThicknessM: 0.16,
        floorThicknessM: 0.08,
        ceilingThicknessM: 0.12,
        footprintPx: [
          [0, 0],
          [10, 0],
          [10, 5]
        ],
        openings: []
      },
      spaces: [
        {
          id: 'space-main',
          name: 'Main',
          polygonPx: [
            [0, 0],
            [10, 0],
            [10, 5]
          ]
        }
      ],
      surfaces: [],
      entities: [],
      constraints: [],
      history: [{ command: { type: 'add_entity' }, inverse: { type: 'remove_entity', entityId: 'entity-1' } }]
    };

    const migrated = validateApartmentDocument(legacy);

    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.snapshot).toEqual({
      snapshotId: 'legacy-apartment-snapshot-migrated',
      source: 'import',
      capturedAtIso: '2026-01-01T00:00:00.000Z'
    });
    expect(migrated.history?.[0].provenance.actor).toBe('system');
    expect(migrated.history?.[0].outcome.status).toBe('accepted');
  });

  it('round-trips through JSON serialization without losing canonical state', () => {
    const document = validateApartmentDocument(apartmentFixture);
    const restored = validateApartmentDocument(JSON.parse(JSON.stringify(document)));

    expect(restored).toEqual(document);
  });

  it('rejects unknown snapshot sources on current schema documents', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.snapshot.source = 'archive';

    expect(() => validateApartmentDocument(candidate)).toThrow('snapshot.source must be one of');
  });

  it('rejects unknown surface kinds on current schema documents', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.surfaces[0].kind = 'roof';

    expect(() => validateApartmentDocument(candidate)).toThrow('kind must be one of');
  });

  it('rejects non-object finish slot state entries with a controlled validation error', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.surfaces[0].finishState = [null];

    expect(() => validateApartmentDocument(candidate)).toThrow('slot state must be an object');
  });

  it('rejects entity material override slots not declared in the selected asset', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.entities = [
      {
        id: 'entity-sofa-1',
        kind: 'furniture',
        assetId: 'asset-sofa-2seat',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 0.5, z: 0.5 },
        rotationDeg: 0,
        materialOverrides: [{ slot: 'unknown-slot', colorHex: '#ff0000' }]
      }
    ];

    expect(() => validateApartmentDocument(candidate)).toThrow('is not defined in asset');
  });

  it('infers legacy asset finish slots from history and entity material overrides', () => {
    const legacy = {
      schemaVersion: LEGACY_SCHEMA_VERSION,
      apartmentId: 'legacy-apartment',
      metadata: {
        name: 'Legacy Apartment',
        targetAreaM2: 50
      },
      shell: {
        wallHeightM: 2.85,
        wallThicknessM: 0.16,
        floorThicknessM: 0.08,
        ceilingThicknessM: 0.12,
        footprintPx: [
          [0, 0],
          [10, 0],
          [10, 5]
        ],
        openings: []
      },
      spaces: [
        {
          id: 'space-main',
          name: 'Main',
          polygonPx: [
            [0, 0],
            [10, 0],
            [10, 5]
          ]
        }
      ],
      surfaces: [],
      entities: [
        {
          id: 'entity-main',
          kind: 'furniture',
          assetId: 'asset-sofa-legacy',
          anchorSpaceId: 'space-main',
          positionM: { x: 1, z: 1 },
          rotationDeg: 0,
          materialOverrides: [{ slot: 'upholstery', materialId: 'material-upholstery' }]
        }
      ],
      constraints: [],
      assetCatalog: [
        {
          id: 'asset-sofa-legacy',
          kind: 'furniture',
          name: 'Legacy Sofa',
          widthM: 1.8,
          depthM: 0.9,
          heightM: 0.9
        }
      ],
      history: [
        {
          command: { type: 'remove_entity', entityId: 'entity-main' },
          inverse: {
            type: 'add_entity',
            entity: {
              id: 'entity-main',
              kind: 'furniture',
              assetId: 'asset-sofa-legacy',
              anchorSpaceId: 'space-main',
              positionM: { x: 1, z: 1 },
              rotationDeg: 0,
              materialOverrides: [{ slot: 'frame', materialId: 'material-frame' }]
            }
          }
        }
      ]
    };

    const migrated = validateApartmentDocument(legacy);
    expect(migrated.assetCatalog?.[0].finishSlots.sort()).toEqual(['frame', 'upholstery']);
  });
});
