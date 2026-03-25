import type { ApartmentDocument, ApartmentHistoryEntry } from '../domain/apartment-document';
import { applyApartmentCommand, undoLastApartmentCommand, type ApartmentCommand } from '../domain/apartment-commands';

export const PREVIEW_STALE_MESSAGE = 'Preview is stale because committed state changed. Re-preview before applying.';
export const PREVIEW_POLICY_DRIFT_CODE = 'stale.policy_revision_mismatch' as const;
export const PREVIEW_POLICY_DRIFT_MESSAGE =
  'No changes were committed because active catalog policy changed during this request cycle. Refresh preview before applying.';

export interface ReviewFlowState {
  previewCommand?: ApartmentCommand;
  previewBaseRevision?: string;
  previewPolicyRevisionId?: string;
  previewError: string | null;
  previewErrorCode?: string;
  redoStack: ApartmentHistoryEntry[];
}

export interface ReviewFlowPreviewMetadata {
  policyRevisionId?: string;
}

export interface ReviewFlowApplyOptions {
  currentPolicyRevisionId?: string;
}

export interface ReviewFlowMutation {
  document: ApartmentDocument;
  state: ReviewFlowState;
  committedCommand?: ApartmentCommand;
  redoneCommand?: ApartmentCommand;
}

export interface ReviewFlowUndoMutation {
  document: ApartmentDocument;
  state: ReviewFlowState;
  undone: boolean;
}

export function createReviewFlowState(): ReviewFlowState {
  return {
    previewError: null,
    redoStack: []
  };
}

export function stageReviewPreview(
  state: ReviewFlowState,
  document: ApartmentDocument,
  command: ApartmentCommand | undefined,
  blockedReason?: string,
  metadata?: ReviewFlowPreviewMetadata
): ReviewFlowState {
  if (!command) {
    return {
      ...state,
      previewCommand: undefined,
      previewBaseRevision: undefined,
      previewPolicyRevisionId: undefined,
      previewError: blockedReason ?? null,
      previewErrorCode: undefined
    };
  }

  return {
    ...state,
    previewCommand: structuredClone(command),
    previewBaseRevision: deriveReviewRevision(document),
    previewPolicyRevisionId: metadata?.policyRevisionId,
    previewError: null,
    previewErrorCode: undefined
  };
}

export function clearReviewPreview(state: ReviewFlowState): ReviewFlowState {
  return {
    ...state,
    previewCommand: undefined,
    previewBaseRevision: undefined,
    previewPolicyRevisionId: undefined,
    previewError: null,
    previewErrorCode: undefined
  };
}

export function applyStagedReviewPreview(
  state: ReviewFlowState,
  document: ApartmentDocument,
  options: ReviewFlowApplyOptions = {}
): ReviewFlowMutation {
  if (!state.previewCommand) {
    return { document, state };
  }

  if (state.previewBaseRevision && state.previewBaseRevision !== deriveReviewRevision(document)) {
    return {
      document,
      state: {
        ...state,
        previewCommand: undefined,
        previewBaseRevision: undefined,
        previewPolicyRevisionId: undefined,
        previewError: PREVIEW_STALE_MESSAGE,
        previewErrorCode: 'stale.base_revision_mismatch'
      }
    };
  }

  if (
    state.previewPolicyRevisionId !== undefined &&
    options.currentPolicyRevisionId !== undefined &&
    state.previewPolicyRevisionId !== options.currentPolicyRevisionId
  ) {
    return {
      document,
      state: {
        ...state,
        previewCommand: undefined,
        previewBaseRevision: undefined,
        previewPolicyRevisionId: undefined,
        previewError: PREVIEW_POLICY_DRIFT_MESSAGE,
        previewErrorCode: PREVIEW_POLICY_DRIFT_CODE
      }
    };
  }

  try {
    const committedCommand = state.previewCommand;
    const nextDocument = applyApartmentCommand(document, committedCommand);
    return {
      document: nextDocument,
      committedCommand,
      state: {
        ...state,
        previewCommand: undefined,
        previewBaseRevision: undefined,
        previewPolicyRevisionId: undefined,
        previewError: null,
        previewErrorCode: undefined,
        redoStack: []
      }
    };
  } catch (error) {
    return {
      document,
      state: {
        ...state,
        previewCommand: undefined,
        previewBaseRevision: undefined,
        previewPolicyRevisionId: undefined,
        previewError: formatApplyRejectedMessage(error),
        previewErrorCode: 'apply.validation_rejected'
      }
    };
  }
}

export function undoCommittedReviewCommand(state: ReviewFlowState, document: ApartmentDocument): ReviewFlowUndoMutation {
  const history = document.history ?? [];
  const entry = history.at(-1);
  if (!entry) {
    return { document, state, undone: false };
  }

  const nextDocument = undoLastApartmentCommand(document);
  return {
    document: nextDocument,
    undone: true,
    state: {
      ...state,
      previewCommand: undefined,
      previewBaseRevision: undefined,
      previewPolicyRevisionId: undefined,
      previewError: null,
      previewErrorCode: undefined,
      redoStack: [...state.redoStack, structuredClone(entry)]
    }
  };
}

export function redoCommittedReviewCommand(state: ReviewFlowState, document: ApartmentDocument): ReviewFlowMutation {
  const entry = state.redoStack.at(-1);
  if (!entry) {
    return { document, state };
  }

  try {
    const redoneCommand = historyCommandToApartmentCommand(entry);
    const nextDocument = applyApartmentCommand(document, redoneCommand);
    return {
      document: nextDocument,
      redoneCommand,
      state: {
        ...state,
        previewCommand: undefined,
        previewBaseRevision: undefined,
        previewPolicyRevisionId: undefined,
        previewError: null,
        previewErrorCode: undefined,
        redoStack: state.redoStack.slice(0, -1)
      }
    };
  } catch (error) {
    return {
      document,
      state: {
        ...state,
        previewCommand: undefined,
        previewBaseRevision: undefined,
        previewPolicyRevisionId: undefined,
        previewError: formatRedoRejectedMessage(error),
        previewErrorCode: 'redo.validation_rejected',
        redoStack: []
      }
    };
  }
}

export function deriveReviewRevision(document: ApartmentDocument): string {
  const history = document.history ?? [];
  const lastEntry = history.at(-1);

  return JSON.stringify({
    snapshotId: document.snapshot.snapshotId,
    historyLength: history.length,
    lastHistoryType: lastEntry?.command.type ?? null,
    lastHistoryAtIso: lastEntry?.recordedAtIso ?? null,
    entities: document.entities.map((entity) => ({
      id: entity.id,
      assetId: entity.assetId,
      anchorSpaceId: entity.anchorSpaceId,
      positionM: entity.positionM,
      rotationDeg: entity.rotationDeg,
      materialOverrides: entity.materialOverrides
    }))
  });
}

function historyCommandToApartmentCommand(entry: ApartmentHistoryEntry): ApartmentCommand {
  const candidate = entry.command as ApartmentCommand;

  switch (candidate.type) {
    case 'add_entity':
      if (!candidate.entity) throw new Error('Redo history entry is missing add_entity payload');
      return candidate;
    case 'update_entity_transform':
      if (!candidate.entityId || !candidate.patch) {
        throw new Error('Redo history entry is missing update_entity_transform payload');
      }
      return candidate;
    case 'update_entity_material':
      if (!candidate.entityId || !Array.isArray(candidate.materialOverrides)) {
        throw new Error('Redo history entry is missing update_entity_material payload');
      }
      return candidate;
    case 'remove_entity':
      if (!candidate.entityId) throw new Error('Redo history entry is missing remove_entity payload');
      return candidate;
    default:
      throw new Error(`Redo history command type ${(candidate as { type?: string }).type ?? 'unknown'} is unsupported`);
  }
}

function formatApplyRejectedMessage(error: unknown): string {
  const reason = error instanceof Error ? error.message : 'Unknown validation failure.';
  return `Apply rejected: ${reason}. Re-preview or clear pending changes.`;
}

function formatRedoRejectedMessage(error: unknown): string {
  const reason = error instanceof Error ? error.message : 'Unknown validation failure.';
  return `Redo rejected: ${reason}. Re-preview a fresh edit instead.`;
}
