export type ReviewArtifactState =
  | 'proposed'
  | 'preview_ready'
  | 'superseded'
  | 'cancelled'
  | 'approved'
  | 'rejected'
  | 'stale';

export type ReviewArtifactOutcomeCode =
  | 'eligible'
  | 'not_preview_ready'
  | 'already_terminal'
  | 'superseded_by_newer_plan'
  | 'committed_state_drift';

export interface ReviewArtifactLineage {
  reviewId: string;
  planId: string;
  planVersion: number;
  baseDocumentRevision: string;
  createdAt: string;
}

export interface ReviewArtifactTerminalOutcome {
  status: Extract<ReviewArtifactState, 'approved' | 'rejected' | 'stale' | 'cancelled' | 'superseded'>;
  reason: string;
  occurredAt: string;
  code: Exclude<ReviewArtifactOutcomeCode, 'eligible' | 'not_preview_ready'>;
}

export interface ReviewArtifact extends ReviewArtifactLineage {
  state: ReviewArtifactState;
  artifactId: string;
  supersededByArtifactId?: string;
  terminalOutcome?: ReviewArtifactTerminalOutcome;
}

export interface StageReviewArtifactInput {
  reviewId: string;
  planId: string;
  artifactId: string;
  baseDocumentRevision: string;
  createdAt: string;
}

export interface StageReviewArtifactResult {
  artifact: ReviewArtifact;
  supersededArtifactIds: string[];
  updatedArtifacts: ReviewArtifact[];
}

export type ReviewArtifactEligibility =
  | {
      eligible: true;
      artifactId: string;
      state: ReviewArtifactState;
      code: 'eligible';
      message: string;
    }
  | {
      eligible: false;
      artifactId: string;
      state: ReviewArtifactState;
      code: Exclude<ReviewArtifactOutcomeCode, 'eligible'>;
      message: string;
    };

export function stageReviewArtifact(
  input: StageReviewArtifactInput,
  existingArtifacts: ReviewArtifact[]
): StageReviewArtifactResult {
  assertLineageInput(input);
  assertArtifactIdUniqueness(input, existingArtifacts);

  const lineageArtifacts = existingArtifacts.filter(
    (artifact) => artifact.reviewId === input.reviewId && artifact.planId === input.planId
  );
  const nextPlanVersion = lineageArtifacts.reduce((max, artifact) => Math.max(max, artifact.planVersion), 0) + 1;

  const staged: ReviewArtifact = {
    artifactId: input.artifactId,
    reviewId: input.reviewId,
    planId: input.planId,
    planVersion: nextPlanVersion,
    baseDocumentRevision: input.baseDocumentRevision,
    createdAt: input.createdAt,
    state: 'preview_ready'
  };

  const supersededArtifactIds: string[] = [];
  const updatedArtifacts = existingArtifacts.map((artifact) => {
    if (artifact.reviewId !== staged.reviewId || artifact.planId !== staged.planId) {
      return artifact;
    }
    if (artifact.state !== 'proposed' && artifact.state !== 'preview_ready') {
      return artifact;
    }
    supersededArtifactIds.push(artifact.artifactId);
    return markSuperseded(artifact, staged.artifactId, staged.createdAt);
  });

  updatedArtifacts.push(staged);
  return {
    artifact: staged,
    supersededArtifactIds,
    updatedArtifacts
  };
}

export function evaluateApprovalEligibility(
  artifact: ReviewArtifact,
  currentCommittedRevision: string
): ReviewArtifactEligibility {
  if (artifact.state === 'superseded') {
    return {
      eligible: false,
      artifactId: artifact.artifactId,
      state: artifact.state,
      code: 'superseded_by_newer_plan',
      message: `Artifact ${artifact.artifactId} is superseded and cannot be approved.`
    };
  }

  if (artifact.state === 'stale') {
    const outcomeCode = artifact.terminalOutcome?.code ?? 'committed_state_drift';
    const outcomeReason = artifact.terminalOutcome?.reason;

    return {
      eligible: false,
      artifactId: artifact.artifactId,
      state: artifact.state,
      code: outcomeCode,
      message: outcomeReason
        ? `Artifact ${artifact.artifactId} is stale: ${outcomeReason}`
        : `Artifact ${artifact.artifactId} is stale and cannot be approved.`
    };
  }

  if (artifact.state === 'approved' || artifact.state === 'rejected' || artifact.state === 'cancelled') {
    return {
      eligible: false,
      artifactId: artifact.artifactId,
      state: artifact.state,
      code: 'already_terminal',
      message: `Artifact ${artifact.artifactId} is in terminal state ${artifact.state}.`
    };
  }

  if (artifact.baseDocumentRevision !== currentCommittedRevision) {
    return {
      eligible: false,
      artifactId: artifact.artifactId,
      state: artifact.state,
      code: 'committed_state_drift',
      message: `Artifact ${artifact.artifactId} is stale because committed revision changed.`
    };
  }

  if (artifact.state !== 'preview_ready') {
    return {
      eligible: false,
      artifactId: artifact.artifactId,
      state: artifact.state,
      code: 'not_preview_ready',
      message: `Artifact ${artifact.artifactId} must be preview_ready before approval.`
    };
  }

  return {
    eligible: true,
    artifactId: artifact.artifactId,
    state: artifact.state,
    code: 'eligible',
    message: `Artifact ${artifact.artifactId} is eligible for approval.`
  };
}

export function markArtifactStale(artifact: ReviewArtifact, reason: string, occurredAt: string): ReviewArtifact {
  if (artifact.state === 'superseded' || artifact.state === 'approved' || artifact.state === 'rejected' || artifact.state === 'cancelled' || artifact.state === 'stale') {
    return artifact;
  }

  return {
    ...artifact,
    state: 'stale',
    terminalOutcome: {
      status: 'stale',
      reason,
      occurredAt,
      code: 'committed_state_drift'
    }
  };
}

function markSuperseded(artifact: ReviewArtifact, supersededByArtifactId: string, occurredAt: string): ReviewArtifact {
  return {
    ...artifact,
    state: 'superseded',
    supersededByArtifactId,
    terminalOutcome: {
      status: 'superseded',
      reason: `Superseded by artifact ${supersededByArtifactId}`,
      occurredAt,
      code: 'superseded_by_newer_plan'
    }
  };
}

function assertLineageInput(input: StageReviewArtifactInput): void {
  if (!input.reviewId) throw new Error('reviewId is required');
  if (!input.planId) throw new Error('planId is required');
  if (!input.artifactId) throw new Error('artifactId is required');
  if (!input.baseDocumentRevision) throw new Error('baseDocumentRevision is required');
  if (!input.createdAt) throw new Error('createdAt is required');
}

function assertArtifactIdUniqueness(input: StageReviewArtifactInput, existingArtifacts: ReviewArtifact[]): void {
  if (existingArtifacts.some((artifact) => artifact.artifactId === input.artifactId)) {
    throw new Error(`artifactId "${input.artifactId}" already exists`);
  }
}
