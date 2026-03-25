import type { ApartmentDocument } from './apartment-document';
import { applyApartmentCommand, type ApartmentCommand } from './apartment-commands';

export interface CatalogPolicySnapshot {
  revisionId: string;
  approvedAssetIds: string[];
  retiredAssetIds: string[];
  compatibilityAssetIdsByRequestKey?: Record<string, string[]>;
}

export interface CatalogCandidate {
  command: ApartmentCommand;
}

export interface PlannerUiParityCycleInput {
  document: ApartmentDocument;
  requestKey: string;
  policySnapshot: CatalogPolicySnapshot;
  plannerCandidates: CatalogCandidate[];
  uiCandidates: CatalogCandidate[];
}

interface EffectiveCandidate {
  command: ApartmentCommand;
  deterministicId: string;
}

interface FilterResult {
  effective: EffectiveCandidate[];
  rejected: EffectiveCandidate[];
}

export interface PlannerUiParitySuccess {
  status: 'ok';
  policyRevisionId: string;
  orderedCandidateIds: string[];
  selectedCommand?: ApartmentCommand;
}

export interface PlannerUiParityFailure {
  status: 'parity_mismatch';
  reasonCode: 'planner_policy_violation' | 'candidate_set_mismatch';
  policyRevisionId: string;
  nonCommit: true;
  message: string;
  guidance: string;
  plannerOnlyCandidateIds: string[];
  uiOnlyCandidateIds: string[];
  plannerPolicyRejectedCandidateIds: string[];
}

export type PlannerUiParityResult = PlannerUiParitySuccess | PlannerUiParityFailure;

export function defaultCatalogPolicySnapshot(document: ApartmentDocument): CatalogPolicySnapshot {
  return {
    revisionId: document.snapshot.snapshotId,
    approvedAssetIds: (document.assetCatalog ?? []).map((asset) => asset.id),
    retiredAssetIds: []
  };
}

export function evaluatePlannerUiCatalogParity(input: PlannerUiParityCycleInput): PlannerUiParityResult {
  const planner = filterCandidatesByPolicy(input.plannerCandidates, input.policySnapshot, input.requestKey);
  const ui = filterCandidatesByPolicy(input.uiCandidates, input.policySnapshot, input.requestKey);

  if (planner.rejected.length > 0) {
    return mismatchResult(
      'planner_policy_violation',
      input.policySnapshot.revisionId,
      planner,
      ui,
      'Planner suggested one or more options that do not satisfy the active catalog policy snapshot.'
    );
  }

  const plannerIds = planner.effective.map((candidate) => candidate.deterministicId);
  const uiIds = ui.effective.map((candidate) => candidate.deterministicId);

  if (!sameSet(plannerIds, uiIds)) {
    return mismatchResult(
      'candidate_set_mismatch',
      input.policySnapshot.revisionId,
      planner,
      ui,
      'Planner/UI candidate parity failed for the active catalog policy snapshot.'
    );
  }

  const ordered = [...planner.effective].sort((a, b) => compareDeterministicIds(a.deterministicId, b.deterministicId));
  const selectedCommand = ordered.map((candidate) => candidate.command).find((candidate) => isCommandValid(input.document, candidate));

  return {
    status: 'ok',
    policyRevisionId: input.policySnapshot.revisionId,
    orderedCandidateIds: ordered.map((candidate) => candidate.deterministicId),
    selectedCommand
  };
}

function filterCandidatesByPolicy(
  candidates: CatalogCandidate[],
  policySnapshot: CatalogPolicySnapshot,
  requestKey: string
): FilterResult {
  const approved = new Set(policySnapshot.approvedAssetIds);
  const retired = new Set(policySnapshot.retiredAssetIds);
  const compatibilityForRequest = policySnapshot.compatibilityAssetIdsByRequestKey?.[requestKey];
  const compatible = compatibilityForRequest ? new Set(compatibilityForRequest) : undefined;

  const effective: EffectiveCandidate[] = [];
  const rejected: EffectiveCandidate[] = [];

  for (const candidate of candidates) {
    const effectiveCandidate: EffectiveCandidate = {
      command: candidate.command,
      deterministicId: deterministicCandidateId(candidate.command)
    };

    const assetId = candidateAssetId(candidate.command);
    if (!assetId) {
      effective.push(effectiveCandidate);
      continue;
    }

    const isApproved = approved.has(assetId);
    const isRetired = retired.has(assetId);
    const isCompatible = compatible ? compatible.has(assetId) : true;

    if (!isApproved || isRetired || !isCompatible) {
      rejected.push(effectiveCandidate);
      continue;
    }

    effective.push(effectiveCandidate);
  }

  return {
    effective: dedupeAndSortCandidates(effective),
    rejected: dedupeAndSortCandidates(rejected)
  };
}

function mismatchResult(
  reasonCode: PlannerUiParityFailure['reasonCode'],
  policyRevisionId: string,
  planner: FilterResult,
  ui: FilterResult,
  message: string
): PlannerUiParityFailure {
  const plannerEffectiveIds = planner.effective.map((candidate) => candidate.deterministicId);
  const uiEffectiveIds = ui.effective.map((candidate) => candidate.deterministicId);

  return {
    status: 'parity_mismatch',
    reasonCode,
    policyRevisionId,
    nonCommit: true,
    message: `${message} No changes were committed.`,
    guidance: 'Refresh catalog-backed suggestions and review candidates again before applying.',
    plannerOnlyCandidateIds: difference(plannerEffectiveIds, uiEffectiveIds),
    uiOnlyCandidateIds: difference(uiEffectiveIds, plannerEffectiveIds),
    plannerPolicyRejectedCandidateIds: planner.rejected.map((candidate) => candidate.deterministicId)
  };
}

function sameSet(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const leftSet = new Set(left);
  if (leftSet.size !== right.length) return false;
  for (const id of right) {
    if (!leftSet.has(id)) return false;
  }
  return true;
}

function difference(left: string[], right: string[]): string[] {
  const rightSet = new Set(right);
  return left.filter((id) => !rightSet.has(id)).sort();
}

function dedupeAndSortCandidates(candidates: EffectiveCandidate[]): EffectiveCandidate[] {
  const byId = new Map<string, EffectiveCandidate>();
  for (const candidate of candidates) {
    if (!byId.has(candidate.deterministicId)) {
      byId.set(candidate.deterministicId, candidate);
    }
  }
  return [...byId.values()].sort((a, b) => compareDeterministicIds(a.deterministicId, b.deterministicId));
}

function compareDeterministicIds(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function isCommandValid(document: ApartmentDocument, command: ApartmentCommand): boolean {
  try {
    applyApartmentCommand(document, command);
    return true;
  } catch {
    return false;
  }
}

function candidateAssetId(command: ApartmentCommand): string | null {
  if (command.type !== 'add_entity') return null;
  return command.entity.assetId;
}

function deterministicCandidateId(command: ApartmentCommand): string {
  return canonicalJsonStringify(normalizeForDeterministicId(command));
}

function normalizeForDeterministicId(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeForDeterministicId(item));
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  const input = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  for (const key of Object.keys(input).sort()) {
    output[key] = normalizeForDeterministicId(input[key]);
  }

  return output;
}

function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(value);
}
