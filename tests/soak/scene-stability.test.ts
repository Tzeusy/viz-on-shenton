import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import apartmentFixture from '../../public/data/apartment.json';
import { applyApartmentCommand, type ApartmentCommand } from '../../src/domain/apartment-commands';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import { buildApartmentScene } from '../../src/scene/build-scene';
import { disconnectScene, summarizeSceneResources } from '../../src/scene/scene-lifecycle';

const ENTITY_ID = 'entity-sofa-1';
const SOAK_CYCLES = Number(process.env.SOAK_CYCLES ?? '80');

function makeAddSofaCommand(): ApartmentCommand {
  return {
    type: 'add_entity',
    entity: {
      id: ENTITY_ID,
      kind: 'furniture',
      assetId: 'asset-sofa-2seat',
      anchorSpaceId: 'space-living-dining',
      positionM: { x: 3.06, z: 0.59 },
      rotationDeg: 0,
      materialOverrides: []
    }
  };
}

function makePreviewCommand(cycle: number): ApartmentCommand {
  const evenCycle = cycle % 2 === 0;
  return {
    type: 'update_entity_transform',
    entityId: ENTITY_ID,
    patch: evenCycle
      ? { positionM: { x: 2.36, z: -0.03 }, rotationDeg: 90 }
      : { positionM: { x: 3.06, z: 0.59 }, rotationDeg: 0 }
  };
}

describe('scene soak and leak validation', () => {
  it('sustains repeated preview-build-disconnect cycles without invalid selection state', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());

    for (let cycle = 0; cycle < SOAK_CYCLES; cycle += 1) {
      const built = buildApartmentScene(withEntity, {
        selectedEntityId: ENTITY_ID,
        previewCommand: makePreviewCommand(cycle)
      });

      expect(built.selectionContext.selectedEntityId).toBe(ENTITY_ID);
      expect(built.previewObjects).toHaveLength(1);

      const disconnected = disconnectScene(built.scene);
      expect(disconnected.remainingChildren).toBe(0);
      expect(disconnected.disposedGeometryCount).toBe(disconnected.geometryCount);
      expect(disconnected.disposedMaterialCount).toBe(disconnected.materialCount);
    }
  });

  it('keeps per-cycle resource allocation bounded across soak execution', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    let baseline: ReturnType<typeof summarizeSceneResources> | null = null;
    let maxGeometryCount = 0;
    let maxMaterialCount = 0;

    for (let cycle = 0; cycle < SOAK_CYCLES; cycle += 1) {
      const built = buildApartmentScene(withEntity, {
        selectedEntityId: ENTITY_ID,
        previewCommand: makePreviewCommand(cycle)
      });
      const summary = summarizeSceneResources(built.scene);

      if (!baseline) {
        baseline = summary;
      }

      maxGeometryCount = Math.max(maxGeometryCount, summary.geometryCount);
      maxMaterialCount = Math.max(maxMaterialCount, summary.materialCount);

      disconnectScene(built.scene);
    }

    expect(baseline).not.toBeNull();
    if (!baseline) {
      throw new Error('Expected baseline resource summary to be captured');
    }
    expect(maxGeometryCount).toBe(baseline.geometryCount);
    expect(maxMaterialCount).toBe(baseline.materialCount);
  });

  it('cleans up all tracked resources after disconnect', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const built = buildApartmentScene(withEntity, {
      selectedEntityId: ENTITY_ID,
      previewCommand: makePreviewCommand(0)
    });
    const overlayGeometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(0.5, 0.01, 0),
      new THREE.Vector3(0.5, 0.01, 0.5)
    ]);
    const overlayMaterial = new THREE.LineBasicMaterial({ color: '#ffffff' });
    built.scene.add(new THREE.LineLoop(overlayGeometry, overlayMaterial));

    const before = summarizeSceneResources(built.scene);
    expect(before.meshCount).toBeGreaterThan(0);
    expect(before.geometryCount).toBeGreaterThanOrEqual(before.meshCount + 1);

    const disconnected = disconnectScene(built.scene);
    expect(disconnected.disposedGeometryCount).toBe(before.geometryCount);
    expect(disconnected.disposedMaterialCount).toBe(before.materialCount);
    expect(disconnected.remainingChildren).toBe(0);
  });
});
