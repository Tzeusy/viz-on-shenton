import type { ApartmentDocument, HistoryOutcomeStatus } from './apartment-document';
import {
  ApartmentCommandValidationError,
  applyApartmentCommand,
  type ApartmentCommandValidationPayload,
  type SingleApartmentCommand
} from './apartment-commands';

export type PlannerRiskTier = 'low' | 'medium' | 'high';

export interface PlannerInputSelection {
  entityIds: string[];
  surfaceIds: string[];
  spaceIds: string[];
}

export interface PlannerInputEnvelope {
  requestId: string;
  userRequest: string;
  snapshotRef: {
    apartmentId: string;
    schemaVersion: string;
    snapshotId: string;
    capturedAtIso: string;
  };
  selection: PlannerInputSelection;
  viewport: {
    focusedSpaceId?: string;
  };
  allowedAssets: Array<{
    id: string;
    kind: string;
    name: string;
    finishSlots: string[];
  }>;
  allowedMaterials: Array<{
    id: string;
    family?: string;
    compatibleAssetKinds?: string[];
    compatibleSlots?: string[];
  }>;
  activeConstraints: Array<{
    id: string;
    type: string;
  }>;
  recentHistory: Array<{
    recordedAtIso: string;
    commandType: string;
    outcomeStatus: HistoryOutcomeStatus;
    provenance: {
      actor: string;
      resolvedIntent?: string;
      selectedContextIds?: string[];
      structuredPlanSummary?: string;
    };
  }>;
}

export interface PlannerInputBuildOptions {
  requestId: string;
  userRequest: string;
  selectedEntityIds?: string[];
  selectedSurfaceIds?: string[];
  focusedSpaceId?: string;
  allowedAssetKinds?: string[];
  maxRecentHistoryEntries?: number;
}

export interface StructuredCommandPlan {
  planId: string;
  requestId: string;
  intentClass: string;
  riskTier: PlannerRiskTier;
  rationale: string;
  assumptions: string[];
  reviewRequired: boolean;
  commands: SingleApartmentCommand[];
}

export interface StructuredCommandPlanOptions {
  planId: string;
  requestId: string;
  intentClass: string;
  riskTier: PlannerRiskTier;
  rationale: string;
  assumptions?: string[];
  reviewRequired?: boolean;
  commands: SingleApartmentCommand[];
}

export interface StructuredPlanValidationResult {
  status: Exclude<HistoryOutcomeStatus, 'staged'>;
  summary: string;
  validationIssues: ApartmentCommandValidationPayload[];
}

export interface RecordAssistantPlanProvenanceOptions {
  userRequest: string;
  resolvedIntent: string;
  selectedContextIds: string[];
  plan: StructuredCommandPlan;
  validation: StructuredPlanValidationResult;
  outcomeStatus?: HistoryOutcomeStatus;
  outcomeReason?: string;
  recordedAtIso?: string;
}

export function buildPlannerInputEnvelope(
  document: ApartmentDocument,
  options: PlannerInputBuildOptions
): PlannerInputEnvelope {
  const selectedEntityIds = uniqueIds(options.selectedEntityIds).filter((entityId) =>
    document.entities.some((entity) => entity.id === entityId)
  );
  const selectedSurfaceIds = uniqueIds(options.selectedSurfaceIds).filter((surfaceId) =>
    document.surfaces.some((surface) => surface.id === surfaceId)
  );

  const spaceIds = new Set<string>();
  for (const entityId of selectedEntityIds) {
    const entity = document.entities.find((candidate) => candidate.id === entityId);
    if (entity?.anchorSpaceId) {
      spaceIds.add(entity.anchorSpaceId);
    }
  }

  if (options.focusedSpaceId && document.spaces.some((space) => space.id === options.focusedSpaceId)) {
    spaceIds.add(options.focusedSpaceId);
  }

  const recentHistory = (document.history ?? [])
    .slice(-Math.max(0, options.maxRecentHistoryEntries ?? 5))
    .map((entry) => ({
      recordedAtIso: entry.recordedAtIso,
      commandType: entry.command.type,
      outcomeStatus: entry.outcome.status,
      provenance: {
        actor: entry.provenance.actor,
        resolvedIntent: entry.provenance.resolvedIntent,
        selectedContextIds: entry.provenance.selectedContextIds,
        structuredPlanSummary: entry.provenance.structuredPlanSummary
      }
    }));

  return {
    requestId: options.requestId,
    userRequest: options.userRequest,
    snapshotRef: {
      apartmentId: document.apartmentId,
      schemaVersion: document.schemaVersion,
      snapshotId: document.snapshot.snapshotId,
      capturedAtIso: document.snapshot.capturedAtIso
    },
    selection: {
      entityIds: selectedEntityIds,
      surfaceIds: selectedSurfaceIds,
      spaceIds: Array.from(spaceIds)
    },
    viewport: {
      focusedSpaceId: options.focusedSpaceId
    },
    allowedAssets: (document.assetCatalog ?? [])
      .filter((asset) => {
        if (!options.allowedAssetKinds || options.allowedAssetKinds.length === 0) return true;
        return options.allowedAssetKinds.includes(asset.kind);
      })
      .map((asset) => ({
        id: asset.id,
        kind: asset.kind,
        name: asset.name,
        finishSlots: asset.finishSlots.map((slot) => slot.slot)
      })),
    allowedMaterials: allMaterials(document).map((material) => ({
      id: material.id,
      family: material.family,
      compatibleAssetKinds: material.compatibleAssetKinds,
      compatibleSlots: material.compatibleSlots
    })),
    activeConstraints: document.constraints.map((constraint) => ({
      id: constraint.id,
      type: constraint.type
    })),
    recentHistory
  };
}

export function createStructuredCommandPlan(options: StructuredCommandPlanOptions): StructuredCommandPlan {
  if (!options.planId.trim()) {
    throw new Error('planId is required');
  }
  if (!options.requestId.trim()) {
    throw new Error('requestId is required');
  }
  if (!options.intentClass.trim()) {
    throw new Error('intentClass is required');
  }
  if (!options.rationale.trim()) {
    throw new Error('rationale is required');
  }
  if (!Array.isArray(options.commands) || options.commands.length === 0) {
    throw new Error('commands must include at least one apartment command');
  }

  return {
    planId: options.planId,
    requestId: options.requestId,
    intentClass: options.intentClass,
    riskTier: options.riskTier,
    rationale: options.rationale,
    assumptions: [...(options.assumptions ?? [])],
    reviewRequired: options.reviewRequired ?? false,
    commands: structuredClone(options.commands)
  };
}

export function validateStructuredCommandPlan(
  document: ApartmentDocument,
  plan: StructuredCommandPlan
): StructuredPlanValidationResult {
  const candidate = structuredClone(document) as ApartmentDocument;

  try {
    applyApartmentCommand(candidate, {
      type: 'batch_apply',
      commands: plan.commands
    });

    return {
      status: 'accepted',
      summary: `Plan ${plan.planId} passed deterministic command validation`,
      validationIssues: []
    };
  } catch (caught) {
    if (caught instanceof ApartmentCommandValidationError) {
      const primary = caught.payload;
      return {
        status: 'rejected',
        summary: primary.summary,
        validationIssues: [primary]
      };
    }

    return {
      status: 'rejected',
      summary: `Unexpected validation failure: ${errorMessage(caught)}`,
      validationIssues: []
    };
  }
}

export function recordAssistantPlanProvenance(
  document: ApartmentDocument,
  options: RecordAssistantPlanProvenanceOptions
): ApartmentDocument {
  const targetStatus = options.outcomeStatus ?? options.validation.status;
  if (targetStatus === 'accepted' && options.validation.status !== 'accepted') {
    throw new Error('Cannot record accepted assistant outcome when validation failed');
  }

  if (targetStatus === 'accepted') {
    const applied = applyApartmentCommand(document, {
      type: 'batch_apply',
      commands: options.plan.commands
    });
    const history = [...(applied.history ?? [])];
    const last = history.at(-1);
    if (!last) {
      throw new Error('Accepted assistant plan must produce a history entry');
    }

    history[history.length - 1] = {
      ...last,
      provenance: {
        actor: 'assistant',
        userRequest: options.userRequest,
        resolvedIntent: options.resolvedIntent,
        selectedContextIds: uniqueIds(options.selectedContextIds),
        structuredPlanSummary: summarizePlan(options.plan)
      },
      outcome: {
        status: 'accepted',
        reason: options.outcomeReason ?? options.validation.summary,
        validationErrors: options.validation.validationIssues.map((issue) => issue.code)
      }
    };

    return {
      ...applied,
      history
    };
  }

  const next = structuredClone(document) as ApartmentDocument;
  const history = [...(next.history ?? [])];
  const recordedAtIso = options.recordedAtIso ?? new Date().toISOString();

  history.push({
    command: {
      type: 'batch_apply',
      commands: structuredClone(options.plan.commands)
    },
    inverse: {
      type: 'noop'
    },
    recordedAtIso,
    provenance: {
      actor: 'assistant',
      userRequest: options.userRequest,
      resolvedIntent: options.resolvedIntent,
      selectedContextIds: uniqueIds(options.selectedContextIds),
      structuredPlanSummary: summarizePlan(options.plan)
    },
    outcome: {
      status: targetStatus,
      reason: options.outcomeReason ?? options.validation.summary,
      validationErrors: options.validation.validationIssues.map((issue) => issue.code)
    }
  });

  next.history = history;
  return next;
}

function allMaterials(document: ApartmentDocument): Array<{
  id: string;
  family?: string;
  compatibleAssetKinds?: string[];
  compatibleSlots?: string[];
}> {
  return document.materialCatalog?.entries ?? [];
}

function summarizePlan(plan: StructuredCommandPlan): string {
  return [
    `plan=${plan.planId}`,
    `intent=${plan.intentClass}`,
    `risk=${plan.riskTier}`,
    `commands=${plan.commands.length}`,
    `reviewRequired=${String(plan.reviewRequired)}`
  ].join(' ');
}

function uniqueIds(ids: string[] | undefined): string[] {
  if (!ids) return [];
  const next = new Set<string>();
  for (const id of ids) {
    if (typeof id === 'string' && id.length > 0) {
      next.add(id);
    }
  }
  return Array.from(next);
}

function errorMessage(caught: unknown): string {
  return caught instanceof Error ? caught.message : String(caught);
}
