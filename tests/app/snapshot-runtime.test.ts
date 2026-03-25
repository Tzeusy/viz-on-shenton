import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { applyApartmentCommand, type ApartmentCommand } from '../../src/domain/apartment-commands';
import { validateApartmentDocument, type ApartmentDocument } from '../../src/domain/apartment-document';
import { createMemorySnapshotStorage, reloadSnapshot, saveSnapshot } from '../../src/app/snapshot-runtime';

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

function makeState(document: ApartmentDocument) {
  return {
    currentDocument: document,
    lastKnownGoodDocument: document,
    selectedEntityId: undefined,
    previewCommand: undefined,
    previewError: null,
    notice: null
  } as const;
}

describe('snapshot runtime', () => {
  it('saves and reloads committed state and history with stable entity IDs', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const storage = createMemorySnapshotStorage();

    const saved = saveSnapshot(makeState(withEntity), storage, {
      nowIso: '2099-03-25T00:00:00.000Z'
    });
    const diverged = applyApartmentCommand(saved.currentDocument, {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1',
      patch: {
        positionM: { x: 2.36, z: -0.03 },
        rotationDeg: 90
      }
    });

    const reloaded = reloadSnapshot(
      {
        ...saved,
        currentDocument: diverged,
        lastKnownGoodDocument: diverged,
        selectedEntityId: 'entity-sofa-1'
      },
      storage
    );

    expect(reloaded.currentDocument).toEqual(saved.currentDocument);
    expect(reloaded.currentDocument.history).toEqual(saved.currentDocument.history);
    expect(reloaded.currentDocument.entities.map((entity) => entity.id)).toEqual(['entity-sofa-1']);
    expect(reloaded.selectedEntityId).toBe('entity-sofa-1');
  });

  it('quarantines invalid snapshots and keeps last known good state authoritative', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    let quarantinePayload: string | null = null;
    const storage = {
      readSnapshot: () =>
        JSON.stringify({
          payloadVersion: 1,
          savedAtIso: '2026-03-25T00:00:00.000Z',
          document: {
            ...apartment,
            snapshot: { ...apartment.snapshot, source: 'archive' }
          }
        }),
      writeSnapshot: () => undefined,
      writeQuarantine: (serialized: string) => {
        quarantinePayload = serialized;
      }
    };

    const reloaded = reloadSnapshot(makeState(apartment), storage, {
      nowIso: '2026-03-25T00:10:00.000Z'
    });

    expect(reloaded.currentDocument).toEqual(apartment);
    expect(reloaded.lastKnownGoodDocument).toEqual(apartment);
    expect(reloaded.notice?.severity).toBe('error');
    expect(reloaded.notice?.recoveryAction).toBe('discard-corrupt-snapshot');
    expect(quarantinePayload).not.toBeNull();

    const quarantine = JSON.parse(quarantinePayload ?? '{}') as { reason?: string; rawSnapshot?: string; capturedAtIso?: string };
    expect(quarantine.reason).toContain('snapshot.source must be one of');
    expect(quarantine.capturedAtIso).toBe('2026-03-25T00:10:00.000Z');
    expect(quarantine.rawSnapshot).toContain('"payloadVersion":1');
  });

  it('falls back to last known good state when restore fails mid-stream', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const storage = createMemorySnapshotStorage();
    const saved = saveSnapshot(makeState(withEntity), storage, {
      nowIso: '2099-03-25T00:00:00.000Z'
    });

    const reloaded = reloadSnapshot(saved, storage, {
      restoreDocument: () => {
        throw new Error('Renderer restore failed');
      }
    });

    expect(reloaded.currentDocument).toEqual(saved.lastKnownGoodDocument);
    expect(reloaded.notice?.severity).toBe('error');
    expect(reloaded.notice?.detail).toContain('Last known good state is still active');
    expect(reloaded.notice?.recoveryAction).toBe('retry-load');
  });

  it('clears transient preview state on reload while preserving resolvable selection', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const storage = createMemorySnapshotStorage();
    const saved = saveSnapshot(makeState(withEntity), storage, {
      nowIso: '2099-03-25T00:00:00.000Z'
    });

    const stagedReload = reloadSnapshot(
      {
        ...saved,
        selectedEntityId: 'entity-sofa-1',
        previewCommand: {
          type: 'update_entity_material',
          entityId: 'entity-sofa-1',
          materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
        },
        previewError: 'Preview blocked'
      },
      storage
    );

    expect(stagedReload.previewCommand).toBeUndefined();
    expect(stagedReload.previewError).toBeNull();
    expect(stagedReload.selectedEntityId).toBe('entity-sofa-1');
    expect(stagedReload.currentDocument.entities[0].materialOverrides).toEqual([]);
    expect(stagedReload.notice?.severity).toBe('info');
  });
});
