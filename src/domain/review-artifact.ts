export type ReviewArtifactStatus =
  | 'proposed'
  | 'preview_ready'
  | 'superseded'
  | 'cancelled'
  | 'approved'
  | 'rejected'
  | 'stale';

export type ReviewArtifactTerminalStatus = 'approved' | 'rejected' | 'cancelled' | 'stale';

export interface ReviewArtifactLineage {
  reviewId: string;
  planId: string;
  planVersion: number;
  baseDocumentRevision: string;
  createdAt: string;
}

export interface ReviewArtifactTerminalAudit {
  status: ReviewArtifactTerminalStatus;
  reason: string;
  occurredAt: string;
  code: string;
  lineage: {
    reviewId: string;
    planId: string;
    planVersion: number;
    baseDocumentRevision: string;
  };
}

export interface ReviewArtifact {
  status: ReviewArtifactStatus;
  lineage: ReviewArtifactLineage;
  supersededByPlanVersion?: number;
  terminalAudit?: ReviewArtifactTerminalAudit;
}

export interface ReviewArtifactTerminalTransitionInput {
  reason: string;
  occurredAt: string;
  code: string;
}

export interface ReviewArtifactApprovalEligibility {
  eligible: boolean;
  reason:
    | 'eligible'
    | 'artifact_not_preview_ready'
    | 'artifact_superseded'
    | 'artifact_terminal_approved'
    | 'artifact_terminal_rejected'
    | 'artifact_terminal_cancelled'
    | 'artifact_terminal_stale'
    | 'revision_mismatch';
}

export function createReviewArtifact(lineage: ReviewArtifactLineage): ReviewArtifact {
  return {
    status: 'proposed',
    lineage: structuredClone(lineage)
  };
}

export function markReviewArtifactPreviewReady(artifact: ReviewArtifact): ReviewArtifact {
  assertCurrentState(artifact, ['proposed'], 'mark preview ready');
  return {
    ...artifact,
    status: 'preview_ready'
  };
}

export function markReviewArtifactSuperseded(artifact: ReviewArtifact, supersededByPlanVersion: number): ReviewArtifact {
  assertCurrentState(artifact, ['proposed', 'preview_ready'], 'mark superseded');
  if (!Number.isInteger(supersededByPlanVersion) || supersededByPlanVersion <= artifact.lineage.planVersion) {
    throw new Error('supersededByPlanVersion must be greater than current planVersion');
  }

  return {
    ...artifact,
    status: 'superseded',
    supersededByPlanVersion
  };
}

export function cancelReviewArtifact(
  artifact: ReviewArtifact,
  transition: ReviewArtifactTerminalTransitionInput
): ReviewArtifact {
  assertCurrentState(artifact, ['proposed', 'preview_ready'], 'cancel');
  return toTerminalState(artifact, 'cancelled', transition);
}

export function approveReviewArtifact(
  artifact: ReviewArtifact,
  transition: ReviewArtifactTerminalTransitionInput
): ReviewArtifact {
  assertCurrentState(artifact, ['preview_ready'], 'approve');
  return toTerminalState(artifact, 'approved', transition);
}

export function rejectReviewArtifact(
  artifact: ReviewArtifact,
  transition: ReviewArtifactTerminalTransitionInput
): ReviewArtifact {
  assertCurrentState(artifact, ['preview_ready'], 'reject');
  return toTerminalState(artifact, 'rejected', transition);
}

export function markReviewArtifactStale(
  artifact: ReviewArtifact,
  transition: ReviewArtifactTerminalTransitionInput
): ReviewArtifact {
  assertCurrentState(artifact, ['proposed', 'preview_ready'], 'mark stale');
  return toTerminalState(artifact, 'stale', transition);
}

export function evaluateArtifactApprovalEligibility(
  artifact: ReviewArtifact,
  currentDocumentRevision: string
): ReviewArtifactApprovalEligibility {
  switch (artifact.status) {
    case 'preview_ready':
      if (artifact.lineage.baseDocumentRevision !== currentDocumentRevision) {
        return { eligible: false, reason: 'revision_mismatch' };
      }
      return { eligible: true, reason: 'eligible' };
    case 'proposed':
      return { eligible: false, reason: 'artifact_not_preview_ready' };
    case 'superseded':
      return { eligible: false, reason: 'artifact_superseded' };
    case 'approved':
      return { eligible: false, reason: 'artifact_terminal_approved' };
    case 'rejected':
      return { eligible: false, reason: 'artifact_terminal_rejected' };
    case 'cancelled':
      return { eligible: false, reason: 'artifact_terminal_cancelled' };
    case 'stale':
      return { eligible: false, reason: 'artifact_terminal_stale' };
    default: {
      const exhaustive: never = artifact.status;
      throw new Error(`Unknown artifact status ${exhaustive}`);
    }
  }
}

function toTerminalState(
  artifact: ReviewArtifact,
  status: ReviewArtifactTerminalStatus,
  transition: ReviewArtifactTerminalTransitionInput
): ReviewArtifact {
  return {
    ...artifact,
    status,
    terminalAudit: {
      status,
      reason: transition.reason,
      occurredAt: transition.occurredAt,
      code: transition.code,
      lineage: {
        reviewId: artifact.lineage.reviewId,
        planId: artifact.lineage.planId,
        planVersion: artifact.lineage.planVersion,
        baseDocumentRevision: artifact.lineage.baseDocumentRevision
      }
    }
  };
}

function assertCurrentState(artifact: ReviewArtifact, allowed: ReviewArtifactStatus[], action: string) {
  if (!allowed.includes(artifact.status)) {
    throw new Error(`Cannot ${action} artifact from state ${artifact.status}`);
  }
}
