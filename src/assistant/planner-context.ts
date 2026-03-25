export type PlannerContextBudgetTier = 'small' | 'standard' | 'heavy';

export interface PlannerConstraint {
  id: string;
  detail: string;
}

export interface PlannerCatalogCandidate {
  id: string;
  label: string;
}

export interface PlannerHistoryTurn {
  turnId: string;
  summary: string;
}

export interface PlannerContextEnvelopeInput {
  requestId: string;
  snapshotRevisionRef: string;
  selectedTargetIds: string[];
  activeConstraints: PlannerConstraint[];
  catalogCandidates: PlannerCatalogCandidate[];
  recentHistory: PlannerHistoryTurn[];
}

export interface PlannerContextCompactedEnvelope extends PlannerContextEnvelopeInput {}

export interface PlannerContextTierPolicy {
  tokenTarget: number;
  maxCatalogCandidates: number;
  minCatalogCandidates: number;
  maxRecentHistory: number;
}

export interface PlannerContextBudgetPolicy {
  version: string;
  tiers: Record<PlannerContextBudgetTier, PlannerContextTierPolicy>;
}

export type PlannerContextOverflowReason =
  | 'mandatory_anchors_exceed_budget'
  | 'minimum_catalog_exceeds_budget';

export interface PlannerContextCompactionMetadata {
  policyVersion: string;
  selectedTier: PlannerContextBudgetTier;
  tokenTarget: number;
  estimatedTokens: number;
  removedFields: string[];
  retainedSections: string[];
  overflowReason?: PlannerContextOverflowReason;
}

export type PlannerContextCompactionResult =
  | {
      outcome: 'ready';
      envelope: PlannerContextCompactedEnvelope;
      metadata: PlannerContextCompactionMetadata;
    }
  | {
      outcome: 'needs_clarification' | 'needs_rescope';
      reason: string;
      metadata: PlannerContextCompactionMetadata;
    };

export interface PlannerContextCompactionOptions {
  tokenTargetOverride?: number;
}

export const PLANNER_CONTEXT_BUDGET_POLICY_VERSION = 'planner-context-budget/v1';

// Policy is governance-controlled; update version and spec references with any threshold change.
export const PLANNER_CONTEXT_BUDGET_POLICY: PlannerContextBudgetPolicy = Object.freeze({
  version: PLANNER_CONTEXT_BUDGET_POLICY_VERSION,
  tiers: {
    small: Object.freeze({
      tokenTarget: 280,
      maxCatalogCandidates: 2,
      minCatalogCandidates: 1,
      maxRecentHistory: 1
    }),
    standard: Object.freeze({
      tokenTarget: 520,
      maxCatalogCandidates: 4,
      minCatalogCandidates: 2,
      maxRecentHistory: 3
    }),
    heavy: Object.freeze({
      tokenTarget: 900,
      maxCatalogCandidates: 8,
      minCatalogCandidates: 3,
      maxRecentHistory: 6
    })
  }
});

const TOKEN_DIVISOR = 2;

export function compactPlannerContext(
  input: PlannerContextEnvelopeInput,
  tier: PlannerContextBudgetTier,
  options: PlannerContextCompactionOptions = {}
): PlannerContextCompactionResult {
  const policy = PLANNER_CONTEXT_BUDGET_POLICY.tiers[tier];
  const tokenTarget = options.tokenTargetOverride ?? policy.tokenTarget;
  const removedFields: string[] = [];

  const normalizedAnchors = normalizeAnchors(input);
  const mandatoryAnchorTokens = estimateEnvelopeTokens({
    ...normalizedAnchors,
    catalogCandidates: [],
    recentHistory: []
  });
  if (mandatoryAnchorTokens > tokenTarget) {
    return {
      outcome: 'needs_rescope',
      reason: `mandatory anchors exceed tier budget (${mandatoryAnchorTokens} > ${tokenTarget})`,
      metadata: {
        policyVersion: PLANNER_CONTEXT_BUDGET_POLICY.version,
        selectedTier: tier,
        tokenTarget,
        estimatedTokens: mandatoryAnchorTokens,
        removedFields,
        retainedSections: retainedSections({
          ...normalizedAnchors,
          catalogCandidates: [],
          recentHistory: []
        }),
        overflowReason: 'mandatory_anchors_exceed_budget'
      }
    };
  }

  const normalizedCatalog = normalizeCatalogCandidates(input.catalogCandidates);
  const normalizedHistory = normalizeRecentHistory(input.recentHistory);

  const catalogCandidates = [...normalizedCatalog];
  const recentHistory = [...normalizedHistory];

  const workingEnvelope: PlannerContextCompactedEnvelope = {
    ...normalizedAnchors,
    catalogCandidates,
    recentHistory
  };

  compactToBudgetAndTierLimits(workingEnvelope, policy, tokenTarget, removedFields);

  const estimatedTokens = estimateEnvelopeTokens(workingEnvelope);
  if (estimatedTokens > tokenTarget) {
    return {
      outcome: 'needs_clarification',
      reason: `minimum catalog candidates still exceed tier budget (${estimatedTokens} > ${tokenTarget})`,
      metadata: {
        policyVersion: PLANNER_CONTEXT_BUDGET_POLICY.version,
        selectedTier: tier,
        tokenTarget,
        estimatedTokens,
        removedFields,
        retainedSections: retainedSections(workingEnvelope),
        overflowReason: 'minimum_catalog_exceeds_budget'
      }
    };
  }

  return {
    outcome: 'ready',
    envelope: workingEnvelope,
    metadata: {
      policyVersion: PLANNER_CONTEXT_BUDGET_POLICY.version,
      selectedTier: tier,
      tokenTarget,
      estimatedTokens,
      removedFields,
      retainedSections: retainedSections(workingEnvelope)
    }
  };
}

function compactToBudgetAndTierLimits(
  envelope: PlannerContextCompactedEnvelope,
  policy: PlannerContextTierPolicy,
  tokenTarget: number,
  removedFields: string[]
) {
  while (true) {
    if (envelope.recentHistory.length > policy.maxRecentHistory) {
      const removed = envelope.recentHistory.pop();
      if (removed) {
        removedFields.push(`recentHistory[${removed.turnId}]`);
      }
      continue;
    }
    if (envelope.catalogCandidates.length > policy.maxCatalogCandidates) {
      const removed = envelope.catalogCandidates.pop();
      if (removed) {
        removedFields.push(`catalogCandidates[${removed.id}]`);
      }
      continue;
    }
    if (estimateEnvelopeTokens(envelope) <= tokenTarget) {
      break;
    }
    if (envelope.recentHistory.length > 0) {
      const removed = envelope.recentHistory.pop();
      if (removed) {
        removedFields.push(`recentHistory[${removed.turnId}]`);
      }
      continue;
    }
    if (envelope.catalogCandidates.length > policy.minCatalogCandidates) {
      const removed = envelope.catalogCandidates.pop();
      if (removed) {
        removedFields.push(`catalogCandidates[${removed.id}]`);
      }
      continue;
    }
    break;
  }
}

function normalizeAnchors(input: PlannerContextEnvelopeInput): Omit<PlannerContextCompactedEnvelope, 'catalogCandidates' | 'recentHistory'> {
  return {
    requestId: input.requestId.trim(),
    snapshotRevisionRef: input.snapshotRevisionRef.trim(),
    selectedTargetIds: uniqueSorted(input.selectedTargetIds),
    activeConstraints: normalizeConstraints(input.activeConstraints)
  };
}

function normalizeConstraints(constraints: PlannerConstraint[]): PlannerConstraint[] {
  const byId = new Map<string, PlannerConstraint>();
  for (const constraint of constraints) {
    const id = constraint.id.trim();
    if (!id || byId.has(id)) {
      continue;
    }
    byId.set(id, { id, detail: constraint.detail.trim() });
  }
  return [...byId.values()].sort((left, right) => left.id.localeCompare(right.id));
}

function normalizeCatalogCandidates(candidates: PlannerCatalogCandidate[]): PlannerCatalogCandidate[] {
  const byId = new Map<string, PlannerCatalogCandidate>();
  for (const candidate of candidates) {
    const id = candidate.id.trim();
    if (!id || byId.has(id)) {
      continue;
    }
    byId.set(id, { id, label: candidate.label.trim() });
  }
  return [...byId.values()].sort((left, right) => left.id.localeCompare(right.id));
}

function normalizeRecentHistory(history: PlannerHistoryTurn[]): PlannerHistoryTurn[] {
  const byTurn = new Map<string, PlannerHistoryTurn>();
  for (const turn of history) {
    const turnId = turn.turnId.trim();
    if (!turnId || byTurn.has(turnId)) {
      continue;
    }
    byTurn.set(turnId, { turnId, summary: turn.summary.trim() });
  }
  return [...byTurn.values()].sort((left, right) => compareTurnIdsDescending(left.turnId, right.turnId));
}

function compareTurnIdsDescending(left: string, right: string): number {
  const leftNumericSuffix = parseTurnNumericSuffix(left);
  const rightNumericSuffix = parseTurnNumericSuffix(right);
  if (leftNumericSuffix !== null && rightNumericSuffix !== null && leftNumericSuffix !== rightNumericSuffix) {
    return rightNumericSuffix - leftNumericSuffix;
  }
  return right.localeCompare(left);
}

function parseTurnNumericSuffix(turnId: string): number | null {
  const match = /^turn-(\d+)$/.exec(turnId);
  if (!match) {
    return null;
  }
  return Number.parseInt(match[1], 10);
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((left, right) => left.localeCompare(right));
}

function retainedSections(envelope: PlannerContextCompactedEnvelope): string[] {
  const sections = ['requestAnchors', 'canonicalTargetIds', 'activeConstraints'];
  if (envelope.catalogCandidates.length > 0) {
    sections.push('minimumCatalogCandidates');
  }
  if (envelope.recentHistory.length > 0) {
    sections.push('boundedRecentHistory');
  }
  return sections;
}

function estimateEnvelopeTokens(envelope: PlannerContextCompactedEnvelope): number {
  const payload = stableStringify(envelope);
  return Math.ceil(payload.length / TOKEN_DIVISOR);
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort((left, right) => left.localeCompare(right));
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}
