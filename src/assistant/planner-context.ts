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

export const PLANNER_CONTEXT_MANDATORY_ANCHORS = Object.freeze([
  'requestId',
  'snapshotRevisionRef',
  'selectedTargetIds',
  'activeConstraints'
] as const);

export type PlannerContextMandatoryAnchor = (typeof PLANNER_CONTEXT_MANDATORY_ANCHORS)[number];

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

export interface PlannerContextBudgetCompatibilityEvidence {
  policyVersion: string;
  rationale: string;
  compatibilityAssessment: 'backward-compatible' | 'breaking';
}

export interface PlannerContextBudgetPolicyGovernanceInput {
  baselinePolicy: PlannerContextBudgetPolicy;
  candidatePolicy: PlannerContextBudgetPolicy;
  baselineMandatoryAnchors?: readonly string[];
  candidateMandatoryAnchors?: readonly string[];
  compatibilityEvidence?: PlannerContextBudgetCompatibilityEvidence;
}

export type PlannerContextBudgetPolicyGovernanceViolationCode =
  | 'POLICY_CHANGE_WITHOUT_VERSION_BUMP'
  | 'POLICY_CHANGE_MISSING_COMPATIBILITY_EVIDENCE'
  | 'POLICY_CHANGE_EVIDENCE_VERSION_MISMATCH'
  | 'POLICY_CHANGE_MISSING_RATIONALE';

export interface PlannerContextBudgetPolicyGovernanceViolation {
  code: PlannerContextBudgetPolicyGovernanceViolationCode;
  message: string;
}

export interface PlannerContextBudgetPolicyGovernanceReport {
  blocking: boolean;
  policyChanged: boolean;
  thresholdDiffs: string[];
  mandatoryAnchorDiffs: string[];
  violations: PlannerContextBudgetPolicyGovernanceViolation[];
}

export interface PlannerContextBudgetPolicyGovernanceRelease {
  version: string;
  previousVersion?: string;
  policy: PlannerContextBudgetPolicy;
  mandatoryAnchors: readonly string[];
  compatibilityEvidence?: PlannerContextBudgetCompatibilityEvidence;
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

const PLANNER_CONTEXT_BUDGET_POLICY_LOCKED_V1: PlannerContextBudgetPolicy = Object.freeze({
  version: 'planner-context-budget/v1',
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

const PLANNER_CONTEXT_MANDATORY_ANCHORS_LOCKED_V1 = Object.freeze([
  'requestId',
  'snapshotRevisionRef',
  'selectedTargetIds',
  'activeConstraints'
]) as const;

export const PLANNER_CONTEXT_BUDGET_POLICY_GOVERNANCE_RELEASES = Object.freeze([
  Object.freeze({
    version: 'planner-context-budget/v1',
    policy: PLANNER_CONTEXT_BUDGET_POLICY_LOCKED_V1,
    mandatoryAnchors: PLANNER_CONTEXT_MANDATORY_ANCHORS_LOCKED_V1
  })
]) as readonly PlannerContextBudgetPolicyGovernanceRelease[];

const POLICY_TIER_ORDER: PlannerContextBudgetTier[] = ['small', 'standard', 'heavy'];
const POLICY_THRESHOLD_FIELDS: (keyof PlannerContextTierPolicy)[] = [
  'tokenTarget',
  'maxCatalogCandidates',
  'minCatalogCandidates',
  'maxRecentHistory'
];

const TOKEN_DIVISOR = 2;

export function evaluatePlannerContextBudgetPolicyGovernance(
  input: PlannerContextBudgetPolicyGovernanceInput
): PlannerContextBudgetPolicyGovernanceReport {
  const thresholdDiffs = diffTierThresholds(input.baselinePolicy, input.candidatePolicy);
  const mandatoryAnchorDiffs = diffMandatoryAnchors(
    input.baselineMandatoryAnchors ?? PLANNER_CONTEXT_MANDATORY_ANCHORS,
    input.candidateMandatoryAnchors ?? PLANNER_CONTEXT_MANDATORY_ANCHORS
  );

  const policyChanged = thresholdDiffs.length > 0 || mandatoryAnchorDiffs.length > 0;
  if (!policyChanged) {
    return {
      blocking: false,
      policyChanged: false,
      thresholdDiffs,
      mandatoryAnchorDiffs,
      violations: []
    };
  }

  const violations: PlannerContextBudgetPolicyGovernanceViolation[] = [];
  if (input.baselinePolicy.version.trim() === input.candidatePolicy.version.trim()) {
    violations.push({
      code: 'POLICY_CHANGE_WITHOUT_VERSION_BUMP',
      message: 'Policy thresholds or mandatory anchors changed without bumping policy version.'
    });
  }

  const evidence = input.compatibilityEvidence;
  if (!evidence) {
    violations.push({
      code: 'POLICY_CHANGE_MISSING_COMPATIBILITY_EVIDENCE',
      message: 'Policy changed without compatibility metadata evidence.'
    });
  } else {
    if (evidence.policyVersion.trim() !== input.candidatePolicy.version.trim()) {
      violations.push({
        code: 'POLICY_CHANGE_EVIDENCE_VERSION_MISMATCH',
        message: 'Compatibility evidence policyVersion does not match candidate policy version.'
      });
    }
    if (evidence.rationale.trim().length === 0) {
      violations.push({
        code: 'POLICY_CHANGE_MISSING_RATIONALE',
        message: 'Compatibility evidence must include a non-empty rationale.'
      });
    }
  }

  return {
    blocking: violations.length > 0,
    policyChanged,
    thresholdDiffs,
    mandatoryAnchorDiffs,
    violations
  };
}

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

export function assertPlannerContextBudgetPolicyGovernance(
  policy: PlannerContextBudgetPolicy = PLANNER_CONTEXT_BUDGET_POLICY,
  mandatoryAnchors: readonly string[] = PLANNER_CONTEXT_MANDATORY_ANCHORS
): void {
  const currentRelease = PLANNER_CONTEXT_BUDGET_POLICY_GOVERNANCE_RELEASES.find((release) => release.version === policy.version);
  if (!currentRelease) {
    throw new Error(
      `planner context budget governance metadata missing for version ${policy.version}; add a governed release entry with previousVersion and compatibilityEvidence`
    );
  }

  const driftReport = evaluatePlannerContextBudgetPolicyGovernance({
    baselinePolicy: currentRelease.policy,
    candidatePolicy: policy,
    baselineMandatoryAnchors: currentRelease.mandatoryAnchors,
    candidateMandatoryAnchors: mandatoryAnchors
  });
  if (driftReport.policyChanged) {
    throw new Error(
      `planner context budget policy drift detected for ${policy.version}: ${formatGovernanceViolationCodes(driftReport)}; bump version and publish governed compatibility evidence`
    );
  }

  if (!currentRelease.previousVersion) {
    return;
  }

  const previousRelease = PLANNER_CONTEXT_BUDGET_POLICY_GOVERNANCE_RELEASES.find(
    (release) => release.version === currentRelease.previousVersion
  );
  if (!previousRelease) {
    throw new Error(
      `planner context budget governance metadata missing baseline release ${currentRelease.previousVersion} for ${currentRelease.version}`
    );
  }
  if (!currentRelease.compatibilityEvidence) {
    throw new Error(
      `planner context budget governance metadata missing compatibilityEvidence for ${currentRelease.version}`
    );
  }

  const transitionReport = evaluatePlannerContextBudgetPolicyGovernance({
    baselinePolicy: previousRelease.policy,
    candidatePolicy: currentRelease.policy,
    baselineMandatoryAnchors: previousRelease.mandatoryAnchors,
    candidateMandatoryAnchors: currentRelease.mandatoryAnchors,
    compatibilityEvidence: currentRelease.compatibilityEvidence
  });
  if (transitionReport.blocking) {
    throw new Error(
      `planner context budget policy transition ${currentRelease.previousVersion}->${currentRelease.version} is not governance-compliant: ${formatGovernanceViolationCodes(transitionReport)}`
    );
  }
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
  return [...byId.values()].sort((left, right) => compareStringsDeterministically(left.id, right.id));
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
  return [...byId.values()].sort((left, right) => compareStringsDeterministically(left.id, right.id));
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
  return compareStringsDeterministically(right, left);
}

function parseTurnNumericSuffix(turnId: string): number | null {
  const match = /^turn-(\d+)$/.exec(turnId);
  if (!match) {
    return null;
  }
  return Number.parseInt(match[1], 10);
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((left, right) =>
    compareStringsDeterministically(left, right)
  );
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
    const keys = Object.keys(record).sort((left, right) => compareStringsDeterministically(left, right));
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function diffTierThresholds(
  baselinePolicy: PlannerContextBudgetPolicy,
  candidatePolicy: PlannerContextBudgetPolicy
): string[] {
  const diffs: string[] = [];
  for (const tier of POLICY_TIER_ORDER) {
    const baselineTier = baselinePolicy.tiers[tier];
    const candidateTier = candidatePolicy.tiers[tier];
    for (const field of POLICY_THRESHOLD_FIELDS) {
      const baselineValue = baselineTier[field];
      const candidateValue = candidateTier[field];
      if (baselineValue !== candidateValue) {
        diffs.push(`tiers.${tier}.${field}:${baselineValue}->${candidateValue}`);
      }
    }
  }
  return diffs;
}

function diffMandatoryAnchors(
  baselineAnchors: readonly string[],
  candidateAnchors: readonly string[]
): string[] {
  const normalizedBaseline = normalizeAnchorList(baselineAnchors);
  const normalizedCandidate = normalizeAnchorList(candidateAnchors);
  const baselineSet = new Set(normalizedBaseline);
  const candidateSet = new Set(normalizedCandidate);

  const diffs: string[] = [];
  for (const anchor of normalizedBaseline) {
    if (!candidateSet.has(anchor)) {
      diffs.push(`anchors.removed.${anchor}`);
    }
  }
  for (const anchor of normalizedCandidate) {
    if (!baselineSet.has(anchor)) {
      diffs.push(`anchors.added.${anchor}`);
    }
  }
  return diffs;
}

function normalizeAnchorList(anchors: readonly string[]): string[] {
  return [...new Set(anchors.map((anchor) => anchor.trim()).filter((anchor) => anchor.length > 0))].sort(
    (left, right) => compareStringsDeterministically(left, right)
  );
}

function compareStringsDeterministically(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function formatGovernanceViolationCodes(report: PlannerContextBudgetPolicyGovernanceReport): string {
  if (report.violations.length === 0) {
    return 'no explicit violation code';
  }
  return report.violations.map((violation) => violation.code).join(',');
}

assertPlannerContextBudgetPolicyGovernance();
