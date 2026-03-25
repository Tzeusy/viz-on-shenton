import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { deriveApartmentGeometry } from '../../src/scene/apartment-geometry';
import { validateApartmentDocument } from '../../src/domain/apartment-document';

describe('deriveApartmentGeometry', () => {
  it('derives scale and centroid from the apartment fixture footprint', () => {
    const document = validateApartmentDocument(apartmentFixture);
    const geometry = deriveApartmentGeometry(document);

    expect(geometry.footprintAreaPx2).toBeCloseTo(175162, 4);
    expect(geometry.centroidPx.x).toBeCloseTo(369.2556205112981, 6);
    expect(geometry.centroidPx.y).toBeCloseTo(198.60215115150547, 6);
    expect(geometry.metresPerPixel).toBeCloseTo(0.019847444569434877, 12);
  });
});
