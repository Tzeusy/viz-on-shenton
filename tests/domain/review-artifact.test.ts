import { describe, expect, it } from 'vitest';
import {
  approveReviewArtifact,
  cancelReviewArtifact,
  createReviewArtifact,
  evaluateArtifactApprovalEligibility,
  markReviewArtifactPreviewReady,
  markReviewArtifactStale,
  rejectReviewArtifact,
  type ReviewArtifact,
  type ReviewArtifactLineage
} from '../../src/domain/review-artifact';

const LINEAGE: ReviewArtifactLineage = {
  reviewId: 'review-42',
  planId: 'plan-layout-b',
  planVersion: 3,
  baseDocumentRevision: 'doc-rev-10',
  createdAt: '2026-03-25T05:30:00.000Z'
};

function makePreviewReadyArtifact(): ReviewArtifact {
  return markReviewArtifactPreviewReady(createReviewArtifact(LINEAGE));
}

describe('review artifact lifecycle', () => {
  it('transitions a pending artifact to cancelled explicitly and excludes it from approval eligibility', () => {
    const cancelled = cancelReviewArtifact(makePreviewReadyArtifact(), {
      reason: 'user_discarded_preview',
      occurredAt: '2026-03-25T05:45:00.000Z',
      code: 'USER_CANCELLED'
    });

    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.terminalAudit).toEqual({
      status: 'cancelled',
      reason: 'user_discarded_preview',
      occurredAt: '2026-03-25T05:45:00.000Z',
      code: 'USER_CANCELLED',
      lineage: {
        reviewId: 'review-42',
        planId: 'plan-layout-b',
        planVersion: 3,
        baseDocumentRevision: 'doc-rev-10'
      }
    });
    expect(evaluateArtifactApprovalEligibility(cancelled, 'doc-rev-10')).toEqual({
      eligible: false,
      reason: 'artifact_terminal_cancelled'
    });
  });

  it('retains structured terminal audit metadata for approved/rejected/cancelled/stale outcomes', () => {
    const transitions = [
      {
        status: 'approved',
        artifact: approveReviewArtifact(makePreviewReadyArtifact(), {
          reason: 'user_approved',
          occurredAt: '2026-03-25T06:00:00.000Z',
          code: 'APPROVED_BY_USER'
        })
      },
      {
        status: 'rejected',
        artifact: rejectReviewArtifact(makePreviewReadyArtifact(), {
          reason: 'user_rejected',
          occurredAt: '2026-03-25T06:01:00.000Z',
          code: 'REJECTED_BY_USER'
        })
      },
      {
        status: 'cancelled',
        artifact: cancelReviewArtifact(makePreviewReadyArtifact(), {
          reason: 'user_cancelled',
          occurredAt: '2026-03-25T06:02:00.000Z',
          code: 'CANCELLED_BY_USER'
        })
      },
      {
        status: 'stale',
        artifact: markReviewArtifactStale(makePreviewReadyArtifact(), {
          reason: 'committed_revision_mismatch',
          occurredAt: '2026-03-25T06:03:00.000Z',
          code: 'REVISION_STALE'
        })
      }
    ] as const;

    for (const transition of transitions) {
      expect(transition.artifact.status).toBe(transition.status);
      expect(transition.artifact.terminalAudit).toBeDefined();
      expect(transition.artifact.terminalAudit).toMatchObject({
        status: transition.status,
        reason: expect.any(String),
        occurredAt: expect.any(String),
        code: expect.any(String),
        lineage: {
          reviewId: 'review-42',
          planId: 'plan-layout-b',
          planVersion: 3,
          baseDocumentRevision: 'doc-rev-10'
        }
      });
    }
  });

  it('computes approval eligibility deterministically for unchanged inputs', () => {
    const previewReady = makePreviewReadyArtifact();
    const first = evaluateArtifactApprovalEligibility(previewReady, 'doc-rev-10');
    const second = evaluateArtifactApprovalEligibility(previewReady, 'doc-rev-10');

    expect(first).toEqual(second);
    expect(first).toEqual({
      eligible: true,
      reason: 'eligible'
    });
    expect(evaluateArtifactApprovalEligibility(previewReady, 'doc-rev-11')).toEqual({
      eligible: false,
      reason: 'revision_mismatch'
    });
  });
});
