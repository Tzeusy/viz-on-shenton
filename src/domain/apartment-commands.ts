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
import { assertMaterialOverridesAreAllowed } from './apartment-document';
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

export type ApartmentCommandValidationStage = 'schema' | 'existence' | 'constraint' | 'policy' | 'commit-eligibility';

export const APARTMENT_COMMAND_VALIDATION_CODES = {
  unsupportedCommandFamily: 'validation.unsupported_command_family',
  missingRequiredField: 'validation.schema.missing_required_field',
  invalidFieldValue: 'validation.schema.invalid_field_value',
  unknownEntity: 'validation.existence.entity_not_found',
  unknownAsset: 'validation.existence.asset_not_found',
  unknownSpace: 'validation.existence.space_not_found',
  unknownOpening: 'validation.existence.opening_not_found',
  outsideShell: 'validation.constraint.outside_shell',
  outsideAnchorSpace: 'validation.constraint.outside_anchor_space',
  openingClearanceViolation: 'validation.constraint.opening_clearance_violation',
  entityOverlap: 'validation.constraint.entity_overlap',
  unsupportedFinishSlot: 'validation.policy.unsupported_finish_slot',
  missingMaterialOverrideValue: 'validation.policy.material_override_missing_value',
  duplicateEntityId: 'validation.commit_eligibility.duplicate_entity_id'
} as const;

export type ApartmentCommandValidationCode =
  typeof APARTMENT_COMMAND_VALIDATION_CODES[keyof typeof APARTMENT_COMMAND_VALIDATION_CODES];

export interface ApartmentCommandValidationPayload {
  code: ApartmentCommandValidationCode;
  stage: ApartmentCommandValidationStage;
  summary: string;
  commandType?: string;
  commandIndex?: number;
  field?: string;
  entityId?: string;
  spaceId?: string;
  assetId?: string;
  surfaceId?: string;
  openingId?: string;
}

export class ApartmentCommandValidationError extends Error {
  readonly payload: ApartmentCommandValidationPayload;
  readonly code: ApartmentCommandValidationCode;
  readonly stage: ApartmentCommandValidationStage;
  readonly summary: string;

  constructor(payload: ApartmentCommandValidationPayload) {
    super(payload.summary);
    this.name = 'ApartmentCommandValidationError';
    this.payload = payload;
    this.code = payload.code;
    this.stage = payload.stage;
    this.summary = payload.summary;
  }
}

type ApartmentCommandValidationResult =
  | { ok: true; command: ApartmentCommand }
  | { ok: false; errors: ApartmentCommandValidationPayload[] };

const VALIDATION_STAGE_ORDER: Record<ApartmentCommandValidationStage, number> = {
  schema: 0,
  existence: 1,
  constraint: 2,
  policy: 3,
  'commit-eligibility': 4
};

export function applyApartmentCommand(document: ApartmentDocument, command: ApartmentCommand): ApartmentDocument {
  const validation = validateApartmentCommand(document, command);
  if (!validation.ok) {
    throw new ApartmentCommandValidationError(validation.errors[0]);
  }

  const next = structuredClone(document) as ApartmentDocument;
  next.history = [...(document.history ?? [])];

  const historyEntry = applyMutableCommand(next, validation.command);
  next.history.push(historyEntry);

  return next;
}

export function validateApartmentCommand(document: ApartmentDocument, command: unknown): ApartmentCommandValidationResult {
  const parsed = parseApartmentCommand(command);
  if (!parsed.ok) {
    return parsed;
  }

  const stagedDocument = structuredClone(document) as ApartmentDocument;
  stagedDocument.history = [...(document.history ?? [])];

  try {
    applyMutableCommand(stagedDocument, parsed.command);
    return parsed;
  } catch (error) {
    if (error instanceof ApartmentCommandValidationError) {
      return {
        ok: false,
        errors: [
          {
            ...error.payload,
            commandType: error.payload.commandType ?? parsed.command.type
          }
        ]
      };
    }
    throw error;
  }
}

export function validateApartmentCommandBatch(document: ApartmentDocument, commands: readonly unknown[]) {
  const stagedDocument = structuredClone(document) as ApartmentDocument;
  stagedDocument.history = [...(document.history ?? [])];
  const errors: ApartmentCommandValidationPayload[] = [];

  commands.forEach((command, commandIndex) => {
    const validation = validateApartmentCommand(stagedDocument, command);
    if (!validation.ok) {
      errors.push(...validation.errors.map((payload) => ({ ...payload, commandIndex })));
      return;
    }
    applyMutableCommand(stagedDocument, validation.command);
  });

  if (errors.length === 0) {
    return { ok: true as const };
  }

  return { ok: false as const, errors: sortApartmentCommandValidationErrors(errors) };
}

export function sortApartmentCommandValidationErrors(
  errors: readonly ApartmentCommandValidationPayload[]
): ApartmentCommandValidationPayload[] {
  return [...errors].sort((left, right) => {
    const stageOrder = VALIDATION_STAGE_ORDER[left.stage] - VALIDATION_STAGE_ORDER[right.stage];
    if (stageOrder !== 0) return stageOrder;
    const commandOrder = (left.commandIndex ?? -1) - (right.commandIndex ?? -1);
    if (commandOrder !== 0) return commandOrder;
    const entityOrder = compareLex(left.entityId ?? '', right.entityId ?? '');
    if (entityOrder !== 0) return entityOrder;
    const spaceOrder = compareLex(left.spaceId ?? '', right.spaceId ?? '');
    if (spaceOrder !== 0) return spaceOrder;
    const assetOrder = compareLex(left.assetId ?? '', right.assetId ?? '');
    if (assetOrder !== 0) return assetOrder;
    const surfaceOrder = compareLex(left.surfaceId ?? '', right.surfaceId ?? '');
    if (surfaceOrder !== 0) return surfaceOrder;
    const openingOrder = compareLex(left.openingId ?? '', right.openingId ?? '');
    if (openingOrder !== 0) return openingOrder;
    const fieldOrder = compareLex(left.field ?? '', right.field ?? '');
    if (fieldOrder !== 0) return fieldOrder;
    const codeOrder = compareLex(left.code, right.code);
    if (codeOrder !== 0) return codeOrder;
    return compareLex(left.summary, right.summary);
  });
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
      if (document.entities.some((entity) => entity.id === command.entity.id)) {
        throw validationError({
          code: APARTMENT_COMMAND_VALIDATION_CODES.duplicateEntityId,
          stage: 'commit-eligibility',
          summary: `Entity ${command.entity.id} already exists`,
          commandType: command.type,
          entityId: command.entity.id
        });
      }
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
        throw validationError({
          code: APARTMENT_COMMAND_VALIDATION_CODES.unknownEntity,
          stage: 'existence',
          summary: `Entity ${command.entityId} was not found`,
          commandType: command.type,
          entityId: command.entityId
        });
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
      const commandType = (exhaustive as { type?: string }).type ?? 'unknown';
      throw validationError({
        code: APARTMENT_COMMAND_VALIDATION_CODES.unsupportedCommandFamily,
        stage: 'schema',
        summary: `Unsupported command family ${commandType}`,
        commandType
      });
    }
  }
}

function ensureMaterialOverridesAreAllowed(
  document: ApartmentDocument,
  assetId: string,
  materialOverrides: ApartmentEntity['materialOverrides']
) {
  const asset = requireAsset(document, assetId);
  const allowedSlots = new Set(asset.finishSlots.map((slot) => slot.slot));

  for (const override of materialOverrides) {
    if (!allowedSlots.has(override.slot)) {
      throw validationError({
        code: APARTMENT_COMMAND_VALIDATION_CODES.unsupportedFinishSlot,
        stage: 'policy',
        summary: `Asset ${asset.id} does not support finish slot ${override.slot}`,
        assetId: asset.id,
        surfaceId: override.slot
      });
    }
    if (!override.colorHex && !override.materialId) {
      throw validationError({
        code: APARTMENT_COMMAND_VALIDATION_CODES.missingMaterialOverrideValue,
        stage: 'policy',
        summary: `Finish slot ${override.slot} must declare colorHex or materialId`,
        assetId: asset.id,
        surfaceId: override.slot
      });
    }
  }

  assertMaterialOverridesAreAllowed(document, assetId, materialOverrides);
}

function findEntity(document: ApartmentDocument, entityId: string): ApartmentEntity {
  const entity = document.entities.find((item) => item.id === entityId);
  if (!entity) {
    throw validationError({
      code: APARTMENT_COMMAND_VALIDATION_CODES.unknownEntity,
      stage: 'existence',
      summary: `Entity ${entityId} was not found`,
      entityId
    });
  }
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
      throw validationError({
        code: APARTMENT_COMMAND_VALIDATION_CODES.openingClearanceViolation,
        stage: 'constraint',
        summary: `Entity ${entity.id} violates blocked opening clearance for ${opening.id}`,
        entityId: entity.id,
        spaceId: entity.anchorSpaceId,
        openingId: opening.id
      });
    }
  }

  if (!pointInPolygon(entity.positionM, shellPolygon)) {
    throw validationError({
      code: APARTMENT_COMMAND_VALIDATION_CODES.outsideShell,
      stage: 'constraint',
      summary: `Entity ${entity.id} is outside the apartment shell`,
      entityId: entity.id
    });
  }

  if (!pointInPolygon(entity.positionM, spacePolygon)) {
    throw validationError({
      code: APARTMENT_COMMAND_VALIDATION_CODES.outsideAnchorSpace,
      stage: 'constraint',
      summary: `Entity ${entity.id} is outside anchor space ${anchorSpace.id}`,
      entityId: entity.id,
      spaceId: anchorSpace.id
    });
  }

  const entityBounds = entityFootprintBounds(entity, asset);
  for (const existing of document.entities) {
    if (existing.id === ignoreEntityId || existing.id === entity.id) continue;
    const existingAsset = requireAsset(document, existing.assetId);
    const existingBounds = entityFootprintBounds(existing, existingAsset);
    if (rectanglesOverlap(entityBounds, existingBounds)) {
      throw validationError({
        code: APARTMENT_COMMAND_VALIDATION_CODES.entityOverlap,
        stage: 'constraint',
        summary: `Entity ${entity.id} overlaps existing entity ${existing.id}`,
        entityId: entity.id
      });
    }
  }
}

function requireAsset(document: ApartmentDocument, assetId: string): AssetDefinition {
  const asset = document.assetCatalog?.find((item) => item.id === assetId);
  if (!asset) {
    throw validationError({
      code: APARTMENT_COMMAND_VALIDATION_CODES.unknownAsset,
      stage: 'existence',
      summary: `Asset ${assetId} was not found`,
      assetId
    });
  }
  return asset;
}

function requireSpace(spaces: Space[], spaceId: string): Space {
  const space = spaces.find((item) => item.id === spaceId);
  if (!space) {
    throw validationError({
      code: APARTMENT_COMMAND_VALIDATION_CODES.unknownSpace,
      stage: 'existence',
      summary: `Space ${spaceId} was not found`,
      spaceId
    });
  }
  return space;
}

function requireOpening(openings: Opening[], openingId: string): Opening {
  const opening = openings.find((item) => item.id === openingId);
  if (!opening) {
    throw validationError({
      code: APARTMENT_COMMAND_VALIDATION_CODES.unknownOpening,
      stage: 'existence',
      summary: `Opening ${openingId} was not found`,
      openingId
    });
  }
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
    throw validationError({
      code: APARTMENT_COMMAND_VALIDATION_CODES.invalidFieldValue,
      stage: 'schema',
      summary: `Rotation ${rotationDeg} is unsupported; use 0/90/180/270`,
      field: 'rotationDeg'
    });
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

function parseApartmentCommand(command: unknown): ApartmentCommandValidationResult {
  if (!isRecord(command)) {
    return failure({
      code: APARTMENT_COMMAND_VALIDATION_CODES.missingRequiredField,
      stage: 'schema',
      summary: 'Command must be an object',
      field: 'command'
    });
  }

  const commandType = command.type;
  if (typeof commandType !== 'string' || commandType.length === 0) {
    return failure({
      code: APARTMENT_COMMAND_VALIDATION_CODES.missingRequiredField,
      stage: 'schema',
      summary: 'Command type is required',
      field: 'type'
    });
  }

  switch (commandType) {
    case 'add_entity': {
      const entity = command.entity;
      if (!isRecord(entity)) {
        return missingField('entity', commandType);
      }
      if (typeof entity.id !== 'string' || entity.id.length === 0) {
        return missingField('entity.id', commandType);
      }
      if (typeof entity.kind !== 'string' || entity.kind.length === 0) {
        return missingField('entity.kind', commandType);
      }
      if (typeof entity.assetId !== 'string' || entity.assetId.length === 0) {
        return missingField('entity.assetId', commandType);
      }
      if (typeof entity.anchorSpaceId !== 'string' || entity.anchorSpaceId.length === 0) {
        return missingField('entity.anchorSpaceId', commandType);
      }
      if (!isPosition(entity.positionM)) {
        return invalidValue('entity.positionM', commandType, 'Entity position must include finite x/z coordinates');
      }
      if (typeof entity.rotationDeg !== 'number' || !Number.isFinite(entity.rotationDeg)) {
        return invalidValue('entity.rotationDeg', commandType, 'Entity rotation must be a finite number');
      }
      if (!Array.isArray(entity.materialOverrides)) {
        return invalidValue('entity.materialOverrides', commandType, 'Material overrides must be an array');
      }
      for (let index = 0; index < entity.materialOverrides.length; index += 1) {
        const override = entity.materialOverrides[index];
        if (!isRecord(override) || typeof override.slot !== 'string' || override.slot.length === 0) {
          return invalidValue(`entity.materialOverrides[${index}].slot`, commandType, 'Material override slot is required');
        }
      }
      return { ok: true, command: command as ApartmentCommand };
    }
    case 'update_entity_transform': {
      if (typeof command.entityId !== 'string' || command.entityId.length === 0) {
        return missingField('entityId', commandType);
      }
      if (!isRecord(command.patch)) {
        return missingField('patch', commandType);
      }
      const patch = command.patch;
      const hasPosition = patch.positionM !== undefined;
      const hasRotation = patch.rotationDeg !== undefined;
      const hasAnchor = patch.anchorSpaceId !== undefined;
      if (!hasPosition && !hasRotation && !hasAnchor) {
        return invalidValue('patch', commandType, 'Transform patch must contain at least one field');
      }
      if (hasPosition && !isPosition(patch.positionM)) {
        return invalidValue('patch.positionM', commandType, 'Transform position must include finite x/z coordinates');
      }
      if (hasRotation && (typeof patch.rotationDeg !== 'number' || !Number.isFinite(patch.rotationDeg))) {
        return invalidValue('patch.rotationDeg', commandType, 'Transform rotation must be a finite number');
      }
      if (hasAnchor && (typeof patch.anchorSpaceId !== 'string' || patch.anchorSpaceId.length === 0)) {
        return invalidValue('patch.anchorSpaceId', commandType, 'Transform anchorSpaceId must be a non-empty string');
      }
      return { ok: true, command: command as ApartmentCommand };
    }
    case 'update_entity_material': {
      if (typeof command.entityId !== 'string' || command.entityId.length === 0) {
        return missingField('entityId', commandType);
      }
      if (!Array.isArray(command.materialOverrides)) {
        return invalidValue('materialOverrides', commandType, 'Material overrides must be an array');
      }
      for (let index = 0; index < command.materialOverrides.length; index += 1) {
        const override = command.materialOverrides[index];
        if (!isRecord(override) || typeof override.slot !== 'string' || override.slot.length === 0) {
          return invalidValue(`materialOverrides[${index}].slot`, commandType, 'Material override slot is required');
        }
      }
      return { ok: true, command: command as ApartmentCommand };
    }
    case 'remove_entity': {
      if (typeof command.entityId !== 'string' || command.entityId.length === 0) {
        return missingField('entityId', commandType);
      }
      return { ok: true, command: command as ApartmentCommand };
    }
    default:
      return failure({
        code: APARTMENT_COMMAND_VALIDATION_CODES.unsupportedCommandFamily,
        stage: 'schema',
        summary: `Unsupported command family ${commandType}`,
        commandType
      });
  }
}

function failure(payload: ApartmentCommandValidationPayload): ApartmentCommandValidationResult {
  return { ok: false, errors: [payload] };
}

function missingField(field: string, commandType: string): ApartmentCommandValidationResult {
  return failure({
    code: APARTMENT_COMMAND_VALIDATION_CODES.missingRequiredField,
    stage: 'schema',
    summary: `Missing required field ${field}`,
    commandType,
    field
  });
}

function invalidValue(field: string, commandType: string, summary: string): ApartmentCommandValidationResult {
  return failure({
    code: APARTMENT_COMMAND_VALIDATION_CODES.invalidFieldValue,
    stage: 'schema',
    summary,
    commandType,
    field
  });
}

function validationError(payload: ApartmentCommandValidationPayload): ApartmentCommandValidationError {
  return new ApartmentCommandValidationError(payload);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function compareLex(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function isPosition(value: unknown): value is { x: number; z: number } {
  return isRecord(value) &&
    typeof value.x === 'number' &&
    Number.isFinite(value.x) &&
    typeof value.z === 'number' &&
    Number.isFinite(value.z);
}
