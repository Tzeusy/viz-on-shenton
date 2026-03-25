import { describe, expect, it } from 'vitest';
import { evaluateApprovalEligibility, markArtifactStale, stageReviewArtifact } from '../../src/domain/review-artifacts';

describe('review artifact versioning', () => {
  it('stages a new review artifact with required lineage fields and preview_ready state', () => {
    const createdAt = '2026-03-25T03:00:00.000Z';
    const result = stageReviewArtifact(
      {
        artifactId: 'artifact-1',
        reviewId: 'review-1',
        planId: 'plan-1',
        baseDocumentRevision: 'rev-10',
        createdAt
      },
      []
    );

    expect(result.artifact).toMatchObject({
      artifactId: 'artifact-1',
      reviewId: 'review-1',
      planId: 'plan-1',
      planVersion: 1,
      baseDocumentRevision: 'rev-10',
      createdAt,
      state: 'preview_ready'
    });
    expect(result.supersededArtifactIds).toEqual([]);
    expect(result.updatedArtifacts).toHaveLength(1);
  });

  it('supersedes older staged artifacts and increments planVersion for same lineage stream', () => {
    const older = stageReviewArtifact(
      {
        artifactId: 'artifact-1',
        reviewId: 'review-1',
        planId: 'plan-1',
        baseDocumentRevision: 'rev-10',
        createdAt: '2026-03-25T03:00:00.000Z'
      },
      []
    ).artifact;

    const newer = stageReviewArtifact(
      {
        artifactId: 'artifact-2',
        reviewId: 'review-1',
        planId: 'plan-1',
        baseDocumentRevision: 'rev-10',
        createdAt: '2026-03-25T03:01:00.000Z'
      },
      [older]
    );

    expect(newer.artifact.planVersion).toBe(2);
    expect(newer.supersededArtifactIds).toEqual(['artifact-1']);
    const supersededOlder = newer.updatedArtifacts.find((artifact) => artifact.artifactId === 'artifact-1');
    expect(supersededOlder).toMatchObject({
      artifactId: 'artifact-1',
      state: 'superseded',
      supersededByArtifactId: 'artifact-2'
    });
    expect(supersededOlder?.terminalOutcome).toMatchObject({
      status: 'superseded',
      code: 'superseded_by_newer_plan'
    });
  });

  it('emits deterministic stale outcome when committed revision drifts', () => {
    const artifact = stageReviewArtifact(
      {
        artifactId: 'artifact-1',
        reviewId: 'review-1',
        planId: 'plan-1',
        baseDocumentRevision: 'rev-10',
        createdAt: '2026-03-25T03:00:00.000Z'
      },
      []
    ).artifact;

    const eligibility = evaluateApprovalEligibility(artifact, 'rev-11');
    expect(eligibility).toEqual({
      eligible: false,
      artifactId: 'artifact-1',
      state: 'preview_ready',
      code: 'committed_state_drift',
      message: 'Artifact artifact-1 is stale because committed revision changed.'
    });

    const stale = markArtifactStale(artifact, 'Committed revision changed from rev-10 to rev-11', '2026-03-25T03:02:00.000Z');
    expect(stale).toMatchObject({
      state: 'stale',
      terminalOutcome: {
        status: 'stale',
        code: 'committed_state_drift',
        reason: 'Committed revision changed from rev-10 to rev-11'
      }
    });

    const staleEligibility = evaluateApprovalEligibility(stale, 'rev-11');
    expect(staleEligibility).toEqual({
      eligible: false,
      artifactId: 'artifact-1',
      state: 'stale',
      code: 'committed_state_drift',
      message: 'Artifact artifact-1 is stale: Committed revision changed from rev-10 to rev-11'
    });
  });

  it('returns a structured superseded outcome during approval eligibility checks', () => {
    const first = stageReviewArtifact(
      {
        artifactId: 'artifact-1',
        reviewId: 'review-1',
        planId: 'plan-1',
        baseDocumentRevision: 'rev-10',
        createdAt: '2026-03-25T03:00:00.000Z'
      },
      []
    ).artifact;
    const second = stageReviewArtifact(
      {
        artifactId: 'artifact-2',
        reviewId: 'review-1',
        planId: 'plan-1',
        baseDocumentRevision: 'rev-10',
        createdAt: '2026-03-25T03:01:00.000Z'
      },
      [first]
    );
    const superseded = second.updatedArtifacts.find((artifact) => artifact.artifactId === 'artifact-1');
    expect(superseded).toBeDefined();

    const eligibility = evaluateApprovalEligibility(superseded!, 'rev-10');
    expect(eligibility).toEqual({
      eligible: false,
      artifactId: 'artifact-1',
      state: 'superseded',
      code: 'superseded_by_newer_plan',
      message: 'Artifact artifact-1 is superseded and cannot be approved.'
    });
  });

  it('evaluates approval eligibility deterministically for identical inputs', () => {
    const artifact = stageReviewArtifact(
      {
        artifactId: 'artifact-1',
        reviewId: 'review-1',
        planId: 'plan-1',
        baseDocumentRevision: 'rev-10',
        createdAt: '2026-03-25T03:00:00.000Z'
      },
      []
    ).artifact;

    const first = evaluateApprovalEligibility(artifact, 'rev-10');
    const second = evaluateApprovalEligibility(artifact, 'rev-10');
    expect(first).toEqual(second);
    expect(first).toEqual({
      eligible: true,
      artifactId: 'artifact-1',
      state: 'preview_ready',
      code: 'eligible',
      message: 'Artifact artifact-1 is eligible for approval.'
    });
  });

  it('keeps terminal artifacts immutable when asked to mark them stale', () => {
    const approvedArtifact = {
      artifactId: 'artifact-approved',
      reviewId: 'review-1',
      planId: 'plan-1',
      planVersion: 1,
      baseDocumentRevision: 'rev-10',
      createdAt: '2026-03-25T03:00:00.000Z',
      state: 'approved' as const,
      terminalOutcome: {
        status: 'approved' as const,
        reason: 'Approved by reviewer',
        occurredAt: '2026-03-25T03:05:00.000Z',
        code: 'already_terminal' as const
      }
    };

    const unchanged = markArtifactStale(approvedArtifact, 'should not apply', '2026-03-25T03:06:00.000Z');
    expect(unchanged).toEqual(approvedArtifact);
  });

  it('rejects duplicate artifact ids during staging', () => {
    const existing = stageReviewArtifact(
      {
        artifactId: 'artifact-1',
        reviewId: 'review-1',
        planId: 'plan-1',
        baseDocumentRevision: 'rev-10',
        createdAt: '2026-03-25T03:00:00.000Z'
      },
      []
    ).artifact;

    expect(() =>
      stageReviewArtifact(
        {
          artifactId: 'artifact-1',
          reviewId: 'review-1',
          planId: 'plan-1',
          baseDocumentRevision: 'rev-10',
          createdAt: '2026-03-25T03:01:00.000Z'
        },
        [existing]
      )
    ).toThrow('artifactId "artifact-1" already exists');
  });
});
