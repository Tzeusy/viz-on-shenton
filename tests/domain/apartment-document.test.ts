import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import {
  buildCatalogDiscoveryContext,
  CURRENT_SCHEMA_VERSION,
  LEGACY_SCHEMA_VERSION,
  resolveApartmentDocument,
  resolveApartmentDocumentCompatibility,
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
    expect(document.materialCatalog?.entries).toBeDefined();
    expect(document.materialCatalog?.entries.find((entry) => entry.id === 'material-floor-base')?.baseColorTextureUri)
      .toBe('/assets/materials/floor_from_video.jpg');
    expect(document.materialCatalog?.surfaceDefaults.floor).toBe('material-floor-base');
    expect(document.assetCatalog).toBeDefined();
    expect(document.assetCatalog?.[0].id).toBe('asset-sofa-2seat');
    expect(document.assetCatalog?.[0].finishSlots.map((slot) => slot.slot)).toContain('upholstery');
    expect(document.assetCatalog?.[0].discovery.roomFit).toContain('living-room');
    expect(document.assetCatalog?.[0].placement.anchor).toBe('free');
    expect(document.assetCatalog?.[0].status).toBe('approved');
    expect(document.compatibilityMatrix?.length).toBeGreaterThan(0);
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
      capturedAtIso: '2026-01-01T00:00:00.000Z',
      migration: {
        fromSchemaVersion: LEGACY_SCHEMA_VERSION,
        toSchemaVersion: CURRENT_SCHEMA_VERSION,
        migrationId: 'apartment-document/0.1.0-to-1.0.0',
        revisionBoundary: {
          fromSnapshotId: undefined,
          toSnapshotId: 'legacy-apartment-snapshot-migrated'
        },
        migratedAtIso: '2026-01-01T00:00:00.000Z'
      }
    });
    expect(migrated.history?.[0].provenance.actor).toBe('system');
    expect(migrated.history?.[0].outcome.status).toBe('accepted');
  });

  it('returns explicit apply-migration outcome for supported legacy schema input', () => {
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
      constraints: []
    };

    const resolution = resolveApartmentDocument(legacy);
    expect(resolution.outcome).toMatchObject({
      decision: 'apply-migration',
      sourceSchemaVersion: LEGACY_SCHEMA_VERSION,
      targetSchemaVersion: CURRENT_SCHEMA_VERSION
    });
    expect(resolution.outcome.migrationId).toContain(`${LEGACY_SCHEMA_VERSION}-to-${CURRENT_SCHEMA_VERSION}`);
    expect(resolution.document?.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('is deterministic and idempotent for repeated legacy migration loads', () => {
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
      constraints: []
    };

    const firstMigration = validateApartmentDocument(legacy);
    const secondMigration = validateApartmentDocument(legacy);
    expect(secondMigration).toEqual(firstMigration);

    const rerunOnMigrated = validateApartmentDocument(firstMigration);
    expect(rerunOnMigrated).toEqual(firstMigration);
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

  it('rejects malformed current-schema curated material entries without backfilling defaults', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    delete candidate.materialCatalog.entries[0].baseColorTextureUri;

    expect(() => validateApartmentDocument(candidate)).toThrow('baseColorTextureUri is required');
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

  it('rejects duplicate canonical IDs across openings, spaces, surfaces, entities, and assets', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.shell.openings[0].id = candidate.spaces[0].id;

    expect(() => validateApartmentDocument(candidate)).toThrow('duplicate id');
  });

  it('rejects entities anchored to non-existent spaces', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.entities = [
      {
        id: 'entity-sofa-1',
        kind: 'furniture',
        assetId: 'asset-sofa-2seat',
        anchorSpaceId: 'space-missing',
        positionM: { x: 0.5, z: 0.5 },
        rotationDeg: 0,
        materialOverrides: []
      }
    ];

    expect(() => validateApartmentDocument(candidate)).toThrow('anchorSpaceId');
  });

  it('rejects entities referencing non-existent assets', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.entities = [
      {
        id: 'entity-sofa-1',
        kind: 'furniture',
        assetId: 'asset-missing',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 0.5, z: 0.5 },
        rotationDeg: 0,
        materialOverrides: []
      }
    ];

    expect(() => validateApartmentDocument(candidate)).toThrow('assetId asset-missing not found in assetCatalog');
  });

  it('rejects entities when assetCatalog is omitted', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.entities = [
      {
        id: 'entity-sofa-1',
        kind: 'furniture',
        assetId: 'asset-sofa-2seat',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 0.5, z: 0.5 },
        rotationDeg: 0,
        materialOverrides: []
      }
    ];
    delete candidate.assetCatalog;

    expect(() => validateApartmentDocument(candidate)).toThrow('assetCatalog is required when entities are present');
  });

  it('rejects non-string canonical identifiers at runtime', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.shell.openings[0].id = 123;

    expect(() => validateApartmentDocument(candidate)).toThrow('opening.id is required and must be a non-empty string');
  });

  it('rejects opening clearance constraints referencing non-existent openings', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.constraints = [
      {
        id: 'constraint-opening-1',
        type: 'opening_clearance',
        openingId: 'opening-missing',
        clearanceM: 0.9
      }
    ];

    expect(() => validateApartmentDocument(candidate)).toThrow('openingId');
  });

  it('rejects malformed constraint entries with controlled validation errors', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.constraints = [null];

    expect(() => validateApartmentDocument(candidate)).toThrow('constraints[0] must be a non-null object');
  });

  it('rejects unsupported constraint types', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.constraints = [
      {
        id: 'constraint-unsupported-1',
        type: 'unknown',
        openingId: 'opening-entry-main',
        clearanceM: 0.9
      }
    ];

    expect(() => validateApartmentDocument(candidate)).toThrow('unsupported type');
  });

  it('rejects compatibility matrix entries that reference unknown material IDs', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.compatibilityMatrix[0].materialId = 'material-does-not-exist';

    expect(() => validateApartmentDocument(candidate)).toThrow('references unknown materialId');
  });

  it('builds shared discovery context for planner and runtime consumers', () => {
    const document = validateApartmentDocument(apartmentFixture);
    const discovery = buildCatalogDiscoveryContext(document);

    expect(discovery.assets.length).toBeGreaterThan(0);
    expect(discovery.materials.length).toBeGreaterThan(0);
    expect(discovery.assets.find((asset) => asset.id === 'asset-sofa-2seat')?.discovery.roomFit)
      .toContain('living-room');
    expect(discovery.materials.find((material) => material.id === 'material-upholstery-blue')?.family)
      .toBe('fabric');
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
    expect(migrated.assetCatalog?.[0].finishSlots.map((slot) => slot.slot).sort()).toEqual(['frame', 'upholstery']);
  });

  it('rejects duplicate stable identities via invariant checks', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.entities = [
      {
        id: 'entity-duplicate',
        kind: 'furniture',
        assetId: 'asset-sofa-2seat',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 1, z: 1 },
        rotationDeg: 0,
        materialOverrides: []
      },
      {
        id: 'entity-duplicate',
        kind: 'furniture',
        assetId: 'asset-sofa-2seat',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 2, z: 2 },
        rotationDeg: 0,
        materialOverrides: []
      }
    ];

    expect(() => validateApartmentDocument(candidate)).toThrow('entity.id entity-duplicate must be unique');
  });

  it('rejects dangling referential integrity links', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.constraints = [
      {
        id: 'constraint-1',
        type: 'opening_clearance',
        openingId: 'opening-missing',
        clearanceM: 0.8
      }
    ];

    expect(() => validateApartmentDocument(candidate)).toThrow(
      'constraint constraint-1 openingId opening-missing not found in shell.openings'
    );
  });

  it('rejects invalid revision invariants', () => {
    const candidate = JSON.parse(JSON.stringify(apartmentFixture));
    candidate.snapshot.parentSnapshotId = candidate.snapshot.snapshotId;

    expect(() => validateApartmentDocument(candidate)).toThrow(
      'snapshot.parentSnapshotId must differ from snapshot.snapshotId'
    );
  });

  it('rejects invalid migrated legacy output with explicit reject-incompatible outcome', () => {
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
      history: [
        {
          command: { type: 'add_entity', entity: { id: 'entity-1' } },
          inverse: { type: 'remove_entity', entityId: 'entity-1' },
          recordedAtIso: '2030-01-01T00:00:00.000Z',
          provenance: { actor: 'user' },
          outcome: { status: 'accepted' }
        }
      ]
    };

    const resolution = resolveApartmentDocument(legacy);
    expect(resolution.document).toBeNull();
    expect(resolution.outcome.decision).toBe('reject-incompatible');
    expect(resolution.outcome.sourceSchemaVersion).toBe(LEGACY_SCHEMA_VERSION);
    expect(resolution.outcome.reason).toContain('recordedAtIso must not be after snapshot.capturedAtIso');
  });

  it('returns explicit reject-incompatible outcome for unsupported schema versions', () => {
    const unsupported = { schemaVersion: '2.0.0' };
    const resolution = resolveApartmentDocument(unsupported);
    expect(resolution.document).toBeNull();
    expect(resolution.outcome.decision).toBe('reject-incompatible');
    expect(resolution.outcome.reason).toContain('Unsupported schemaVersion 2.0.0');
  });

  it('quarantines unsupported schema snapshots and preserves last-known-good state', () => {
    const lastKnownGood = validateApartmentDocument(apartmentFixture);
    const candidate = {
      schemaVersion: '2.0.0',
      apartmentId: 'future-doc'
    };

    const outcome = resolveApartmentDocumentCompatibility(candidate, {
      lastKnownGood,
      quarantinedAtIso: '2026-03-25T00:00:00.000Z'
    });

    expect(outcome.status).toBe('quarantined');
    if (outcome.status !== 'quarantined') {
      throw new Error('Expected quarantined outcome');
    }

    expect(outcome.reason).toBe('unsupported-schema-version');
    expect(outcome.schemaVersion).toBe('2.0.0');
    expect(outcome.lastKnownGood).toEqual(lastKnownGood);
    expect(outcome.lastKnownGood).not.toBe(lastKnownGood);
    expect(outcome.quarantinedAtIso).toBe('2026-03-25T00:00:00.000Z');
  });

  it('quarantines invariant-failing migration output without promoting partial state', () => {
    const lastKnownGood = validateApartmentDocument(apartmentFixture);
    const legacyMissingSpaces = {
      schemaVersion: LEGACY_SCHEMA_VERSION,
      apartmentId: 'legacy-missing-spaces',
      metadata: {
        name: 'Legacy Missing Spaces',
        targetAreaM2: 20
      },
      shell: {
        wallHeightM: 2.85,
        wallThicknessM: 0.16,
        floorThicknessM: 0.08,
        ceilingThicknessM: 0.12,
        footprintPx: [
          [0, 0],
          [5, 0],
          [5, 5]
        ],
        openings: []
      },
      spaces: [],
      surfaces: [],
      entities: [],
      constraints: []
    };

    const outcome = resolveApartmentDocumentCompatibility(legacyMissingSpaces, {
      lastKnownGood,
      quarantinedAtIso: '2026-03-25T01:00:00.000Z'
    });

    expect(outcome.status).toBe('quarantined');
    if (outcome.status !== 'quarantined') {
      throw new Error('Expected quarantined outcome');
    }

    expect(outcome.reason).toBe('invariant-validation-failed');
    expect(outcome.message).toContain('spaces must contain at least one item');
    expect(outcome.lastKnownGood).toEqual(lastKnownGood);
    expect(outcome.lastKnownGood?.apartmentId).toBe('viz-on-shenton');
    expect(outcome.quarantinedAtIso).toBe('2026-03-25T01:00:00.000Z');
  });
});
