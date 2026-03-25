export type PointPx = [number, number];

export const LEGACY_SCHEMA_VERSION = '0.1.0';
export const CURRENT_SCHEMA_VERSION = '1.0.0';

export type OpeningKind = 'entry' | 'balcony' | 'doorway' | 'window';
export type EntityKind = 'furniture';
export type SurfaceKind = 'floor' | 'wall' | 'ceiling' | 'countertop' | 'built_in';
export type SnapshotSource = 'seed' | 'manual' | 'autosave' | 'import';
export type HistoryActor = 'assistant' | 'user' | 'runtime' | 'system';
export type HistoryOutcomeStatus = 'accepted' | 'staged' | 'clarified' | 'rejected';

export interface Opening {
  id: string;
  edgeIndex: number;
  startRatio: number;
  endRatio: number;
  kind: OpeningKind;
}

export interface Space {
  id: string;
  name: string;
  polygonPx: PointPx[];
}

export interface CatalogProvenance {
  source: string;
  revision: string;
}

export interface MaterialDefinition {
  id: string;
  baseColorTextureUri: string;
  displayName?: string;
  family?: string;
  compatibleAssetKinds?: EntityKind[];
  compatibleSlots?: string[];
  provenance?: CatalogProvenance;
}

export interface Waypoint {
  id: string;
  name: string;
  pointPx: PointPx;
}

export interface AssetDefinition {
  id: string;
  kind: EntityKind;
  name: string;
  widthM: number;
  depthM: number;
  heightM: number;
  finishSlots: string[];
  provenance?: CatalogProvenance;
}

export interface FinishSlotState {
  slot: string;
  colorHex?: string;
  materialId?: string;
}

export interface ApartmentSurface {
  id: string;
  kind: SurfaceKind;
  anchorSpaceId?: string;
  finishState: FinishSlotState[];
}

export interface ApartmentEntity {
  id: string;
  kind: EntityKind;
  assetId: string;
  anchorSpaceId: string;
  positionM: {
    x: number;
    z: number;
  };
  rotationDeg: number;
  materialOverrides: FinishSlotState[];
}

export interface OpeningClearanceConstraint {
  id: string;
  type: 'opening_clearance';
  openingId: string;
  clearanceM: number;
}

export type ApartmentConstraint = OpeningClearanceConstraint;

export interface ApartmentCommandProvenance {
  actor: HistoryActor;
  userRequest?: string;
  resolvedIntent?: string;
  selectedContextIds?: string[];
  structuredPlanSummary?: string;
}

export interface ApartmentCommandOutcome {
  status: HistoryOutcomeStatus;
  reason?: string;
  validationErrors?: string[];
}

export interface ApartmentHistoryEntry {
  command: { type: string; [key: string]: unknown };
  inverse: { type: string; [key: string]: unknown };
  recordedAtIso: string;
  provenance: ApartmentCommandProvenance;
  outcome: ApartmentCommandOutcome;
}

export interface ApartmentSnapshotMetadata {
  snapshotId: string;
  source: SnapshotSource;
  capturedAtIso: string;
  parentSnapshotId?: string;
  migration?: ApartmentMigrationProvenance;
}

export interface ApartmentMigrationProvenance {
  fromSchemaVersion: string;
  toSchemaVersion: string;
  migrationId: string;
  revisionBoundary: {
    fromSnapshotId?: string;
    toSnapshotId: string;
  };
  migratedAtIso: string;
}

export type ApartmentCompatibilityDecision = 'accepted-as-is' | 'migrated' | 'quarantined';
export type ApartmentQuarantineReason = 'unsupported-schema-version' | 'invalid-document' | 'invariant-validation-failed';

export interface ApartmentCompatibilityAccepted {
  status: 'accepted';
  decision: Exclude<ApartmentCompatibilityDecision, 'quarantined'>;
  document: ApartmentDocument;
}

export interface ApartmentCompatibilityQuarantined {
  status: 'quarantined';
  decision: 'quarantined';
  reason: ApartmentQuarantineReason;
  message: string;
  schemaVersion?: string;
  quarantinedAtIso: string;
  lastKnownGood?: ApartmentDocument;
  cause?: unknown;
}

export type ApartmentCompatibilityResult = ApartmentCompatibilityAccepted | ApartmentCompatibilityQuarantined;

export interface ResolveApartmentDocumentCompatibilityOptions {
  lastKnownGood?: ApartmentDocument;
  quarantinedAtIso?: string;
}

export interface ApartmentDocument {
  schemaVersion: string;
  apartmentId: string;
  snapshot: ApartmentSnapshotMetadata;
  metadata: {
    name: string;
    targetAreaM2: number;
    sourceFloorplanImageUri?: string;
  };
  shell: {
    wallHeightM: number;
    wallThicknessM: number;
    floorThicknessM: number;
    ceilingThicknessM: number;
    footprintPx: PointPx[];
    openings: Opening[];
  };
  spaces: Space[];
  surfaces: ApartmentSurface[];
  entities: ApartmentEntity[];
  constraints: ApartmentConstraint[];
  materialCatalog?: {
    floor: MaterialDefinition;
    wall: MaterialDefinition;
    ceiling: MaterialDefinition;
  };
  assetCatalog?: AssetDefinition[];
  waypoints?: Waypoint[];
  history?: ApartmentHistoryEntry[];
}

export type ApartmentDocumentLoadDecision = 'accept-as-is' | 'apply-migration' | 'reject-incompatible';

export interface ApartmentDocumentCompatibilityOutcome {
  decision: ApartmentDocumentLoadDecision;
  sourceSchemaVersion: string;
  targetSchemaVersion?: string;
  migrationId?: string;
  reason?: string;
}

export interface ApartmentDocumentResolution {
  document: ApartmentDocument | null;
  outcome: ApartmentDocumentCompatibilityOutcome;
}

const MIGRATION_TIMESTAMP_ISO = '2026-01-01T00:00:00.000Z';
const LEGACY_TO_CURRENT_MIGRATION_ID = 'apartment-document/0.1.0-to-1.0.0';
const SNAPSHOT_SOURCE_VALUES = new Set<SnapshotSource>(['seed', 'manual', 'autosave', 'import']);
const SURFACE_KIND_VALUES = new Set<SurfaceKind>(['floor', 'wall', 'ceiling', 'countertop', 'built_in']);

export function validateApartmentDocument(document: unknown): ApartmentDocument {
  const result = resolveApartmentDocumentCompatibility(document);
  if (result.status === 'quarantined') {
    throw new Error(result.message, { cause: result.cause });
  }
  return result.document;
}

export function resolveApartmentDocumentCompatibility(
  document: unknown,
  options?: ResolveApartmentDocumentCompatibilityOptions
): ApartmentCompatibilityResult {
  const quarantinedAtIso = options?.quarantinedAtIso ?? new Date().toISOString();
  const preserveLastKnownGood = (): ApartmentDocument | undefined =>
    options?.lastKnownGood ? structuredClone(options.lastKnownGood) : undefined;

  if (!document || typeof document !== 'object') {
    return {
      status: 'quarantined',
      decision: 'quarantined',
      reason: 'invalid-document',
      message: 'Apartment document must be an object',
      quarantinedAtIso,
      lastKnownGood: preserveLastKnownGood()
    };
  }

  try {
    const resolved = resolveApartmentDocument(document);
    if (resolved.document) {
      return {
        status: 'accepted',
        decision: resolved.outcome.decision === 'accept-as-is' ? 'accepted-as-is' : 'migrated',
        document: resolved.document
      };
    }

    const sourceSchemaVersion = resolved.outcome.sourceSchemaVersion;
    const reason: ApartmentQuarantineReason =
      sourceSchemaVersion === 'unknown'
        ? 'invalid-document'
        : sourceSchemaVersion !== CURRENT_SCHEMA_VERSION && sourceSchemaVersion !== LEGACY_SCHEMA_VERSION
          ? 'unsupported-schema-version'
          : 'invariant-validation-failed';

    return {
      status: 'quarantined',
      decision: 'quarantined',
      reason,
      message: resolved.outcome.reason ?? 'Apartment document failed invariants',
      schemaVersion: sourceSchemaVersion === 'unknown' ? undefined : sourceSchemaVersion,
      quarantinedAtIso,
      lastKnownGood: preserveLastKnownGood()
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      status: 'quarantined',
      decision: 'quarantined',
      reason: 'invariant-validation-failed',
      message,
      quarantinedAtIso,
      lastKnownGood: preserveLastKnownGood(),
      cause: error
    };
  }
}

export function resolveApartmentDocument(document: unknown): ApartmentDocumentResolution {
  if (!document || typeof document !== 'object') {
    return rejectedResolution('unknown', 'Apartment document must be an object');
  }

  const candidate = document as Partial<ApartmentDocument> & { schemaVersion?: string };
  if (!candidate.schemaVersion) {
    return rejectedResolution('unknown', 'schemaVersion is required');
  }

  if (candidate.schemaVersion === CURRENT_SCHEMA_VERSION) {
    return tryValidateResolution(
      structuredClone(candidate) as ApartmentDocument,
      {
        decision: 'accept-as-is',
        sourceSchemaVersion: CURRENT_SCHEMA_VERSION,
        targetSchemaVersion: CURRENT_SCHEMA_VERSION
      }
    );
  }

  if (candidate.schemaVersion !== LEGACY_SCHEMA_VERSION) {
    return rejectedResolution(
      String(candidate.schemaVersion),
      `Unsupported schemaVersion ${String(candidate.schemaVersion)}. Compatible versions: ${LEGACY_SCHEMA_VERSION}, ${CURRENT_SCHEMA_VERSION}`
    );
  }

  const legacy = structuredClone(candidate) as {
    apartmentId?: string;
    metadata?: ApartmentDocument['metadata'];
    shell?: ApartmentDocument['shell'];
    spaces?: ApartmentDocument['spaces'];
    surfaces?: unknown[];
    entities?: Array<Omit<ApartmentEntity, 'materialOverrides'> & { materialOverrides?: FinishSlotState[] }>;
    constraints?: ApartmentDocument['constraints'];
    materialCatalog?: ApartmentDocument['materialCatalog'];
    assetCatalog?: Array<Omit<AssetDefinition, 'finishSlots'> & { finishSlots?: string[] }>;
    waypoints?: ApartmentDocument['waypoints'];
    history?: Array<Partial<ApartmentHistoryEntry> & {
      command?: ApartmentHistoryEntry['command'];
      inverse?: ApartmentHistoryEntry['inverse'];
    }>;
  };

  const migrated = migrateLegacyToCurrentDocument(legacy);
  return tryValidateResolution(migrated, {
    decision: 'apply-migration',
    sourceSchemaVersion: LEGACY_SCHEMA_VERSION,
    targetSchemaVersion: CURRENT_SCHEMA_VERSION,
    migrationId: LEGACY_TO_CURRENT_MIGRATION_ID
  });
}

function rejectedResolution(schemaVersion: string, reason: string): ApartmentDocumentResolution {
  return {
    document: null,
    outcome: {
      decision: 'reject-incompatible',
      sourceSchemaVersion: schemaVersion,
      reason
    }
  };
}

function tryValidateResolution(
  document: ApartmentDocument,
  baseOutcome: Omit<ApartmentDocumentCompatibilityOutcome, 'reason'>
): ApartmentDocumentResolution {
  try {
    assertApartmentDocument(document);
    return {
      document,
      outcome: baseOutcome
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Apartment document validation failed';
    return {
      document: null,
      outcome: {
        decision: 'reject-incompatible',
        sourceSchemaVersion: baseOutcome.sourceSchemaVersion,
        targetSchemaVersion: baseOutcome.targetSchemaVersion,
        migrationId: baseOutcome.migrationId,
        reason
      }
    };
  }
}

function migrateLegacyToCurrentDocument(legacy: {
  apartmentId?: string;
  metadata?: ApartmentDocument['metadata'];
  shell?: ApartmentDocument['shell'];
  spaces?: ApartmentDocument['spaces'];
  surfaces?: unknown[];
  entities?: Array<Omit<ApartmentEntity, 'materialOverrides'> & { materialOverrides?: FinishSlotState[] }>;
  constraints?: ApartmentDocument['constraints'];
  materialCatalog?: ApartmentDocument['materialCatalog'];
  assetCatalog?: Array<Omit<AssetDefinition, 'finishSlots'> & { finishSlots?: string[] }>;
  waypoints?: ApartmentDocument['waypoints'];
  history?: Array<Partial<ApartmentHistoryEntry> & {
    command?: ApartmentHistoryEntry['command'];
    inverse?: ApartmentHistoryEntry['inverse'];
  }>;
}): ApartmentDocument {
  const inferredFinishSlotsByAssetId = collectLegacyAssetFinishSlots(legacy.entities, legacy.history);
  const legacySnapshotId = (legacy as { snapshot?: { snapshotId?: unknown } }).snapshot?.snapshotId;
  const snapshot = defaultSnapshotMetadata(legacy.apartmentId ?? 'unknown-apartment');
  snapshot.migration = {
    fromSchemaVersion: LEGACY_SCHEMA_VERSION,
    toSchemaVersion: CURRENT_SCHEMA_VERSION,
    migrationId: LEGACY_TO_CURRENT_MIGRATION_ID,
    revisionBoundary: {
      fromSnapshotId: typeof legacySnapshotId === 'string' ? legacySnapshotId : undefined,
      toSnapshotId: snapshot.snapshotId
    },
    migratedAtIso: MIGRATION_TIMESTAMP_ISO
  };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    apartmentId: legacy.apartmentId ?? 'unknown-apartment',
    snapshot,
    metadata: legacy.metadata ?? { name: 'Unnamed Apartment', targetAreaM2: 0 },
    shell: legacy.shell ?? {
      wallHeightM: 0,
      wallThicknessM: 0,
      floorThicknessM: 0,
      ceilingThicknessM: 0,
      footprintPx: [],
      openings: []
    },
    spaces: legacy.spaces ?? [],
    surfaces: migrateLegacySurfaces(legacy.surfaces),
    entities: (legacy.entities ?? []).map((entity) => ({
      ...entity,
      materialOverrides: Array.isArray(entity.materialOverrides) ? entity.materialOverrides : []
    })),
    constraints: legacy.constraints ?? [],
    materialCatalog: legacy.materialCatalog,
    assetCatalog: legacy.assetCatalog?.map((asset) => ({
      ...asset,
      finishSlots: mergeFinishSlots(asset.finishSlots, inferredFinishSlotsByAssetId.get(asset.id))
    })),
    waypoints: legacy.waypoints,
    history: legacy.history?.map((entry) => ({
      command: entry.command ?? { type: 'unknown' },
      inverse: entry.inverse ?? { type: 'unknown' },
      recordedAtIso: entry.recordedAtIso ?? MIGRATION_TIMESTAMP_ISO,
      provenance: entry.provenance ?? { actor: 'system', structuredPlanSummary: 'Migrated from legacy history schema' },
      outcome: entry.outcome ?? { status: 'accepted' }
    }))
  };
}

function migrateLegacySurfaces(surfaces: unknown[] | undefined): ApartmentSurface[] {
  if (!Array.isArray(surfaces)) return [];

  return surfaces.map((surface, index) => {
    if (!surface || typeof surface !== 'object') {
      return {
        id: `surface-${index + 1}`,
        kind: 'floor',
        finishState: []
      };
    }

    const candidate = surface as Partial<ApartmentSurface>;
    const finishState = Array.isArray(candidate.finishState)
      ? candidate.finishState
      : Array.isArray((surface as { slots?: FinishSlotState[] }).slots)
        ? (surface as { slots: FinishSlotState[] }).slots
        : [];

    return {
      id: candidate.id ?? `surface-${index + 1}`,
      kind: candidate.kind ?? 'floor',
      anchorSpaceId: candidate.anchorSpaceId,
      finishState
    };
  });
}

function defaultSnapshotMetadata(apartmentId: string): ApartmentSnapshotMetadata {
  return {
    snapshotId: `${apartmentId}-snapshot-migrated`,
    source: 'import',
    capturedAtIso: MIGRATION_TIMESTAMP_ISO
  };
}

function assertApartmentDocument(candidate: ApartmentDocument): void {
  if (!candidate.schemaVersion) throw new Error('schemaVersion is required');
  if (candidate.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    throw new Error(`schemaVersion must be ${CURRENT_SCHEMA_VERSION}`);
  }

  if (!candidate.apartmentId) throw new Error('apartmentId is required');
  if (!candidate.snapshot?.snapshotId) throw new Error('snapshot.snapshotId is required');
  if (!candidate.snapshot?.source) throw new Error('snapshot.source is required');
  if (!SNAPSHOT_SOURCE_VALUES.has(candidate.snapshot.source)) {
    throw new Error(`snapshot.source must be one of ${Array.from(SNAPSHOT_SOURCE_VALUES).join(', ')}`);
  }
  if (!candidate.snapshot?.capturedAtIso) throw new Error('snapshot.capturedAtIso is required');
  assertIsoTimestamp(candidate.snapshot.capturedAtIso, 'snapshot.capturedAtIso');
  if (candidate.snapshot.parentSnapshotId && candidate.snapshot.parentSnapshotId === candidate.snapshot.snapshotId) {
    throw new Error('snapshot.parentSnapshotId must differ from snapshot.snapshotId');
  }
  if (candidate.snapshot.migration) {
    assertMigrationProvenance(candidate.snapshot.migration);
  }

  if (!candidate.metadata?.name) throw new Error('metadata.name is required');
  if (typeof candidate.metadata?.targetAreaM2 !== 'number') {
    throw new Error('metadata.targetAreaM2 must be a number');
  }
  if (!Array.isArray(candidate.shell?.footprintPx) || candidate.shell.footprintPx.length < 3) {
    throw new Error('shell.footprintPx must contain at least 3 points');
  }
  if (!Array.isArray(candidate.shell?.openings)) throw new Error('shell.openings must be an array');
  if (!Array.isArray(candidate.spaces) || candidate.spaces.length === 0) {
    throw new Error('spaces must contain at least one item');
  }

  const globalIds = new Map<string, string>();
  const openingIds = new Set<string>();
  const spaceIds = new Set<string>();
  for (const opening of candidate.shell.openings) {
    if (typeof opening.id !== 'string' || opening.id.length === 0) {
      throw new Error('opening.id is required and must be a non-empty string');
    }
    registerCanonicalId(globalIds, opening.id, 'opening');
    openingIds.add(opening.id);
    if (opening.startRatio >= opening.endRatio) {
      throw new Error(`opening ${opening.id} must have startRatio < endRatio`);
    }
  }

  for (const space of candidate.spaces) {
    if (typeof space.id !== 'string' || space.id.length === 0) {
      throw new Error('space.id is required and must be a non-empty string');
    }
    registerCanonicalId(globalIds, space.id, 'space');
    spaceIds.add(space.id);
    if (!space.name) throw new Error('space.name is required');
    if (!Array.isArray(space.polygonPx) || space.polygonPx.length < 3) {
      throw new Error(`space ${space.id} must contain at least 3 polygon points`);
    }
  }

  if (!Array.isArray(candidate.surfaces)) throw new Error('surfaces must be an array');
  const surfaceIds = new Set<string>();
  for (const surface of candidate.surfaces) {
    if (typeof surface.id !== 'string' || surface.id.length === 0) {
      throw new Error('surface.id is required and must be a non-empty string');
    }
    registerCanonicalId(globalIds, surface.id, 'surface');
    surfaceIds.add(surface.id);
    if (!surface.kind) throw new Error(`surface ${surface.id} kind is required`);
    if (!SURFACE_KIND_VALUES.has(surface.kind)) {
      throw new Error(`surface ${surface.id} kind must be one of ${Array.from(SURFACE_KIND_VALUES).join(', ')}`);
    }
    if (surface.anchorSpaceId && !spaceIds.has(surface.anchorSpaceId)) {
      throw new Error(`surface ${surface.id} anchorSpaceId ${surface.anchorSpaceId} not found in spaces`);
    }
    if (!Array.isArray(surface.finishState)) throw new Error(`surface ${surface.id} finishState must be an array`);
    for (const slotState of surface.finishState) {
      assertFinishSlotState(slotState, `surface ${surface.id}`);
    }
  }

  const materialIds = new Set<string>();
  if (candidate.materialCatalog) {
    if (!candidate.materialCatalog.floor?.id) {
      throw new Error('materialCatalog.floor.id is required');
    }
    if (!candidate.materialCatalog.floor?.baseColorTextureUri) {
      throw new Error('materialCatalog.floor.baseColorTextureUri is required');
    }
    if (!candidate.materialCatalog.wall?.id) {
      throw new Error('materialCatalog.wall.id is required');
    }
    if (!candidate.materialCatalog.wall?.baseColorTextureUri) {
      throw new Error('materialCatalog.wall.baseColorTextureUri is required');
    }
    if (!candidate.materialCatalog.ceiling?.id) {
      throw new Error('materialCatalog.ceiling.id is required');
    }
    if (!candidate.materialCatalog.ceiling?.baseColorTextureUri) {
      throw new Error('materialCatalog.ceiling.baseColorTextureUri is required');
    }

    materialIds.add(candidate.materialCatalog.floor.id);
    if (materialIds.has(candidate.materialCatalog.wall.id)) {
      throw new Error(`materialCatalog id ${candidate.materialCatalog.wall.id} must be unique`);
    }
    materialIds.add(candidate.materialCatalog.wall.id);
    if (materialIds.has(candidate.materialCatalog.ceiling.id)) {
      throw new Error(`materialCatalog id ${candidate.materialCatalog.ceiling.id} must be unique`);
    }
    materialIds.add(candidate.materialCatalog.ceiling.id);
  }

  const assetCatalogById = new Map<string, AssetDefinition>();
  if (candidate.assetCatalog) {
    if (!Array.isArray(candidate.assetCatalog)) {
      throw new Error('assetCatalog must be an array when provided');
    }

    for (const asset of candidate.assetCatalog) {
      if (typeof asset.id !== 'string' || asset.id.length === 0) {
        throw new Error('asset.id is required and must be a non-empty string');
      }
      registerCanonicalId(globalIds, asset.id, 'asset');
      if (!Array.isArray(asset.finishSlots)) {
        throw new Error(`asset ${asset.id} finishSlots must be an array`);
      }
      assetCatalogById.set(asset.id, asset);
    }
  }

  if (!Array.isArray(candidate.entities)) throw new Error('entities must be an array');
  if (!candidate.assetCatalog && candidate.entities.length > 0) {
    throw new Error('assetCatalog is required when entities are present');
  }
  const entityIds = new Set<string>();
  for (const entity of candidate.entities) {
    if (typeof entity.id !== 'string' || entity.id.length === 0) {
      throw new Error('entity.id is required and must be a non-empty string');
    }
    registerCanonicalId(globalIds, entity.id, 'entity');
    entityIds.add(entity.id);
    if (typeof entity.assetId !== 'string' || entity.assetId.length === 0) {
      throw new Error(`entity ${entity.id} assetId is required`);
    }
    if (!spaceIds.has(entity.anchorSpaceId)) {
      throw new Error(`entity ${entity.id} anchorSpaceId ${entity.anchorSpaceId} not found in spaces`);
    }
    const asset = assetCatalogById.get(entity.assetId);
    if (!asset) {
      throw new Error(`entity ${entity.id} assetId ${entity.assetId} not found in assetCatalog`);
    }
    if (!Array.isArray(entity.materialOverrides)) throw new Error(`entity ${entity.id} materialOverrides must be an array`);
    for (const slotState of entity.materialOverrides) {
      assertFinishSlotState(slotState, `entity ${entity.id}`);
      if (slotState.materialId && materialIds.size > 0 && !materialIds.has(slotState.materialId)) {
        throw new Error(
          `entity ${entity.id} materialOverride slot ${slotState.slot} materialId ${slotState.materialId} not found in materialCatalog`
        );
      }
    }

    const allowedSlots = new Set(asset.finishSlots);
    for (const slotState of entity.materialOverrides) {
      if (!allowedSlots.has(slotState.slot)) {
        throw new Error(
          `entity ${entity.id} materialOverride slot ${slotState.slot} is not defined in asset ${entity.assetId} finishSlots`
        );
      }
    }
  }

  if (!Array.isArray(candidate.constraints)) throw new Error('constraints must be an array');
  const constraintIds = new Set<string>();
  for (const [index, constraint] of candidate.constraints.entries()) {
    if (!constraint || typeof constraint !== 'object') {
      throw new Error(`constraints[${index}] must be a non-null object`);
    }
    if (typeof constraint.id !== 'string' || constraint.id.length === 0) {
      throw new Error('constraint.id is required and must be a non-empty string');
    }
    assertUniqueId(constraintIds, constraint.id, 'constraint');
    if (constraint.type !== 'opening_clearance') {
      throw new Error(`constraint ${constraint.id} has unsupported type ${constraint.type}`);
    }
    if (typeof constraint.openingId !== 'string' || constraint.openingId.length === 0) {
      throw new Error(`constraint ${constraint.id} openingId is required and must be a non-empty string`);
    }
    if (typeof constraint.clearanceM !== 'number' || !Number.isFinite(constraint.clearanceM)) {
      throw new Error(`constraint ${constraint.id} clearanceM is required and must be a finite number`);
    }
    if (!openingIds.has(constraint.openingId)) {
      throw new Error(`constraint ${constraint.id} openingId ${constraint.openingId} not found in shell.openings`);
    }
  }

  if (candidate.waypoints && !Array.isArray(candidate.waypoints)) {
    throw new Error('waypoints must be an array when provided');
  }
  if (candidate.waypoints) {
    const waypointIds = new Set<string>();
    for (const waypoint of candidate.waypoints) {
      if (!waypoint.id) throw new Error('waypoint.id is required');
      assertUniqueId(waypointIds, waypoint.id, 'waypoint');
    }
  }

  if (candidate.history) {
    if (!Array.isArray(candidate.history)) {
      throw new Error('history must be an array when provided');
    }

    let previousRecordedAtMs = Number.NEGATIVE_INFINITY;
    for (const [index, entry] of candidate.history.entries()) {
      if (!entry.command || typeof entry.command.type !== 'string') {
        throw new Error(`history[${index}] command.type is required`);
      }
      if (!entry.inverse || typeof entry.inverse.type !== 'string') {
        throw new Error(`history[${index}] inverse.type is required`);
      }
      if (!entry.recordedAtIso) {
        throw new Error(`history[${index}] recordedAtIso is required`);
      }
      assertIsoTimestamp(entry.recordedAtIso, `history[${index}] recordedAtIso`);
      const recordedAtMs = Date.parse(entry.recordedAtIso);
      const capturedAtMs = Date.parse(candidate.snapshot.capturedAtIso);
      if (recordedAtMs > capturedAtMs) {
        throw new Error(`history[${index}] recordedAtIso must not be after snapshot.capturedAtIso`);
      }
      if (index > 0 && recordedAtMs < previousRecordedAtMs) {
        throw new Error(`history[${index}] recordedAtIso must be >= previous history timestamp`);
      }
      previousRecordedAtMs = recordedAtMs;
      if (!entry.provenance?.actor) {
        throw new Error(`history[${index}] provenance.actor is required`);
      }
      if (!entry.outcome?.status) {
        throw new Error(`history[${index}] outcome.status is required`);
      }
    }
  }
}

function assertMigrationProvenance(migration: ApartmentMigrationProvenance): void {
  if (!migration.fromSchemaVersion) {
    throw new Error('snapshot.migration.fromSchemaVersion is required');
  }
  if (!migration.toSchemaVersion) {
    throw new Error('snapshot.migration.toSchemaVersion is required');
  }
  if (!migration.migrationId) {
    throw new Error('snapshot.migration.migrationId is required');
  }
  if (!migration.revisionBoundary?.toSnapshotId) {
    throw new Error('snapshot.migration.revisionBoundary.toSnapshotId is required');
  }
  if (!migration.migratedAtIso) {
    throw new Error('snapshot.migration.migratedAtIso is required');
  }
}

function registerCanonicalId(globalIds: Map<string, string>, id: string, scope: string): void {
  const existingScope = globalIds.get(id);
  if (existingScope) {
    if (existingScope === scope) {
      throw new Error(`${scope}.id ${id} must be unique`);
    }
    throw new Error(`duplicate id ${id} found in ${existingScope} and ${scope}`);
  }
  globalIds.set(id, scope);
}

function assertFinishSlotState(slotState: unknown, owner: string): asserts slotState is FinishSlotState {
  if (!slotState || typeof slotState !== 'object') {
    throw new Error(`${owner} slot state must be an object`);
  }

  const candidate = slotState as Partial<FinishSlotState>;
  if (typeof candidate.slot !== 'string' || candidate.slot.length === 0) {
    throw new Error(`${owner} slot name is required`);
  }

  const hasColor = typeof candidate.colorHex === 'string' && candidate.colorHex.length > 0;
  const hasMaterial = typeof candidate.materialId === 'string' && candidate.materialId.length > 0;
  if (!hasColor && !hasMaterial) {
    throw new Error(`${owner} slot ${candidate.slot} must declare colorHex or materialId`);
  }
}

function collectLegacyAssetFinishSlots(
  entities: Array<Omit<ApartmentEntity, 'materialOverrides'> & { materialOverrides?: FinishSlotState[] }> | undefined,
  history: Array<Partial<ApartmentHistoryEntry> & {
    command?: ApartmentHistoryEntry['command'];
    inverse?: ApartmentHistoryEntry['inverse'];
  }> | undefined
): Map<string, Set<string>> {
  const slotsByAssetId = new Map<string, Set<string>>();
  const entityAssetIdByEntityId = new Map<string, string>();

  for (const entity of entities ?? []) {
    if (!entity?.id || !entity.assetId) continue;
    entityAssetIdByEntityId.set(entity.id, entity.assetId);
    addFinishSlots(slotsByAssetId, entity.assetId, entity.materialOverrides);
  }

  const applyHistoryCommand = (command: ApartmentHistoryEntry['command'] | ApartmentHistoryEntry['inverse'] | undefined) => {
    if (!command || typeof command !== 'object') return;
    const type = (command as { type?: unknown }).type;
    if (typeof type !== 'string') return;

    if (type === 'add_entity') {
      const entity = (command as { entity?: unknown }).entity;
      if (!entity || typeof entity !== 'object') return;
      const candidate = entity as { id?: unknown; assetId?: unknown; materialOverrides?: unknown };
      if (typeof candidate.id === 'string' && typeof candidate.assetId === 'string') {
        entityAssetIdByEntityId.set(candidate.id, candidate.assetId);
        addFinishSlots(slotsByAssetId, candidate.assetId, candidate.materialOverrides);
      }
      return;
    }

    if (type === 'update_entity_material') {
      const entityId = (command as { entityId?: unknown }).entityId;
      if (typeof entityId !== 'string') return;
      const assetId = entityAssetIdByEntityId.get(entityId);
      if (!assetId) return;
      addFinishSlots(slotsByAssetId, assetId, (command as { materialOverrides?: unknown }).materialOverrides);
    }
  };

  for (const entry of history ?? []) {
    applyHistoryCommand(entry.command);
    applyHistoryCommand(entry.inverse);
  }

  return slotsByAssetId;
}

function addFinishSlots(slotsByAssetId: Map<string, Set<string>>, assetId: string, materialOverrides: unknown): void {
  if (!Array.isArray(materialOverrides)) return;
  let slots = slotsByAssetId.get(assetId);
  if (!slots) {
    slots = new Set<string>();
    slotsByAssetId.set(assetId, slots);
  }

  for (const override of materialOverrides) {
    if (!override || typeof override !== 'object') continue;
    const slot = (override as { slot?: unknown }).slot;
    if (typeof slot === 'string' && slot.length > 0) {
      slots.add(slot);
    }
  }
}

function mergeFinishSlots(existingSlots: string[] | undefined, inferredSlots: Set<string> | undefined): string[] {
  const merged = new Set<string>();
  for (const slot of existingSlots ?? []) {
    if (typeof slot === 'string' && slot.length > 0) {
      merged.add(slot);
    }
  }
  for (const slot of inferredSlots ?? []) {
    if (slot.length > 0) {
      merged.add(slot);
    }
  }
  return Array.from(merged);
}

function assertUniqueId(seen: Set<string>, id: string, label: string): void {
  if (seen.has(id)) {
    throw new Error(`${label}.id ${id} must be unique`);
  }
  seen.add(id);
}

function assertIsoTimestamp(value: string, label: string): void {
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.toISOString() !== value) {
    throw new Error(`${label} must be a valid ISO-8601 timestamp`);
  }
}
