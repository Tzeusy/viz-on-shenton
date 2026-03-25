import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import {
  APARTMENT_COMMAND_VALIDATION_CODES,
  ApartmentCommandValidationError,
  applyApartmentCommand,
  validateApartmentCommand,
  validateApartmentCommandBatch,
  undoLastApartmentCommand,
  type ApartmentCommand
} from '../../src/domain/apartment-commands';

type AddEntityCommand = Extract<ApartmentCommand, { type: 'add_entity' }>;

function makeAddSofaCommand(overrides?: Partial<AddEntityCommand['entity']>): AddEntityCommand {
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

function makeAddCoffeeTableCommand(
  overrides?: Partial<AddEntityCommand['entity']>
): AddEntityCommand {
  return {
    type: 'add_entity',
    entity: {
      id: 'entity-table-1',
      kind: 'furniture',
      assetId: 'asset-coffee-table-round',
      anchorSpaceId: 'space-living-dining',
      positionM: { x: 2.16, z: 0.59 },
      rotationDeg: 0,
      materialOverrides: [],
      ...overrides
    }
  };
}

describe('applyApartmentCommand', () => {
  it('adds an entity and records reversible history', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const updated = applyApartmentCommand(apartment, makeAddSofaCommand());

    expect(updated.entities).toHaveLength(1);
    expect(updated.entities[0]).toMatchObject({
      id: 'entity-sofa-1',
      assetId: 'asset-sofa-2seat'
    });
    expect(updated.history).toBeDefined();
    expect(updated.history).toHaveLength(1);
    expect(updated.history?.[0].command.type).toBe('add_entity');
    expect(updated.history?.[0].provenance.actor).toBe('runtime');
    expect(updated.history?.[0].outcome.status).toBe('accepted');
    expect(updated.history?.[0].recordedAtIso).toMatch(/T.*Z$/);
  });

  it('rejects placements outside the apartment shell', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    try {
      applyApartmentCommand(
        apartment,
        makeAddSofaCommand({ positionM: { x: 10, z: 10 } })
      );
      expect.fail('expected command rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(ApartmentCommandValidationError);
      if (!(error instanceof ApartmentCommandValidationError)) throw error;
      expect(error.payload).toMatchObject({
        code: APARTMENT_COMMAND_VALIDATION_CODES.outsideShell,
        stage: 'constraint',
        summary: expect.stringContaining('outside the apartment shell'),
        entityId: 'entity-sofa-1',
        commandType: 'add_entity'
      });
    }
  });

  it('rejects placements that block an opening clearance zone', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    try {
      applyApartmentCommand(
        apartment,
        makeAddSofaCommand({ positionM: { x: 7.07, z: -3.18 } })
      );
      expect.fail('expected command rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(ApartmentCommandValidationError);
      if (!(error instanceof ApartmentCommandValidationError)) throw error;
      expect(error.payload).toMatchObject({
        code: APARTMENT_COMMAND_VALIDATION_CODES.openingClearanceViolation,
        stage: 'constraint',
        summary: expect.stringContaining('blocked opening clearance'),
        entityId: 'entity-sofa-1',
        spaceId: 'space-living-dining',
        openingId: 'opening-entry',
        commandType: 'add_entity'
      });
    }
  });

  it('supports transform, material, remove, and undo', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const moved = applyApartmentCommand(withEntity, {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1',
      patch: {
        positionM: { x: 2.36, z: -0.03 },
        rotationDeg: 90
      }
    });
    const recolored = applyApartmentCommand(moved, {
      type: 'update_entity_material',
      entityId: 'entity-sofa-1',
      materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
    });
    const removed = applyApartmentCommand(recolored, {
      type: 'remove_entity',
      entityId: 'entity-sofa-1'
    });
    const undone = undoLastApartmentCommand(removed);

    expect(moved.entities[0]).toMatchObject({
      rotationDeg: 90,
      positionM: { x: 2.36, z: -0.03 }
    });
    expect(recolored.entities[0].materialOverrides).toEqual([
      { slot: 'upholstery', colorHex: '#1d4ed8' }
    ]);
    expect(removed.entities).toHaveLength(0);
    expect(undone.entities).toHaveLength(1);
    expect(undone.entities[0].id).toBe('entity-sofa-1');
  });

  it('rejects slot overrides that are not declared on the selected asset', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    try {
      applyApartmentCommand(withEntity, {
        type: 'update_entity_material',
        entityId: 'entity-sofa-1',
        materialOverrides: [{ slot: 'unknown-slot', colorHex: '#ff0000' }]
      });
      expect.fail('expected command rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(ApartmentCommandValidationError);
      if (!(error instanceof ApartmentCommandValidationError)) throw error;
      expect(error.payload).toMatchObject({
        code: APARTMENT_COMMAND_VALIDATION_CODES.unsupportedFinishSlot,
        stage: 'policy',
        commandType: 'update_entity_material',
        assetId: 'asset-sofa-2seat',
        surfaceId: 'unknown-slot'
      });
    }
  });

  it('returns stable schema payloads for unsupported command family', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const result = validateApartmentCommand(apartment, { type: 'teleport_entity' });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toMatchObject({
      code: APARTMENT_COMMAND_VALIDATION_CODES.unsupportedCommandFamily,
      stage: 'schema',
      commandType: 'teleport_entity'
    });
  });

  it('returns schema-stage payload when required fields are missing', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const result = validateApartmentCommand(apartment, {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1'
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toMatchObject({
      code: APARTMENT_COMMAND_VALIDATION_CODES.missingRequiredField,
      stage: 'schema',
      commandType: 'update_entity_transform',
      field: 'patch'
    });
  });

  it('rejects transform patch arrays as schema-invalid objects', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const result = validateApartmentCommand(apartment, {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1',
      patch: []
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toMatchObject({
      code: APARTMENT_COMMAND_VALIDATION_CODES.missingRequiredField,
      stage: 'schema',
      commandType: 'update_entity_transform',
      field: 'patch'
    });
  });

  it('orders batch validation errors deterministically by stage then command index', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const result = validateApartmentCommandBatch(apartment, [
      {
        type: 'update_entity_material',
        entityId: 'entity-missing',
        materialOverrides: []
      },
      {
        type: 'update_entity_transform',
        entityId: 'entity-missing-2'
      }
    ]);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0]).toMatchObject({
      code: APARTMENT_COMMAND_VALIDATION_CODES.missingRequiredField,
      stage: 'schema',
      commandIndex: 1
    });
    expect(result.errors[1]).toMatchObject({
      code: APARTMENT_COMMAND_VALIDATION_CODES.unknownEntity,
      stage: 'existence',
      commandIndex: 0,
      entityId: 'entity-missing'
    });
  });

  it('supports rendering rejection messaging from structured payloads only', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const result = validateApartmentCommand(apartment, {
      type: 'remove_entity',
      entityId: 'entity-not-present'
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    const [first] = result.errors;
    const message = `${first.stage}:${first.code} ${first.summary}`;
    expect(message).toContain('existence:validation.existence.entity_not_found');
    expect(message).toContain('entity-not-present');
  });

  it('rejects material overrides that reference unknown catalog materials', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());

    expect(() =>
      applyApartmentCommand(withEntity, {
        type: 'update_entity_material',
        entityId: 'entity-sofa-1',
        materialOverrides: [{ slot: 'upholstery', materialId: 'material-missing' }]
      })
    ).toThrow('Unknown material material-missing');
  });

  it('rejects incompatible slot/material pairings declared by the compatibility matrix', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());

    expect(() =>
      applyApartmentCommand(withEntity, {
        type: 'update_entity_material',
        entityId: 'entity-sofa-1',
        materialOverrides: [{ slot: 'upholstery', materialId: 'material-table-top-oak' }]
      })
    ).toThrow('is not compatible');
  });

  it('rejects direct color overrides for slots that disallow ad hoc colors', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withTable = applyApartmentCommand(apartment, makeAddCoffeeTableCommand());

    expect(() =>
      applyApartmentCommand(withTable, {
        type: 'update_entity_material',
        entityId: 'entity-table-1',
        materialOverrides: [{ slot: 'top', colorHex: '#d97706' }]
      })
    ).toThrow('does not allow direct color overrides');
  });

  it('replaces an entity asset with reversible history', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(
      apartment,
      makeAddSofaCommand({
        materialOverrides: [
          { slot: 'upholstery', colorHex: '#334155' },
          { slot: 'frame', colorHex: '#64748b' }
        ]
      })
    );

    const replaced = applyApartmentCommand(withEntity, {
      type: 'replace_entity_asset',
      entityId: 'entity-sofa-1',
      assetId: 'asset-coffee-table-round',
      materialOverrides: [{ slot: 'top', materialId: 'material-table-top-oak' }]
    });

    expect(replaced.entities[0]).toMatchObject({
      id: 'entity-sofa-1',
      assetId: 'asset-coffee-table-round',
      materialOverrides: [{ slot: 'top', materialId: 'material-table-top-oak' }]
    });
    expect(replaced.history?.at(-1)?.command.type).toBe('replace_entity_asset');
    expect(replaced.history?.at(-1)?.inverse.type).toBe('replace_entity_asset');

    const undone = undoLastApartmentCommand(replaced);
    expect(undone.entities[0]).toMatchObject({
      id: 'entity-sofa-1',
      assetId: 'asset-sofa-2seat',
      materialOverrides: [
        { slot: 'upholstery', colorHex: '#334155' },
        { slot: 'frame', colorHex: '#64748b' }
      ]
    });
  });

  it('updates a surface finish state with reversible history', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const updated = applyApartmentCommand(apartment, {
      type: 'update_surface_material',
      surfaceId: 'surface-wall-main',
      finishState: [{ slot: 'base', colorHex: '#f1f5f9' }]
    });

    expect(updated.surfaces.find((surface) => surface.id === 'surface-wall-main')?.finishState).toEqual([
      { slot: 'base', colorHex: '#f1f5f9' }
    ]);
    expect(updated.history?.at(-1)?.command.type).toBe('update_surface_material');
    expect(updated.history?.at(-1)?.inverse.type).toBe('update_surface_material');

    const undone = undoLastApartmentCommand(updated);
    expect(undone.surfaces.find((surface) => surface.id === 'surface-wall-main')?.finishState).toEqual([
      { slot: 'base', materialId: 'material-wall-base' }
    ]);
  });

  it('rejects incompatible surface material updates with machine-readable errors', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    let thrown: unknown;
    try {
      applyApartmentCommand(apartment, {
        type: 'update_surface_material',
        surfaceId: 'surface-floor-main',
        finishState: [{ slot: 'base', materialId: 'material-wall-base' }]
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApartmentCommandValidationError);
    if (!(thrown instanceof ApartmentCommandValidationError)) return;
    expect(thrown.payload).toMatchObject({
      code: APARTMENT_COMMAND_VALIDATION_CODES.incompatibleSurfaceMaterial,
      stage: 'policy',
      surfaceId: 'surface-floor-main',
      materialId: 'material-wall-base'
    });
  });

  it('rejects undeclared surface slots with machine-readable errors', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    let thrown: unknown;
    try {
      applyApartmentCommand(apartment, {
        type: 'update_surface_material',
        surfaceId: 'surface-wall-main',
        finishState: [{ slot: 'accent', colorHex: '#111827' }]
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApartmentCommandValidationError);
    if (!(thrown instanceof ApartmentCommandValidationError)) return;
    expect(thrown.payload).toMatchObject({
      code: APARTMENT_COMMAND_VALIDATION_CODES.surfaceSlotUndeclared,
      stage: 'policy',
      surfaceId: 'surface-wall-main',
      slot: 'accent'
    });
  });

  it('applies batch commands atomically and records reversible batch history', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const updated = applyApartmentCommand(apartment, {
      type: 'batch_apply',
      commands: [
        makeAddSofaCommand(),
        {
          type: 'update_entity_material',
          entityId: 'entity-sofa-1',
          materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
        }
      ]
    });

    expect(updated.entities).toHaveLength(1);
    expect(updated.entities[0].materialOverrides).toEqual([{ slot: 'upholstery', colorHex: '#1d4ed8' }]);
    expect(updated.history).toHaveLength(1);
    expect(updated.history?.[0].command.type).toBe('batch_apply');
    expect(updated.history?.[0].inverse.type).toBe('batch_apply');

    const undone = undoLastApartmentCommand(updated);
    expect(undone.entities).toHaveLength(0);
  });

  it('rejects a failing batch atomically with structured error metadata', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    let thrown: unknown;
    try {
      applyApartmentCommand(apartment, {
        type: 'batch_apply',
        commands: [
          makeAddSofaCommand(),
          {
            type: 'update_entity_transform',
            entityId: 'missing-entity',
            patch: {
              positionM: { x: 1, z: 1 }
            }
          }
        ]
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApartmentCommandValidationError);
    if (!(thrown instanceof ApartmentCommandValidationError)) return;
    expect(thrown.payload).toMatchObject({
      code: APARTMENT_COMMAND_VALIDATION_CODES.unknownEntity,
      stage: 'existence',
      entityId: 'missing-entity',
      commandIndex: 1,
      commandType: 'update_entity_transform'
    });
    expect(apartment.entities).toHaveLength(0);
    expect(apartment.history).toEqual([]);
  });

  it('rejects material overrides that reference uncatalogued material IDs', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());

    expect(() =>
      applyApartmentCommand(withEntity, {
        type: 'update_entity_material',
        entityId: 'entity-sofa-1',
        materialOverrides: [{ slot: 'upholstery', materialId: 'material-not-in-catalog' }]
      })
    ).toThrow('Unknown material material-not-in-catalog');
  });

  it('rejects material overrides that violate declared compatibility matrix rules', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());

    expect(() =>
      applyApartmentCommand(withEntity, {
        type: 'update_entity_material',
        entityId: 'entity-sofa-1',
        materialOverrides: [{ slot: 'upholstery', materialId: 'material-floor-base' }]
      })
    ).toThrow('Material material-floor-base is not compatible with asset-sofa-2seat.upholstery');
  });
});
