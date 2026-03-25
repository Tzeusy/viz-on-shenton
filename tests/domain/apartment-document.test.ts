import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument } from '../../src/domain/apartment-document';

describe('validateApartmentDocument', () => {
  it('accepts a minimal apartment document with one space and one opening', () => {
    const document = {
      schemaVersion: '0.1.0',
      apartmentId: 'viz-on-shenton',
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

    expect(document.apartmentId).toBe('viz-on-shenton');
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
    expect(document.waypoints).toBeDefined();
    expect(document.waypoints?.[0]).toMatchObject({
      id: 'waypoint-entry',
      pointPx: [70, 345]
    });
    expect(document.history).toEqual([]);
  });
});
