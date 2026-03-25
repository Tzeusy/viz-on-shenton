import * as THREE from 'three';
import type { ApartmentDocument, PointPx, SurfaceKind } from '../domain/apartment-document';
import { applyApartmentCommand, type ApartmentCommand } from '../domain/apartment-commands';
import { deriveApartmentGeometry, pxPointToWorld } from './apartment-geometry';
import { createBaseMaterials } from './materials';
import type { RuntimeTargetIdentity } from './trace-harness';

export interface ApartmentSceneBuildOptions {
  selectedEntityId?: string;
  selectedSurfaceId?: string;
  previewCommand?: ApartmentCommand;
}

export interface ApartmentSelectionContext {
  selectedEntityId: string | null;
  selectedSurfaceId: string | null;
  selectedSurfaceKind: SurfaceKind | null;
  selectedAnchorSpaceId: string | null;
  selectedAssetId: string | null;
  selectedTargetIdentity: RuntimeTargetIdentity | null;
}

function toShape(points: PointPx[], geometry: ReturnType<typeof deriveApartmentGeometry>): THREE.Shape {
  const shape = new THREE.Shape();
  points.forEach((point, index) => {
    const world = pxPointToWorld(point, geometry);
    if (index === 0) {
      shape.moveTo(world.x, world.z);
      return;
    }
    shape.lineTo(world.x, world.z);
  });
  shape.closePath();
  return shape;
}

export function buildApartmentScene(document: ApartmentDocument, options: ApartmentSceneBuildOptions = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf2ede3);
  scene.fog = new THREE.Fog(0xf2ede3, 12, 38);

  const derived = deriveApartmentGeometry(document);
  const materials = createBaseMaterials(document);
  const entityObjects = new Map<string, THREE.Mesh>();
  const selectableObjects: THREE.Object3D[] = [];
  const previewObjects: THREE.Object3D[] = [];

  const hemi = new THREE.HemisphereLight(0xf7f1e8, 0x8d7961, 1.1);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4de, 1.2);
  sun.position.set(9, 16, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun);

  const shellShape = toShape(document.shell.footprintPx, derived);

  const floorGeometry = new THREE.ExtrudeGeometry(shellShape, { depth: document.shell.floorThicknessM, bevelEnabled: false });
  floorGeometry.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeometry, materials.floor);
  const floorSurface = findPrimarySurfaceByKind(document, 'floor');
  floorMesh.userData = {
    surfaceId: floorSurface?.id ?? null,
    surfaceKind: floorSurface?.kind ?? null,
    anchorSpaceId: floorSurface?.anchorSpaceId ?? null,
    selected: floorSurface?.id === options.selectedSurfaceId
  };
  floorMesh.name = 'surface:floor';
  floorMesh.position.y = -document.shell.floorThicknessM;
  floorMesh.receiveShadow = true;
  applySurfaceSelectionVisualState(floorMesh, floorSurface?.id === options.selectedSurfaceId);
  if (floorSurface) {
    selectableObjects.push(floorMesh);
  }
  scene.add(floorMesh);

  const shellGeometry = new THREE.ExtrudeGeometry(shellShape, { depth: document.shell.ceilingThicknessM, bevelEnabled: false });
  shellGeometry.rotateX(-Math.PI / 2);
  const ceilingMesh = new THREE.Mesh(shellGeometry, materials.ceiling);
  const ceilingSurface = findPrimarySurfaceByKind(document, 'ceiling');
  ceilingMesh.userData = {
    surfaceId: ceilingSurface?.id ?? null,
    surfaceKind: ceilingSurface?.kind ?? null,
    anchorSpaceId: ceilingSurface?.anchorSpaceId ?? null,
    selected: ceilingSurface?.id === options.selectedSurfaceId
  };
  ceilingMesh.name = 'surface:ceiling';
  ceilingMesh.position.y = document.shell.wallHeightM;
  ceilingMesh.receiveShadow = true;
  applySurfaceSelectionVisualState(ceilingMesh, ceilingSurface?.id === options.selectedSurfaceId);
  if (ceilingSurface) {
    selectableObjects.push(ceilingMesh);
  }
  scene.add(ceilingMesh);

  const roomGroup = new THREE.Group();
  roomGroup.name = 'room-overlays';
  for (const space of document.spaces) {
    const shape = toShape(space.polygonPx, derived);
    const points = shape.getPoints();
    const buffer = new THREE.BufferGeometry().setFromPoints(
      points.map((point: THREE.Vector2) => new THREE.Vector3(point.x, 0.02, point.y))
    );
    const line = new THREE.LineLoop(buffer, materials.roomLine);
    roomGroup.add(line);
  }
  scene.add(roomGroup);

  if (document.waypoints) {
    const sphereGeometry = new THREE.SphereGeometry(0.12, 16, 16);
    for (const waypoint of document.waypoints) {
      const world = pxPointToWorld(waypoint.pointPx, derived);
      const marker = new THREE.Mesh(sphereGeometry, materials.waypoint);
      marker.position.set(world.x, 0.12, world.z);
      scene.add(marker);
    }
  }

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(16, 64),
    new THREE.MeshStandardMaterial({ color: 0xd6cabc, roughness: 1, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -document.shell.floorThicknessM - 0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  const entityGroup = new THREE.Group();
  entityGroup.name = 'entities';
  for (const entity of document.entities) {
    const mesh = createEntityMesh(document, entity.assetId, entity.materialOverrides, false, entity.id === options.selectedEntityId);
    mesh.name = `entity:${entity.id}`;
    mesh.position.set(entity.positionM.x, mesh.position.y, entity.positionM.z);
    mesh.rotation.y = THREE.MathUtils.degToRad(entity.rotationDeg);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = {
      entityId: entity.id,
      anchorSpaceId: entity.anchorSpaceId,
      assetId: entity.assetId,
      targetIdentity: toRuntimeTargetIdentity(entity),
      selected: entity.id === options.selectedEntityId
    };
    entityObjects.set(entity.id, mesh);
    selectableObjects.push(mesh);
    entityGroup.add(mesh);
  }
  scene.add(entityGroup);

  if (options.previewCommand) {
    const preview = createPreviewObject(document, options.previewCommand);
    if (preview) {
      previewObjects.push(preview);
      scene.add(preview);
    }
  }

  const selectedEntity = options.selectedEntityId
    ? document.entities.find((entity) => entity.id === options.selectedEntityId) ?? null
    : null;
  const selectedSurface = options.selectedSurfaceId
    ? document.surfaces.find((surface) => surface.id === options.selectedSurfaceId) ?? null
    : null;

  return {
    scene,
    derived,
    entityObjects,
    selectableObjects,
    previewObjects,
    selectionContext: {
      selectedEntityId: selectedEntity?.id ?? null,
      selectedSurfaceId: selectedSurface?.id ?? null,
      selectedSurfaceKind: selectedSurface?.kind ?? null,
      selectedAnchorSpaceId: selectedEntity?.anchorSpaceId ?? selectedSurface?.anchorSpaceId ?? null,
      selectedAssetId: selectedEntity?.assetId ?? null,
      selectedTargetIdentity: selectedEntity ? toRuntimeTargetIdentity(selectedEntity) : null
    } satisfies ApartmentSelectionContext
  };
}

function findPrimarySurfaceByKind(
  document: ApartmentDocument,
  kind: SurfaceKind
): ApartmentDocument['surfaces'][number] | undefined {
  return document.surfaces.find((surface) => surface.kind === kind);
}

function applySurfaceSelectionVisualState(mesh: THREE.Mesh, selected: boolean): void {
  if (!selected) return;
  const material = mesh.material;
  if (Array.isArray(material)) return;
  if (material instanceof THREE.MeshStandardMaterial) {
    material.emissive.setHex(0x172554);
    material.emissiveIntensity = 0.28;
  }
}

function toRuntimeTargetIdentity(entity: Pick<ApartmentDocument['entities'][number], 'id' | 'anchorSpaceId' | 'assetId'>): RuntimeTargetIdentity {
  return {
    entityId: entity.id,
    anchorSpaceId: entity.anchorSpaceId,
    assetId: entity.assetId
  };
}

function createEntityMesh(
  document: ApartmentDocument,
  assetId: string,
  materialOverrides: ApartmentDocument['entities'][number]['materialOverrides'],
  isPreview: boolean,
  isSelected: boolean
) {
  const asset = document.assetCatalog?.find((item) => item.id === assetId);
  if (!asset) {
    throw new Error(`Unknown asset ${assetId}`);
  }

  const slotOrder = new Map(asset.finishSlots.map((slot, index) => [slot.slot, index] as const));
  const orderedOverrides = [...materialOverrides].sort((left, right) => {
    const leftOrder = slotOrder.get(left.slot);
    const rightOrder = slotOrder.get(right.slot);
    if (leftOrder === undefined && rightOrder === undefined) return 0;
    if (leftOrder === undefined) return 1;
    if (rightOrder === undefined) return -1;
    return leftOrder - rightOrder;
  });

  const preferredOverride = orderedOverrides.find((override) => override.colorHex || override.materialId);
  const colorOverride = preferredOverride?.colorHex;
  const materialOverride = preferredOverride?.materialId;
  const catalogMaterialColor = materialOverride
    ? document.materialCatalog?.entries.find((entry) => entry.id === materialOverride)?.previewColorHex
    : undefined;
  const material = new THREE.MeshStandardMaterial({
    color: colorOverride
      ? toHexNumber(colorOverride, isPreview ? 0x86a789 : 0xb7926b)
      : catalogMaterialColor
        ? toHexNumber(catalogMaterialColor, isPreview ? 0x86a789 : 0xb7926b)
        : (isPreview ? 0x86a789 : 0xb7926b),
    roughness: isPreview ? 0.35 : 0.72,
    metalness: 0.04,
    transparent: isPreview,
    opacity: isPreview ? 0.45 : 1,
    emissive: isSelected ? 0x172554 : 0x000000,
    emissiveIntensity: isSelected ? 0.28 : 0
  });

  const geometry = new THREE.BoxGeometry(asset.widthM, asset.heightM, asset.depthM);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = asset.heightM / 2;
  return mesh;
}

function toHexNumber(hex: string, fallback: number): number {
  const normalized = hex.startsWith('#') ? hex.slice(1) : hex;
  const value = Number.parseInt(normalized, 16);
  return Number.isFinite(value) ? value : fallback;
}

function createPreviewObject(document: ApartmentDocument, command: ApartmentCommand): THREE.Object3D | null {
  if (command.type === 'remove_entity') {
    const existing = document.entities.find((entity) => entity.id === command.entityId);
    if (!existing) return null;

    const mesh = createEntityMesh(document, existing.assetId, existing.materialOverrides, true, false);
    mesh.name = `preview:${existing.id}`;
    mesh.position.set(existing.positionM.x, mesh.position.y, existing.positionM.z);
    mesh.rotation.y = THREE.MathUtils.degToRad(existing.rotationDeg);
    (mesh.material as THREE.MeshStandardMaterial).color.setHex(0xc2410c);
    mesh.userData = {
      preview: {
        entityId: existing.id,
        commandType: command.type,
        targetIdentity: toRuntimeTargetIdentity(existing)
      }
    };
    return mesh;
  }

  if (command.type === 'update_surface_material' || command.type === 'batch_apply') {
    return null;
  }

  const previewDocument = applyApartmentCommand(document, command);
  const previewEntityId = command.type === 'add_entity' ? command.entity.id : command.entityId;
  const previewEntity = previewDocument.entities.find((entity) => entity.id === previewEntityId);
  if (!previewEntity) return null;

  const mesh = createEntityMesh(document, previewEntity.assetId, previewEntity.materialOverrides, true, false);
  mesh.name = `preview:${previewEntity.id}`;
  mesh.position.set(previewEntity.positionM.x, mesh.position.y, previewEntity.positionM.z);
  mesh.rotation.y = THREE.MathUtils.degToRad(previewEntity.rotationDeg);
  mesh.userData = {
    preview: {
      entityId: previewEntity.id,
      commandType: command.type,
      targetIdentity:
        command.type === 'add_entity'
          ? {
              entityId: command.entity.id,
              anchorSpaceId: command.entity.anchorSpaceId,
              assetId: command.entity.assetId
            }
          : toRuntimeTargetIdentity(previewEntity)
    }
  };
  return mesh;
}
