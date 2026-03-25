import type {
  ApartmentConstraint,
  ApartmentDocument,
  ApartmentEntity,
  ApartmentHistoryEntry,
  AssetDefinition,
  Opening,
  PointPx,
  Space
} from './apartment-document';
import { deriveApartmentGeometry, pxPointToWorld } from '../scene/apartment-geometry';

export type ApartmentCommand =
  | {
      type: 'add_entity';
      entity: ApartmentEntity;
    }
  | {
      type: 'update_entity_transform';
      entityId: string;
      patch: {
        positionM?: { x: number; z: number };
        rotationDeg?: number;
        anchorSpaceId?: string;
      };
    }
  | {
      type: 'update_entity_material';
      entityId: string;
      materialOverrides: ApartmentEntity['materialOverrides'];
    }
  | {
      type: 'remove_entity';
      entityId: string;
    };

export function applyApartmentCommand(document: ApartmentDocument, command: ApartmentCommand): ApartmentDocument {
  const next = structuredClone(document) as ApartmentDocument;
  next.history = [...(document.history ?? [])];

  const historyEntry = applyMutableCommand(next, command);
  next.history.push(historyEntry);

  return next;
}

export function undoLastApartmentCommand(document: ApartmentDocument): ApartmentDocument {
  const next = structuredClone(document) as ApartmentDocument;
  const history = [...(next.history ?? [])];
  const entry = history.pop();
  if (!entry) return next;

  next.history = history;
  applyMutableCommand(next, entry.inverse as ApartmentCommand);
  return next;
}

function applyMutableCommand(document: ApartmentDocument, command: ApartmentCommand): ApartmentHistoryEntry {
  const recordedAtIso = new Date().toISOString();

  switch (command.type) {
    case 'add_entity': {
      ensureEntityCanBePlaced(document, command.entity);
      ensureMaterialOverridesAreAllowed(document, command.entity.assetId, command.entity.materialOverrides);
      document.entities.push(structuredClone(command.entity));
      return {
        command,
        inverse: { type: 'remove_entity', entityId: command.entity.id },
        recordedAtIso,
        provenance: {
          actor: 'runtime',
          structuredPlanSummary: 'Deterministic command application'
        },
        outcome: {
          status: 'accepted'
        }
      };
    }
    case 'update_entity_transform': {
      const entity = findEntity(document, command.entityId);
      const previous = structuredClone(entity);
      if (command.patch.positionM) entity.positionM = structuredClone(command.patch.positionM);
      if (typeof command.patch.rotationDeg === 'number') entity.rotationDeg = command.patch.rotationDeg;
      if (command.patch.anchorSpaceId) entity.anchorSpaceId = command.patch.anchorSpaceId;
      ensureEntityCanBePlaced(document, entity, entity.id);
      return {
        command,
        inverse: {
          type: 'update_entity_transform',
          entityId: entity.id,
          patch: {
            positionM: previous.positionM,
            rotationDeg: previous.rotationDeg,
            anchorSpaceId: previous.anchorSpaceId
          }
        },
        recordedAtIso,
        provenance: {
          actor: 'runtime',
          structuredPlanSummary: 'Deterministic command application'
        },
        outcome: {
          status: 'accepted'
        }
      };
    }
    case 'update_entity_material': {
      const entity = findEntity(document, command.entityId);
      ensureMaterialOverridesAreAllowed(document, entity.assetId, command.materialOverrides);
      const previous = structuredClone(entity.materialOverrides);
      entity.materialOverrides = structuredClone(command.materialOverrides);
      return {
        command,
        inverse: {
          type: 'update_entity_material',
          entityId: entity.id,
          materialOverrides: previous
        },
        recordedAtIso,
        provenance: {
          actor: 'runtime',
          structuredPlanSummary: 'Deterministic command application'
        },
        outcome: {
          status: 'accepted'
        }
      };
    }
    case 'remove_entity': {
      const index = document.entities.findIndex((entity) => entity.id === command.entityId);
      if (index < 0) {
        throw new Error(`Unknown entity ${command.entityId}`);
      }
      const [removed] = document.entities.splice(index, 1);
      return {
        command,
        inverse: { type: 'add_entity', entity: removed },
        recordedAtIso,
        provenance: {
          actor: 'runtime',
          structuredPlanSummary: 'Deterministic command application'
        },
        outcome: {
          status: 'accepted'
        }
      };
    }
    default: {
      const exhaustive: never = command;
      throw new Error(`Unsupported command ${(exhaustive as { type: string }).type}`);
    }
  }
}

function ensureMaterialOverridesAreAllowed(
  document: ApartmentDocument,
  assetId: string,
  materialOverrides: ApartmentEntity['materialOverrides']
) {
  const asset = requireAsset(document, assetId);
  const allowedSlots = new Set(asset.finishSlots);

  for (const override of materialOverrides) {
    if (!allowedSlots.has(override.slot)) {
      throw new Error(`Asset ${asset.id} does not support finish slot ${override.slot}`);
    }
    if (!override.colorHex && !override.materialId) {
      throw new Error(`Finish slot ${override.slot} must declare colorHex or materialId`);
    }
  }
}

function findEntity(document: ApartmentDocument, entityId: string): ApartmentEntity {
  const entity = document.entities.find((item) => item.id === entityId);
  if (!entity) throw new Error(`Unknown entity ${entityId}`);
  return entity;
}

function ensureEntityCanBePlaced(document: ApartmentDocument, entity: ApartmentEntity, ignoreEntityId?: string) {
  const asset = requireAsset(document, entity.assetId);
  const anchorSpace = requireSpace(document.spaces, entity.anchorSpaceId);
  const geometry = deriveApartmentGeometry(document);
  const shellPolygon = document.shell.footprintPx.map((point) => pxPointToWorld(point, geometry));
  const spacePolygon = anchorSpace.polygonPx.map((point) => pxPointToWorld(point, geometry));

  for (const constraint of document.constraints) {
    if (constraint.type !== 'opening_clearance') continue;
    const opening = requireOpening(document.shell.openings, constraint.openingId);
    const segment = openingSegmentWorld(document.shell.footprintPx, opening, geometry);
    const distance = pointToSegmentDistance(entity.positionM, segment.from, segment.to);
    if (distance < constraint.clearanceM) {
      throw new Error(`Entity ${entity.id} violates blocked opening clearance for ${opening.id}`);
    }
  }

  if (!pointInPolygon(entity.positionM, shellPolygon)) {
    throw new Error(`Entity ${entity.id} is outside the apartment shell`);
  }

  if (!pointInPolygon(entity.positionM, spacePolygon)) {
    throw new Error(`Entity ${entity.id} is outside anchor space ${anchorSpace.id}`);
  }

  const entityBounds = entityFootprintBounds(entity, asset);
  for (const existing of document.entities) {
    if (existing.id === ignoreEntityId || existing.id === entity.id) continue;
    const existingAsset = requireAsset(document, existing.assetId);
    const existingBounds = entityFootprintBounds(existing, existingAsset);
    if (rectanglesOverlap(entityBounds, existingBounds)) {
      throw new Error(`Entity ${entity.id} overlaps existing entity ${existing.id}`);
    }
  }
}

function requireAsset(document: ApartmentDocument, assetId: string): AssetDefinition {
  const asset = document.assetCatalog?.find((item) => item.id === assetId);
  if (!asset) throw new Error(`Unknown asset ${assetId}`);
  return asset;
}

function requireSpace(spaces: Space[], spaceId: string): Space {
  const space = spaces.find((item) => item.id === spaceId);
  if (!space) throw new Error(`Unknown space ${spaceId}`);
  return space;
}

function requireOpening(openings: Opening[], openingId: string): Opening {
  const opening = openings.find((item) => item.id === openingId);
  if (!opening) throw new Error(`Unknown opening ${openingId}`);
  return opening;
}

function openingSegmentWorld(footprintPx: PointPx[], opening: Opening, geometry: ReturnType<typeof deriveApartmentGeometry>) {
  const edgeFromPx = footprintPx[opening.edgeIndex];
  const edgeToPx = footprintPx[(opening.edgeIndex + 1) % footprintPx.length];
  const edgeFrom = pxPointToWorld(edgeFromPx, geometry);
  const edgeTo = pxPointToWorld(edgeToPx, geometry);

  return {
    from: interpolatePoint(edgeFrom, edgeTo, opening.startRatio),
    to: interpolatePoint(edgeFrom, edgeTo, opening.endRatio)
  };
}

function interpolatePoint(
  from: { x: number; z: number },
  to: { x: number; z: number },
  ratio: number
): { x: number; z: number } {
  return {
    x: from.x + (to.x - from.x) * ratio,
    z: from.z + (to.z - from.z) * ratio
  };
}

function entityFootprintBounds(entity: ApartmentEntity, asset: AssetDefinition) {
  const rotation = normalizeRotation(entity.rotationDeg);
  const swapAxes = rotation === 90 || rotation === 270;
  const width = swapAxes ? asset.depthM : asset.widthM;
  const depth = swapAxes ? asset.widthM : asset.depthM;

  return {
    minX: entity.positionM.x - width / 2,
    maxX: entity.positionM.x + width / 2,
    minZ: entity.positionM.z - depth / 2,
    maxZ: entity.positionM.z + depth / 2
  };
}

function normalizeRotation(rotationDeg: number): number {
  const normalized = ((rotationDeg % 360) + 360) % 360;
  if (![0, 90, 180, 270].includes(normalized)) {
    throw new Error(`Rotation ${rotationDeg} is unsupported; use 0/90/180/270`);
  }
  return normalized;
}

function rectanglesOverlap(
  a: { minX: number; maxX: number; minZ: number; maxZ: number },
  b: { minX: number; maxX: number; minZ: number; maxZ: number }
) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function pointInPolygon(point: { x: number; z: number }, polygon: Array<{ x: number; z: number }>) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const zi = polygon[i].z;
    const xj = polygon[j].x;
    const zj = polygon[j].z;

    const intersects = (zi > point.z) !== (zj > point.z) &&
      point.x < ((xj - xi) * (point.z - zi)) / (zj - zi + 1e-12) + xi;

    if (intersects) inside = !inside;
  }
  return inside;
}

function pointToSegmentDistance(
  point: { x: number; z: number },
  from: { x: number; z: number },
  to: { x: number; z: number }
) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq < 1e-9) {
    return Math.hypot(point.x - from.x, point.z - from.z);
  }
  const t = Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.z - from.z) * dz) / lengthSq));
  const projectedX = from.x + dx * t;
  const projectedZ = from.z + dz * t;
  return Math.hypot(point.x - projectedX, point.z - projectedZ);
}
