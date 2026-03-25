import type { ApartmentCommand } from '../domain/apartment-commands';
import type { ApartmentDocument, SnapshotSource } from '../domain/apartment-document';
import { validateApartmentDocument } from '../domain/apartment-document';
import {
  applyCatalogReplayGovernance,
  type CatalogReplayGovernanceDiagnostic,
  type CatalogReplayGovernanceOptions
} from './catalog-replay-governance';

export type SnapshotRecoveryAction =
  | 'retry-save'
  | 'retry-load'
  | 'discard-corrupt-snapshot'
  | 'save-snapshot';
export type SnapshotReasonCode = 'catalog_replay_unresolved' | 'catalog_replay_review_required';

export interface SnapshotNotice {
  severity: 'info' | 'error';
  title: string;
  detail: string;
  recoveryAction: SnapshotRecoveryAction;
  reasonCode?: SnapshotReasonCode;
  diagnostics?: CatalogReplayGovernanceDiagnostic[];
}

export interface SnapshotRuntimeState {
  currentDocument: ApartmentDocument;
  lastKnownGoodDocument: ApartmentDocument;
  selectedEntityId?: string;
  previewCommand?: ApartmentCommand;
  previewError: string | null;
  notice: SnapshotNotice | null;
}

export interface SnapshotStorage {
  readSnapshot(): string | null;
  writeSnapshot(serializedSnapshot: string): void;
  writeQuarantine(serializedQuarantine: string): void;
}

interface SnapshotEnvelope {
  payloadVersion: 1;
  savedAtIso: string;
  document: ApartmentDocument;
}

interface QuarantineEnvelope {
  capturedAtIso: string;
  reason: string;
  rawSnapshot: string;
}

export const DEFAULT_SNAPSHOT_STORAGE_KEY = 'viz_on_shenton.snapshot.v1';
export const DEFAULT_QUARANTINE_STORAGE_KEY = 'viz_on_shenton.snapshot.quarantine.v1';

export function createSnapshotRuntimeState(document: ApartmentDocument): SnapshotRuntimeState {
  const stable = structuredClone(document) as ApartmentDocument;
  return {
    currentDocument: stable,
    lastKnownGoodDocument: stable,
    previewError: null,
    notice: null
  };
}

export function saveSnapshot(
  state: SnapshotRuntimeState,
  storage: SnapshotStorage,
  options: { nowIso?: string; source?: SnapshotSource } = {}
): SnapshotRuntimeState {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const source = options.source ?? 'manual';
  const nextDocument = structuredClone(state.currentDocument) as ApartmentDocument;
  const parentSnapshotId = nextDocument.snapshot.snapshotId;
  const snapshotId = `${nextDocument.apartmentId}-snapshot-${sanitizeTimestamp(nowIso)}`;

  nextDocument.snapshot = {
    snapshotId,
    source,
    capturedAtIso: nowIso,
    parentSnapshotId
  };

  try {
    const validated = validateApartmentDocument(nextDocument);
    const envelope: SnapshotEnvelope = {
      payloadVersion: 1,
      savedAtIso: nowIso,
      document: validated
    };
    storage.writeSnapshot(JSON.stringify(envelope));
    return {
      ...state,
      currentDocument: validated,
      lastKnownGoodDocument: validated,
      notice: {
        severity: 'info',
        title: 'Snapshot saved',
        detail: 'Saved apartment state and command history. You can reload this snapshot later.',
        recoveryAction: 'retry-load'
      }
    };
  } catch (error) {
    return {
      ...state,
      notice: {
        severity: 'error',
        title: 'Save failed',
        detail: `${toErrorMessage(error)} Last known good state is still active.`,
        recoveryAction: 'retry-save'
      }
    };
  }
}

export function reloadSnapshot(
  state: SnapshotRuntimeState,
  storage: SnapshotStorage,
  options: {
    restoreDocument?: (document: ApartmentDocument) => ApartmentDocument;
    nowIso?: string;
    catalogReplay?: CatalogReplayGovernanceOptions;
  } = {}
): SnapshotRuntimeState {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const rawSnapshot = storage.readSnapshot();

  if (!rawSnapshot) {
    return recoverFromFailure(state, {
      title: 'Reload failed',
      detail: 'No snapshot is available. Save a snapshot before reloading.',
      recoveryAction: 'save-snapshot'
    });
  }

  let validatedDocument: ApartmentDocument;
  try {
    const parsed = parseSnapshotEnvelope(rawSnapshot);
    validatedDocument = validateApartmentDocument(parsed.document);
  } catch (error) {
    quarantineSnapshot(storage, {
      capturedAtIso: nowIso,
      reason: toErrorMessage(error),
      rawSnapshot
    });
    return recoverFromFailure(state, {
      title: 'Reload failed',
      detail: `${toErrorMessage(error)} Corrupt snapshot was quarantined.`,
      recoveryAction: 'discard-corrupt-snapshot'
    });
  }

  try {
    let replayDocument = validatedDocument;
    if (options.catalogReplay) {
      const governanceResult = applyCatalogReplayGovernance(validatedDocument, {
        ...options.catalogReplay,
        recordedAtIso: nowIso
      });
      if (governanceResult.status === 'unresolved') {
        return recoverFromFailure(state, {
          title: 'Reload failed',
          detail:
            governanceResult.diagnostics[0]?.reason ??
            'Catalog replay could not resolve one or more historical references.',
          recoveryAction: 'retry-load',
          reasonCode: 'catalog_replay_unresolved',
          diagnostics: governanceResult.diagnostics
        });
      }
      replayDocument = governanceResult.document;
      if (governanceResult.status === 'requires_review') {
        const selectedEntityId = coerceSelection(state.selectedEntityId, replayDocument);
        return {
          ...state,
          currentDocument: replayDocument,
          lastKnownGoodDocument: state.lastKnownGoodDocument,
          selectedEntityId,
          previewCommand: undefined,
          previewError: null,
          notice: {
            severity: 'error',
            title: 'Reload requires substitution review',
            detail:
              governanceResult.diagnostics[0]?.reason ??
              'Reload detected a visible substitution that must be reviewed before commit.',
            recoveryAction: 'retry-load',
            reasonCode: 'catalog_replay_review_required',
            diagnostics: governanceResult.diagnostics
          }
        };
      }
    }

    const restored = options.restoreDocument ? options.restoreDocument(replayDocument) : replayDocument;
    const selectedEntityId = coerceSelection(state.selectedEntityId, restored);
    return {
      ...state,
      currentDocument: restored,
      lastKnownGoodDocument: restored,
      selectedEntityId,
      previewCommand: undefined,
      previewError: null,
      notice: {
        severity: 'info',
        title: 'Snapshot reloaded',
        detail: 'Committed apartment state restored. Transient preview state was cleared.',
        recoveryAction: 'retry-load'
      }
    };
  } catch (error) {
    return recoverFromFailure(state, {
      title: 'Restore failed',
      detail: `${toErrorMessage(error)} Last known good state is still active.`,
      recoveryAction: 'retry-load'
    });
  }
}

export function createMemorySnapshotStorage(initial: { snapshot?: string; quarantine?: string } = {}): SnapshotStorage {
  let snapshot = initial.snapshot ?? null;
  let quarantine = initial.quarantine ?? null;

  return {
    readSnapshot() {
      return snapshot;
    },
    writeSnapshot(serializedSnapshot: string) {
      snapshot = serializedSnapshot;
    },
    writeQuarantine(serializedQuarantine: string) {
      quarantine = serializedQuarantine;
    }
  };
}

export function createLocalStorageSnapshotStorage(
  storage: Storage,
  options: { snapshotKey?: string; quarantineKey?: string } = {}
): SnapshotStorage {
  const snapshotKey = options.snapshotKey ?? DEFAULT_SNAPSHOT_STORAGE_KEY;
  const quarantineKey = options.quarantineKey ?? DEFAULT_QUARANTINE_STORAGE_KEY;

  return {
    readSnapshot() {
      return storage.getItem(snapshotKey);
    },
    writeSnapshot(serializedSnapshot: string) {
      storage.setItem(snapshotKey, serializedSnapshot);
    },
    writeQuarantine(serializedQuarantine: string) {
      storage.setItem(quarantineKey, serializedQuarantine);
    }
  };
}

function recoverFromFailure(
  state: SnapshotRuntimeState,
  details: {
    title: string;
    detail: string;
    recoveryAction: SnapshotRecoveryAction;
    reasonCode?: SnapshotReasonCode;
    diagnostics?: CatalogReplayGovernanceDiagnostic[];
  }
): SnapshotRuntimeState {
  const recoveredDocument = state.lastKnownGoodDocument;
  const selectedEntityId = coerceSelection(state.selectedEntityId, recoveredDocument);
  return {
    ...state,
    currentDocument: recoveredDocument,
    selectedEntityId,
    previewCommand: undefined,
    previewError: null,
    notice: {
      severity: 'error',
      title: details.title,
      detail: details.detail,
      recoveryAction: details.recoveryAction,
      reasonCode: details.reasonCode,
      diagnostics: details.diagnostics
    }
  };
}

function parseSnapshotEnvelope(rawSnapshot: string): SnapshotEnvelope {
  const parsed = JSON.parse(rawSnapshot) as Partial<SnapshotEnvelope>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Snapshot payload must be an object.');
  }
  if (parsed.payloadVersion !== 1) {
    throw new Error('Snapshot payload version is not supported.');
  }
  if (!parsed.savedAtIso || typeof parsed.savedAtIso !== 'string') {
    throw new Error('Snapshot payload missing savedAtIso.');
  }
  if (!parsed.document) {
    throw new Error('Snapshot payload missing document.');
  }

  return parsed as SnapshotEnvelope;
}

function quarantineSnapshot(storage: SnapshotStorage, quarantineEnvelope: QuarantineEnvelope): void {
  try {
    storage.writeQuarantine(JSON.stringify(quarantineEnvelope));
  } catch {
    // Quarantine write is best effort; do not override primary recovery behavior.
  }
}

function sanitizeTimestamp(value: string): string {
  return value.toLowerCase().replaceAll(/[^0-9a-z]/g, '');
}

function coerceSelection(selectedEntityId: string | undefined, document: ApartmentDocument): string | undefined {
  if (!selectedEntityId) return undefined;
  return document.entities.some((entity) => entity.id === selectedEntityId) ? selectedEntityId : undefined;
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
