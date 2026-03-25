import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import { applyApartmentCommand, type ApartmentCommand } from '../../src/domain/apartment-commands';
import {
  capturePreviewApplyGuard,
  computeDocumentRevisionToken,
  validatePreviewApplyGuard
} from '../../src/app/preview-apply-guard';

function makeAddSofaCommand(
  overrides?: Partial<Extract<ApartmentCommand, { type: 'add_entity' }>['entity']>
): ApartmentCommand {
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

describe('preview apply guard', () => {
  it('accepts apply when base revision and target identity are unchanged', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const stagedCommand: ApartmentCommand = {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1',
      patch: {
        positionM: { x: 2.36, z: -0.03 },
        rotationDeg: 90
      }
    };

    const guard = capturePreviewApplyGuard(withEntity, stagedCommand);
    const result = validatePreviewApplyGuard(withEntity, stagedCommand, guard);

    expect(result).toEqual({ ok: true });
  });

  it('rejects apply when committed revision changes after preview staging', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const stagedCommand: ApartmentCommand = {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1',
      patch: {
        positionM: { x: 2.36, z: -0.03 },
        rotationDeg: 90
      }
    };
    const guard = capturePreviewApplyGuard(withEntity, stagedCommand);
    const withUnrelatedMutation = applyApartmentCommand(withEntity, {
      type: 'add_entity',
      entity: {
        id: 'entity-table-2',
        kind: 'furniture',
        assetId: 'asset-coffee-table-round',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 3.05, z: -0.52 },
        rotationDeg: 0,
        materialOverrides: [{ slot: 'top', colorHex: '#d97706' }]
      }
    });

    const result = validatePreviewApplyGuard(withUnrelatedMutation, stagedCommand, guard);

    expect(result).toMatchObject({
      ok: false,
      code: 'stale.base_revision_mismatch'
    });
  });

  it('rejects apply when the staged target identity is replaced before apply', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const stagedCommand: ApartmentCommand = {
      type: 'update_entity_material',
      entityId: 'entity-sofa-1',
      materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
    };
    const stagedGuard = capturePreviewApplyGuard(withEntity, stagedCommand);
    const withoutEntity = applyApartmentCommand(withEntity, {
      type: 'remove_entity',
      entityId: 'entity-sofa-1'
    });
    const withReplacementEntity = applyApartmentCommand(withoutEntity, makeAddSofaCommand({
      positionM: { x: 2.2, z: 0.1 }
    }));
    const rebasedGuard = {
      ...stagedGuard,
      baseRevisionToken: computeDocumentRevisionToken(withReplacementEntity)
    };

    const result = validatePreviewApplyGuard(withReplacementEntity, stagedCommand, rebasedGuard);

    expect(result).toMatchObject({
      ok: false,
      code: 'stale.target_identity_mismatch'
    });
  });

  it('rejects apply when staged guard target and command target diverge', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const stagedCommand: ApartmentCommand = {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1',
      patch: {
        positionM: { x: 2.36, z: -0.03 },
        rotationDeg: 90
      }
    };
    const guard = capturePreviewApplyGuard(withEntity, stagedCommand);
    const driftedCommand: ApartmentCommand = {
      ...stagedCommand,
      entityId: 'entity-table-999'
    };

    const result = validatePreviewApplyGuard(withEntity, driftedCommand, guard);

    expect(result).toMatchObject({
      ok: false,
      code: 'stale.target_mismatch'
    });
  });
});
