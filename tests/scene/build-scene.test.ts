import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import { applyApartmentCommand, type ApartmentCommand } from '../../src/domain/apartment-commands';
import { buildApartmentScene } from '../../src/scene/build-scene';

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

describe('buildApartmentScene', () => {
  it('renders committed entities as tagged selectable objects', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());

    const built = buildApartmentScene(withEntity);
    const sofa = built.entityObjects.get('entity-sofa-1');

    expect(sofa).toBeDefined();
    expect(built.selectableObjects).toContain(sofa);
    expect(sofa?.userData.entityId).toBe('entity-sofa-1');
    expect(sofa?.userData.anchorSpaceId).toBe('space-living-dining');
    expect(sofa?.userData.targetIdentity).toMatchObject({
      entityId: 'entity-sofa-1',
      anchorSpaceId: 'space-living-dining',
      assetId: 'asset-sofa-2seat'
    });
    expect(sofa?.position.y).toBeGreaterThan(0.2);
  });

  it('renders a pending preview entity without mutating committed scene state', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    const built = buildApartmentScene(apartment, {
      previewCommand: makeAddSofaCommand()
    });

    expect(built.entityObjects.size).toBe(0);
    expect(built.previewObjects).toHaveLength(1);
    expect(built.previewObjects[0].userData.preview).toMatchObject({
      entityId: 'entity-sofa-1',
      commandType: 'add_entity',
      targetIdentity: {
        entityId: 'entity-sofa-1',
        anchorSpaceId: 'space-living-dining',
        assetId: 'asset-sofa-2seat'
      }
    });
  });

  it('marks the selected entity and exposes selection context for the runtime', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());

    const built = buildApartmentScene(withEntity, {
      selectedEntityId: 'entity-sofa-1',
      previewCommand: {
        type: 'update_entity_transform',
        entityId: 'entity-sofa-1',
        patch: {
          positionM: { x: 2.36, z: -0.03 },
          rotationDeg: 90
        }
      }
    });

    const selected = built.entityObjects.get('entity-sofa-1');

    expect(selected?.userData.selected).toBe(true);
    expect(built.selectionContext).toMatchObject({
      selectedEntityId: 'entity-sofa-1',
      selectedAnchorSpaceId: 'space-living-dining',
      selectedTargetIdentity: {
        entityId: 'entity-sofa-1',
        anchorSpaceId: 'space-living-dining',
        assetId: 'asset-sofa-2seat'
      }
    });
    expect(built.previewObjects).toHaveLength(1);
    expect(built.previewObjects[0].userData.preview.targetIdentity).toMatchObject({
      entityId: 'entity-sofa-1',
      anchorSpaceId: 'space-living-dining',
      assetId: 'asset-sofa-2seat'
    });
    expect(built.previewObjects[0].position.x).toBeCloseTo(2.36, 5);
    expect(built.previewObjects[0].position.z).toBeCloseTo(-0.03, 5);
  });

  it('keeps no-selection context null-safe when selected id is stale', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());

    const built = buildApartmentScene(withEntity, {
      selectedEntityId: 'entity-missing'
    });

    expect(built.selectionContext).toEqual({
      selectedEntityId: null,
      selectedAnchorSpaceId: null,
      selectedAssetId: null,
      selectedTargetIdentity: null
    });
  });

  it('preserves canonical identity semantics across serialize and reload scene rebuilds', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const selectedEntityId = 'entity-sofa-1';

    const initialBuild = buildApartmentScene(withEntity, { selectedEntityId });
    const reloadedDocument = JSON.parse(JSON.stringify(withEntity));
    const reloadedBuild = buildApartmentScene(reloadedDocument, { selectedEntityId });

    const initialSelectedObject = initialBuild.entityObjects.get(selectedEntityId);
    const reloadedSelectedObject = reloadedBuild.entityObjects.get(selectedEntityId);

    expect(initialSelectedObject?.userData).toMatchObject({
      entityId: selectedEntityId,
      anchorSpaceId: 'space-living-dining',
      assetId: 'asset-sofa-2seat',
      selected: true
    });
    expect(reloadedSelectedObject?.userData).toMatchObject({
      entityId: selectedEntityId,
      anchorSpaceId: 'space-living-dining',
      assetId: 'asset-sofa-2seat',
      selected: true
    });
    expect(initialBuild.selectionContext).toEqual(reloadedBuild.selectionContext);
  });
});
