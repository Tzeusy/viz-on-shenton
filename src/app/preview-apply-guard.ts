import type { ApartmentCommand } from '../domain/apartment-commands';
import type { ApartmentDocument, ApartmentEntity } from '../domain/apartment-document';

export interface PreviewApplyGuard {
  baseRevisionToken: string;
  targetIdentityToken: string | null;
  targetEntityId: string | null;
}

export type PreviewApplyGuardFailureCode =
  | 'stale.target_mismatch'
  | 'stale.base_revision_mismatch'
  | 'stale.target_missing'
  | 'stale.target_identity_mismatch';

export type PreviewApplyGuardValidationResult =
  | { ok: true }
  | {
      ok: false;
      code: PreviewApplyGuardFailureCode;
      message: string;
    };

export function capturePreviewApplyGuard(document: ApartmentDocument, command: ApartmentCommand): PreviewApplyGuard {
  const targetEntityId = extractCommandTargetEntityId(command);

  return {
    baseRevisionToken: computeDocumentRevisionToken(document),
    targetEntityId,
    targetIdentityToken: computeTargetIdentityToken(document, command)
  };
}

export function validatePreviewApplyGuard(
  document: ApartmentDocument,
  command: ApartmentCommand,
  guard: PreviewApplyGuard
): PreviewApplyGuardValidationResult {
  const commandTargetEntityId = extractCommandTargetEntityId(command);
  if (guard.targetEntityId !== commandTargetEntityId) {
    return {
      ok: false,
      code: 'stale.target_mismatch',
      message: 'Preview is stale because the staged target no longer matches this command.'
    };
  }

  const currentTargetIdentityToken = computeTargetIdentityToken(document, command);

  if (guard.targetIdentityToken !== null && currentTargetIdentityToken === null) {
    return {
      ok: false,
      code: 'stale.target_missing',
      message: 'Preview is stale because its target no longer exists. Regenerate preview before apply.'
    };
  }

  if (guard.targetIdentityToken !== currentTargetIdentityToken) {
    return {
      ok: false,
      code: 'stale.target_identity_mismatch',
      message: 'Preview is stale because the target identity changed. Regenerate preview before apply.'
    };
  }

  const currentRevisionToken = computeDocumentRevisionToken(document);
  if (guard.baseRevisionToken !== currentRevisionToken) {
    return {
      ok: false,
      code: 'stale.base_revision_mismatch',
      message: 'Preview is stale because committed state changed. Regenerate preview before apply.'
    };
  }

  return { ok: true };
}

export function computeDocumentRevisionToken(document: ApartmentDocument): string {
  return opaqueToken(document);
}

function computeTargetIdentityToken(document: ApartmentDocument, command: ApartmentCommand): string | null {
  if (command.type === 'add_entity') {
    const existing = document.entities.find((entity) => entity.id === command.entity.id);
    if (existing) {
      return entityIdentityToken(existing);
    }
    return entityIdentityToken(command.entity);
  }

  const targetEntityId = extractCommandTargetEntityId(command);
  if (!targetEntityId) {
    return null;
  }

  const target = document.entities.find((entity) => entity.id === targetEntityId);
  if (!target) {
    return null;
  }

  return entityIdentityToken(target);
}

function extractCommandTargetEntityId(command: ApartmentCommand): string | null {
  switch (command.type) {
    case 'add_entity':
      return command.entity.id;
    case 'update_entity_transform':
    case 'update_entity_material':
    case 'replace_entity_asset':
    case 'remove_entity':
      return command.entityId;
    case 'update_surface_material':
    case 'batch_apply':
      return null;
    default: {
      const exhaustive: never = command;
      throw new Error(`Unsupported ApartmentCommand type in extractCommandTargetEntityId: ${(exhaustive as { type?: string }).type ?? 'unknown'}`);
    }
  }
}

function entityIdentityToken(entity: ApartmentEntity): string {
  return opaqueToken({
    id: entity.id,
    kind: entity.kind,
    assetId: entity.assetId,
    anchorSpaceId: entity.anchorSpaceId,
    positionM: entity.positionM,
    rotationDeg: entity.rotationDeg,
    materialOverrides: [...entity.materialOverrides].sort(compareFinishSlotState)
  });
}

function compareFinishSlotState(
  left: { slot: string; colorHex?: string; materialId?: string },
  right: { slot: string; colorHex?: string; materialId?: string }
): number {
  const slotCompare = compareStrings(left.slot, right.slot);
  if (slotCompare !== 0) return slotCompare;
  const colorCompare = compareStrings(left.colorHex ?? '', right.colorHex ?? '');
  if (colorCompare !== 0) return colorCompare;
  return compareStrings(left.materialId ?? '', right.materialId ?? '');
}

function opaqueToken(value: unknown): string {
  return hashString(stableStringify(value));
}

function stableStringify(value: unknown): string {
  return JSON.stringify(sortJsonValue(value));
}

function compareStrings(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function hashString(input: string): string {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function sortJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortJsonValue(item));
  }

  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) => compareStrings(left, right));
    const sortedObject: Record<string, unknown> = {};
    for (const [key, entryValue] of entries) {
      sortedObject[key] = sortJsonValue(entryValue);
    }
    return sortedObject;
  }

  return value;
}
