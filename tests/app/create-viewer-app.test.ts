import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { applyApartmentCommand, type ApartmentCommand } from '../../src/domain/apartment-commands';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import { derivePreviewForContext } from '../../src/app/create-viewer-app';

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

describe('derivePreviewForContext', () => {
  it('returns stale-context recovery messaging when selected identity no longer exists', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    const result = derivePreviewForContext(apartment, 'entity-no-longer-exists');

    expect(result.status).toBe('error');
    if (result.status !== 'error') {
      return;
    }
    expect(result.staleContext).toBe(true);
    expect(result.errorMessage).toContain('stale');
    expect(result.errorMessage).toContain('Re-select');
    expect(result.errorMessage).toContain('re-preview');
  });

  it('keeps canonical target identity when deriving previews for committed selections', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());

    const result = derivePreviewForContext(withEntity, 'entity-sofa-1');

    expect(result.status).toBe('success');
    if (result.status !== 'success') {
      return;
    }
    expect(result.command.type).toMatch(/update_entity_/);
    expect(result.command.type).not.toBe('add_entity');
    if (result.command.type === 'update_entity_material' || result.command.type === 'update_entity_transform') {
      expect(result.command.entityId).toBe('entity-sofa-1');
    }
  });

  it('derives deterministic surface preview commands for selected surfaces', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    const result = derivePreviewForContext(apartment, undefined, 'surface-wall-main');

    expect(result.status).toBe('success');
    if (result.status !== 'success') {
      return;
    }
    expect(result.command).toMatchObject({
      type: 'update_surface_material',
      surfaceId: 'surface-wall-main'
    });
  });

  it('returns stale-context messaging when selected surface no longer exists', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    const result = derivePreviewForContext(apartment, undefined, 'surface-gone');

    expect(result.status).toBe('error');
    if (result.status !== 'error') {
      return;
    }
    expect(result.staleContext).toBe(true);
    expect(result.errorMessage).toContain('stale');
    expect(result.errorMessage).toContain('surface');
  });
});
