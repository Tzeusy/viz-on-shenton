import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument, type ApartmentDocument } from '../../src/domain/apartment-document';
import { applyApartmentCommand, type ApartmentCommand } from '../../src/domain/apartment-commands';
import {
  SceneTraceRecorder,
  buildRegressionCaseFromFuzzRun,
  captureRuntimeTargetIdentity,
  deserializeTraceRegressionCase,
  replaySceneTrace,
  serializeTraceRegressionCase,
  validateRuntimeTargetIdentity,
  validateSceneTraceReplay
} from '../../src/scene/trace-harness';

function makeAddSofaCommand(
  overrides?: Partial<Extract<ApartmentCommand, { type: 'add_entity' }>['entity']>
): Extract<ApartmentCommand, { type: 'add_entity' }> {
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

function makeClock(stamps: number[]) {
  let index = 0;
  return {
    nowMs() {
      const value = stamps[index];
      index += 1;
      return value;
    }
  };
}

describe('trace harness', () => {
  it('records deterministic mutation/input/zone/timing events and replays them', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const command = makeAddSofaCommand();
    const recorder = new SceneTraceRecorder(makeClock([1000, 1016, 1032, 1048]));

    recorder.recordInput('hud.preview-edit', { selectedEntityId: null });
    recorder.recordTiming({ deltaMs: 16, elapsedMs: 16 });
    const next = applyApartmentCommand(apartment, command);
    recorder.recordMutation(command, apartment, next);
    recorder.recordZonePublish('selection', { selectedEntityId: 'entity-sofa-1' });

    const trace = recorder.finish({ seed: 17, issueId: 'viz-h3o9' });
    const replayValidation = validateSceneTraceReplay(apartment, trace);
    const replayed = replaySceneTrace(apartment, trace);

    expect(trace.events.map((event) => event.type)).toEqual(['input', 'timing', 'mutation', 'zone_publish']);
    expect(trace.events.map((event) => event.sequence)).toEqual([1, 2, 3, 4]);
    expect(trace.events.map((event) => event.atMs)).toEqual([1000, 1016, 1032, 1048]);
    expect(replayValidation.ok).toBe(true);
    expect(replayed.document.entities).toHaveLength(1);
    expect(replayed.document.entities[0].id).toBe('entity-sofa-1');
  });

  it('flags replay divergence when a recorded digest is tampered', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const command = makeAddSofaCommand();
    const recorder = new SceneTraceRecorder(makeClock([1]));
    const next = applyApartmentCommand(apartment, command);
    recorder.recordMutation(command, apartment, next);

    const trace = recorder.finish();
    const mutated = structuredClone(trace);
    const mutationEvent = mutated.events.find((event) => event.type === 'mutation');
    if (!mutationEvent || mutationEvent.type !== 'mutation') {
      throw new Error('Expected a mutation event');
    }
    mutationEvent.afterDigest = 'deadbeef';

    const result = validateSceneTraceReplay(apartment, mutated);

    expect(result.ok).toBe(false);
    expect(result.failedSequence).toBe(1);
    expect(result.reason).toContain('digest mismatch');
  });

  it('replays batch_apply mutations deterministically across command families', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const command: ApartmentCommand = {
      type: 'batch_apply',
      commands: [
        makeAddSofaCommand(),
        {
          type: 'replace_entity_asset',
          entityId: 'entity-sofa-1',
          assetId: 'asset-coffee-table-round',
          materialOverrides: [{ slot: 'top', materialId: 'material-table-top-oak' }]
        },
        {
          type: 'update_surface_material',
          surfaceId: 'surface-floor-main',
          finishState: [{ slot: 'base', colorHex: '#f5f5dc' }]
        }
      ]
    };
    const recorder = new SceneTraceRecorder(makeClock([1000]));
    const next = applyApartmentCommand(apartment, command);
    recorder.recordMutation(command, apartment, next);

    const trace = recorder.finish({ seed: 99, issueId: 'viz-kvt1' });
    const replayValidation = validateSceneTraceReplay(apartment, trace);
    const replayed = replaySceneTrace(apartment, trace);

    expect(replayValidation.ok).toBe(true);
    expect(replayed.document.entities).toHaveLength(1);
    expect(replayed.document.entities[0]).toMatchObject({
      id: 'entity-sofa-1',
      assetId: 'asset-coffee-table-round'
    });
    expect(replayed.document.surfaces.find((surface) => surface.id === 'surface-floor-main')?.finishState).toEqual([
      { slot: 'base', colorHex: '#f5f5dc' }
    ]);
  });

  it('converts a fuzz failure into a stable regression case payload', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const seed = 42;
    const run = runFuzzSample(apartment, seed);

    expect(run.error).toBeDefined();

    const regressionCase = buildRegressionCaseFromFuzzRun({
      issueId: 'viz-h3o9',
      seed,
      trace: run.trace,
      errorMessage: run.error ?? 'unknown'
    });

    const serialized = serializeTraceRegressionCase(regressionCase);
    const parsed = deserializeTraceRegressionCase(serialized);
    const replayValidation = validateSceneTraceReplay(apartment, parsed.trace);

    expect(parsed.caseId).toBe('viz-h3o9-seed-42');
    expect(parsed.failure.message).toContain('blocked opening clearance');
    expect(parsed.trace.metadata.seed).toBe(42);
    expect(replayValidation.ok).toBe(true);
  });

  it('rejects regression payloads with unsupported schema versions', () => {
    const payload = JSON.stringify({
      caseId: 'viz-h3o9-seed-1',
      trace: {
        schemaVersion: 'scene-trace/v0',
        metadata: {},
        events: []
      },
      failure: { message: 'failure' }
    });

    expect(() => deserializeTraceRegressionCase(payload)).toThrow('Unsupported trace schemaVersion');
  });

  it('rejects regression payloads with invalid event shape', () => {
    const payload = JSON.stringify({
      caseId: 'viz-h3o9-seed-1',
      trace: {
        schemaVersion: 'scene-trace/v1',
        metadata: {},
        events: [{ type: 'timing', sequence: 1, atMs: 10, deltaMs: 'bad', elapsedMs: 10 }]
      },
      failure: { message: 'failure' }
    });

    expect(() => deserializeTraceRegressionCase(payload)).toThrow('timing "deltaMs" must be a finite number');
  });

  it('keeps canonical target identity continuous across replay/reload snapshots', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const identity = captureRuntimeTargetIdentity(withEntity, 'entity-sofa-1');

    expect(identity).toEqual({
      entityId: 'entity-sofa-1',
      anchorSpaceId: 'space-living-dining',
      assetId: 'asset-sofa-2seat'
    });
    if (!identity) {
      throw new Error('Expected to capture runtime target identity');
    }
    expect(validateRuntimeTargetIdentity(structuredClone(withEntity), identity)).toMatchObject({ ok: true });
  });

  it('returns explicit stale-target guidance when runtime target drifts', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withEntity = applyApartmentCommand(apartment, makeAddSofaCommand());
    const expectedIdentity = captureRuntimeTargetIdentity(withEntity, 'entity-sofa-1');
    if (!expectedIdentity) {
      throw new Error('Expected canonical identity for entity-sofa-1');
    }

    const removed = structuredClone(withEntity);
    removed.entities = [];
    const removedResult = validateRuntimeTargetIdentity(removed, expectedIdentity);
    expect(removedResult.ok).toBe(false);
    expect(removedResult.reason).toBe('target_missing');
    expect(removedResult.message).toContain('Re-select or re-preview');

    const moved = structuredClone(withEntity);
    moved.entities[0].anchorSpaceId = 'space-bedroom-1';
    const movedResult = validateRuntimeTargetIdentity(moved, expectedIdentity);
    expect(movedResult.ok).toBe(false);
    expect(movedResult.reason).toBe('anchor_space_mismatch');

    const swappedAsset = structuredClone(withEntity);
    swappedAsset.entities[0].assetId = 'asset-coffee-table-round';
    const swappedResult = validateRuntimeTargetIdentity(swappedAsset, expectedIdentity);
    expect(swappedResult.ok).toBe(false);
    expect(swappedResult.reason).toBe('asset_mismatch');
  });
});

function runFuzzSample(apartment: ApartmentDocument, seed: number): { trace: ReturnType<SceneTraceRecorder['finish']>; error?: string } {
  const rng = makeMulberry32(seed);
  const recorder = new SceneTraceRecorder(makeClock([100, 110, 120, 130, 140, 150, 160]));
  let current = apartment;
  let error: string | undefined;

  const commands: ApartmentCommand[] = [
    makeAddSofaCommand({ id: 'entity-fuzz-safe', positionM: { x: 3.06, z: 0.59 } }),
    makeAddSofaCommand({ id: 'entity-fuzz-fail', positionM: { x: 7.07, z: -3.18 } })
  ];

  for (let i = 0; i < 4; i += 1) {
    const index = Math.floor(rng() * commands.length);
    const command = commands[index];
    recorder.recordInput('fuzz.command', { index, commandType: command.type });
    recorder.recordTiming({ deltaMs: 10, elapsedMs: (i + 1) * 10 });
    try {
      const next = applyApartmentCommand(current, command);
      recorder.recordMutation(command, current, next);
      current = next;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
      recorder.recordZonePublish('constraints.opening_clearance', { message: error, command });
      break;
    }
  }

  return {
    trace: recorder.finish({ seed }),
    error
  };
}

function makeMulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
