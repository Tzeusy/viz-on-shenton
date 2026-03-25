import { applyApartmentCommand, type ApartmentCommand } from '../domain/apartment-commands';
import type { ApartmentDocument } from '../domain/apartment-document';

export interface RuntimeTargetIdentity {
  entityId: string;
  anchorSpaceId: string;
  assetId: string;
}

export type RuntimeTargetIdentityDriftReason =
  | 'target_missing'
  | 'anchor_space_mismatch'
  | 'asset_mismatch';

export interface RuntimeTargetIdentityValidation {
  ok: boolean;
  reason?: RuntimeTargetIdentityDriftReason;
  message?: string;
  currentIdentity?: RuntimeTargetIdentity;
}

export interface SceneTraceClock {
  nowMs(): number;
}

interface SceneTraceEventBase {
  sequence: number;
  atMs: number;
}

export interface SceneTraceInputEvent extends SceneTraceEventBase {
  type: 'input';
  action: string;
  payload?: unknown;
}

export interface SceneTraceTimingEvent extends SceneTraceEventBase {
  type: 'timing';
  deltaMs: number;
  elapsedMs: number;
}

export interface SceneTraceMutationEvent extends SceneTraceEventBase {
  type: 'mutation';
  command: ApartmentCommand;
  beforeDigest: string;
  afterDigest: string;
}

export interface SceneTraceZonePublishEvent extends SceneTraceEventBase {
  type: 'zone_publish';
  zone: string;
  payload?: unknown;
}

export type SceneTraceEvent =
  | SceneTraceInputEvent
  | SceneTraceTimingEvent
  | SceneTraceMutationEvent
  | SceneTraceZonePublishEvent;

export interface SceneTrace {
  schemaVersion: 'scene-trace/v1';
  metadata: {
    seed?: number;
    issueId?: string;
  };
  events: SceneTraceEvent[];
}

export interface SceneTraceReplayResult {
  document: ApartmentDocument;
  inputEvents: SceneTraceInputEvent[];
  timingEvents: SceneTraceTimingEvent[];
  zoneEvents: SceneTraceZonePublishEvent[];
}

export interface SceneTraceReplayValidation {
  ok: boolean;
  failedSequence?: number;
  reason?: string;
}

export interface TraceRegressionCase {
  caseId: string;
  trace: SceneTrace;
  failure: {
    message: string;
  };
}

const SCENE_TRACE_SCHEMA_VERSION: SceneTrace['schemaVersion'] = 'scene-trace/v1';

class SystemClock implements SceneTraceClock {
  nowMs() {
    return Date.now();
  }
}

class SceneTraceReplayError extends Error {
  readonly failedSequence?: number;

  constructor(message: string, failedSequence?: number) {
    super(message);
    this.name = 'SceneTraceReplayError';
    this.failedSequence = failedSequence;
  }
}

export class SceneTraceRecorder {
  private readonly clock: SceneTraceClock;
  private events: SceneTraceEvent[] = [];
  private sequence = 0;

  constructor(clock: SceneTraceClock = new SystemClock()) {
    this.clock = clock;
  }

  recordInput(action: string, payload?: unknown) {
    this.events.push({
      type: 'input',
      sequence: this.nextSequence(),
      atMs: this.clock.nowMs(),
      action,
      payload: cloneUnknown(payload)
    });
  }

  recordTiming(timing: { deltaMs: number; elapsedMs: number }) {
    this.events.push({
      type: 'timing',
      sequence: this.nextSequence(),
      atMs: this.clock.nowMs(),
      deltaMs: timing.deltaMs,
      elapsedMs: timing.elapsedMs
    });
  }

  recordMutation(command: ApartmentCommand, before: ApartmentDocument, after: ApartmentDocument) {
    this.events.push({
      type: 'mutation',
      sequence: this.nextSequence(),
      atMs: this.clock.nowMs(),
      command: structuredClone(command),
      beforeDigest: documentDigest(before),
      afterDigest: documentDigest(after)
    });
  }

  recordZonePublish(zone: string, payload?: unknown) {
    this.events.push({
      type: 'zone_publish',
      sequence: this.nextSequence(),
      atMs: this.clock.nowMs(),
      zone,
      payload: cloneUnknown(payload)
    });
  }

  finish(metadata: SceneTrace['metadata'] = {}): SceneTrace {
    return {
      schemaVersion: SCENE_TRACE_SCHEMA_VERSION,
      metadata: cloneUnknown(metadata) as SceneTrace['metadata'],
      events: this.events.map((event) => structuredClone(event))
    };
  }

  private nextSequence() {
    this.sequence += 1;
    return this.sequence;
  }
}

export function replaySceneTrace(initialDocument: ApartmentDocument, trace: SceneTrace): SceneTraceReplayResult {
  let document = structuredClone(initialDocument) as ApartmentDocument;
  const inputEvents: SceneTraceInputEvent[] = [];
  const timingEvents: SceneTraceTimingEvent[] = [];
  const zoneEvents: SceneTraceZonePublishEvent[] = [];

  for (const event of trace.events) {
    switch (event.type) {
      case 'input':
        inputEvents.push(event);
        break;
      case 'timing':
        timingEvents.push(event);
        break;
      case 'zone_publish':
        zoneEvents.push(event);
        break;
      case 'mutation': {
        const beforeDigest = documentDigest(document);
        if (beforeDigest !== event.beforeDigest) {
          throw new SceneTraceReplayError(
            `trace replay digest mismatch at sequence ${event.sequence}: before expected ${event.beforeDigest}, got ${beforeDigest}`,
            event.sequence
          );
        }
        let next: ApartmentDocument;
        try {
          next = applyApartmentCommand(document, event.command);
        } catch (caught) {
          const reason = caught instanceof Error ? caught.message : String(caught);
          throw new SceneTraceReplayError(
            `trace replay command failed at sequence ${event.sequence}: ${reason}`,
            event.sequence
          );
        }
        const afterDigest = documentDigest(next);
        if (afterDigest !== event.afterDigest) {
          throw new SceneTraceReplayError(
            `trace replay digest mismatch at sequence ${event.sequence}: after expected ${event.afterDigest}, got ${afterDigest}`,
            event.sequence
          );
        }
        document = next;
        break;
      }
      default: {
        const exhaustive: never = event;
        throw new Error(`Unsupported trace event type ${(exhaustive as { type: string }).type}`);
      }
    }
  }

  return {
    document,
    inputEvents,
    timingEvents,
    zoneEvents
  };
}

export function validateSceneTraceReplay(initialDocument: ApartmentDocument, trace: SceneTrace): SceneTraceReplayValidation {
  try {
    replaySceneTrace(initialDocument, trace);
    return { ok: true };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    return {
      ok: false,
      failedSequence: extractFailedSequence(caught),
      reason: message
    };
  }
}

export function buildRegressionCaseFromFuzzRun(input: {
  issueId: string;
  seed: number;
  trace: SceneTrace;
  errorMessage: string;
}): TraceRegressionCase {
  return {
    caseId: `${input.issueId}-seed-${input.seed}`,
    trace: structuredClone(input.trace),
    failure: {
      message: input.errorMessage
    }
  };
}

export function serializeTraceRegressionCase(casePayload: TraceRegressionCase): string {
  return `${stableStringify(casePayload, 2)}\n`;
}

export function deserializeTraceRegressionCase(payload: string): TraceRegressionCase {
  const parsed = JSON.parse(payload) as unknown;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Regression case payload must be an object');
  }

  const maybeCase = parsed as {
    caseId?: unknown;
    trace?: unknown;
    failure?: unknown;
  };
  if (typeof maybeCase.caseId !== 'string' || !maybeCase.caseId.trim()) {
    throw new Error('Missing regression caseId');
  }
  if (!maybeCase.trace || typeof maybeCase.trace !== 'object') {
    throw new Error('Regression case trace is invalid');
  }

  const trace = maybeCase.trace as {
    schemaVersion?: unknown;
    events?: unknown;
  };
  if (trace.schemaVersion !== SCENE_TRACE_SCHEMA_VERSION) {
    throw new Error(`Unsupported trace schemaVersion: ${String(trace.schemaVersion)}`);
  }
  if (!Array.isArray(trace.events)) {
    throw new Error('Regression case trace events must be an array');
  }
  validateTraceEvents(trace.events);

  const failure = maybeCase.failure as { message?: unknown } | undefined;
  if (!failure || typeof failure.message !== 'string' || !failure.message.trim()) {
    throw new Error('Regression case failure message is required');
  }

  return parsed as TraceRegressionCase;
}

export function captureRuntimeTargetIdentity(
  document: ApartmentDocument,
  entityId: string
): RuntimeTargetIdentity | null {
  const entity = document.entities.find((item) => item.id === entityId);
  if (!entity) return null;
  return {
    entityId: entity.id,
    anchorSpaceId: entity.anchorSpaceId,
    assetId: entity.assetId
  };
}

export function validateRuntimeTargetIdentity(
  document: ApartmentDocument,
  expectedIdentity: RuntimeTargetIdentity
): RuntimeTargetIdentityValidation {
  const currentIdentity = captureRuntimeTargetIdentity(document, expectedIdentity.entityId);
  if (!currentIdentity) {
    return {
      ok: false,
      reason: 'target_missing',
      message: `Target ${expectedIdentity.entityId} no longer exists in committed state. Re-select or re-preview before applying.`,
      currentIdentity: undefined
    };
  }
  if (currentIdentity.anchorSpaceId !== expectedIdentity.anchorSpaceId) {
    return {
      ok: false,
      reason: 'anchor_space_mismatch',
      message: `Target ${expectedIdentity.entityId} moved between spaces. Re-select or regenerate preview before applying.`,
      currentIdentity
    };
  }
  if (currentIdentity.assetId !== expectedIdentity.assetId) {
    return {
      ok: false,
      reason: 'asset_mismatch',
      message: `Target ${expectedIdentity.entityId} changed asset identity. Re-select or regenerate preview before applying.`,
      currentIdentity
    };
  }
  return { ok: true, currentIdentity };
}

function cloneUnknown<T>(value: T): T {
  if (typeof value === 'undefined') {
    return value;
  }
  return structuredClone(value);
}

export function documentDigest(document: ApartmentDocument): string {
  return fnv1aHex(stableStringify(normalizeDocumentForDigest(document)));
}

function normalizeDocumentForDigest(document: ApartmentDocument): ApartmentDocument {
  const normalized = structuredClone(document) as ApartmentDocument;
  if (!normalized.history) {
    return normalized;
  }

  // `recordedAtIso` is wall-clock derived, so it must be normalized for deterministic replay hashes.
  normalized.history = normalized.history.map((entry) => ({
    ...entry,
    recordedAtIso: '<normalized-recorded-at-iso>'
  }));
  return normalized;
}

function stableStringify(value: unknown, space = 0): string {
  return JSON.stringify(sortKeys(value), null, space);
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortKeys(item));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const sorted = Object.create(null) as Record<string, unknown>;
  for (const [key, nested] of entries) {
    sorted[key] = sortKeys(nested);
  }
  return sorted;
}

function validateTraceEvents(events: unknown[]) {
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index];
    if (!event || typeof event !== 'object') {
      throw new Error(`Invalid trace event at index ${index}: event must be an object`);
    }

    const typed = event as {
      type?: unknown;
      sequence?: unknown;
      atMs?: unknown;
      action?: unknown;
      deltaMs?: unknown;
      elapsedMs?: unknown;
      zone?: unknown;
      beforeDigest?: unknown;
      afterDigest?: unknown;
      command?: unknown;
    };
    if (!Number.isFinite(typed.sequence)) {
      throw new Error(`Invalid trace event at index ${index}: "sequence" must be a finite number`);
    }
    if (!Number.isFinite(typed.atMs)) {
      throw new Error(`Invalid trace event at index ${index}: "atMs" must be a finite number`);
    }
    if (typeof typed.type !== 'string') {
      throw new Error(`Invalid trace event at index ${index}: "type" must be a string`);
    }

    switch (typed.type) {
      case 'input':
        if (typeof typed.action !== 'string' || !typed.action.length) {
          throw new Error(`Invalid trace event at index ${index}: input "action" must be a non-empty string`);
        }
        break;
      case 'timing':
        if (!Number.isFinite(typed.deltaMs)) {
          throw new Error(`Invalid trace event at index ${index}: timing "deltaMs" must be a finite number`);
        }
        if (!Number.isFinite(typed.elapsedMs)) {
          throw new Error(`Invalid trace event at index ${index}: timing "elapsedMs" must be a finite number`);
        }
        break;
      case 'zone_publish':
        if (typeof typed.zone !== 'string' || !typed.zone.length) {
          throw new Error(`Invalid trace event at index ${index}: zone_publish "zone" must be a non-empty string`);
        }
        break;
      case 'mutation':
        if (!typed.command || typeof typed.command !== 'object') {
          throw new Error(`Invalid trace event at index ${index}: mutation "command" must be an object`);
        }
        if (typeof typed.beforeDigest !== 'string' || !typed.beforeDigest.length) {
          throw new Error(`Invalid trace event at index ${index}: mutation "beforeDigest" must be a non-empty string`);
        }
        if (typeof typed.afterDigest !== 'string' || !typed.afterDigest.length) {
          throw new Error(`Invalid trace event at index ${index}: mutation "afterDigest" must be a non-empty string`);
        }
        break;
      default:
        throw new Error(`Invalid trace event at index ${index}: unsupported type "${typed.type}"`);
    }
  }
}

function extractFailedSequence(error: unknown): number | undefined {
  if (error instanceof SceneTraceReplayError) {
    return error.failedSequence;
  }
  if (typeof error === 'object' && error !== null) {
    const candidate = (error as { failedSequence?: unknown; sequence?: unknown }).failedSequence;
    if (Number.isFinite(candidate)) {
      return candidate as number;
    }
    const sequence = (error as { sequence?: unknown }).sequence;
    if (Number.isFinite(sequence)) {
      return sequence as number;
    }
  }
  return undefined;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
