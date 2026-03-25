import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { type ApartmentCommand } from '../../src/domain/apartment-commands';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import {
  InMemoryApprovalTokenConsumptionStore,
  applyApprovedApartmentCommand,
  checkApprovalToken,
  consumeAndValidateApprovalToken,
  createReapprovalRequirement,
  issueApprovalToken,
  validateApprovalToken
} from '../../src/domain/approval-token-guards';
import { stageReviewArtifact } from '../../src/domain/review-artifacts';

const REVIEW_BINDING = {
  reviewId: 'review-17',
  planId: 'plan-42',
  planVersion: 3,
  baseDocumentRevision: 'rev-0001'
} as const;

function makeAddSofaCommand(overrides?: Partial<Extract<ApartmentCommand, { type: 'add_entity' }>['entity']>): ApartmentCommand {
  return {
    type: 'add_entity',
    entity: {
      id: 'entity-sofa-1',
      kind: 'furniture',
      assetId: 'asset-sofa-2seat',
      anchorSpaceId: 'space-living-dining',
      positionM: { x: 3.06, z: 0.59 },
      rotationDeg: 0,
      materialOverrides: [],
      ...overrides
    }
  };
}

describe('approval token guards', () => {
  it('accepts a valid token bound to review artifact identity and committed revision', () => {
    const store = new InMemoryApprovalTokenConsumptionStore();
    const token = issueApprovalToken({
      ...REVIEW_BINDING,
      tokenId: 'token-valid',
      issuedAtMs: 10_000,
      ttlMs: 60_000
    });

    const result = checkApprovalToken({
      token,
      expectedBinding: REVIEW_BINDING,
      currentCommittedRevision: 'rev-0001',
      nowMs: 10_500
    });

    expect(result).toEqual({ ok: true });
    expect(store.consume(token.tokenId)).toBe(true);
  });

  it('rejects expired tokens with token_expired reason', () => {
    const store = new InMemoryApprovalTokenConsumptionStore();
    const token = issueApprovalToken({
      ...REVIEW_BINDING,
      tokenId: 'token-expired',
      issuedAtMs: 10_000,
      ttlMs: 100
    });

    const result = checkApprovalToken({
      token,
      expectedBinding: REVIEW_BINDING,
      currentCommittedRevision: 'rev-0001',
      nowMs: 10_100
    });

    expect(result).toMatchObject({ ok: false, reason: 'token_expired' });
    if (!result.ok) {
      expect(result.message).toContain('new approval token');
    }
    expect(store.consume(token.tokenId)).toBe(true);
  });

  it('rejects replayed tokens with token_consumed reason', () => {
    const store = new InMemoryApprovalTokenConsumptionStore();
    const token = issueApprovalToken({
      ...REVIEW_BINDING,
      tokenId: 'token-replay',
      issuedAtMs: 10_000,
      ttlMs: 60_000
    });

    const first = consumeAndValidateApprovalToken({
      token,
      expectedBinding: REVIEW_BINDING,
      currentCommittedRevision: 'rev-0001',
      nowMs: 10_500,
      consumptionStore: store
    });
    const replay = consumeAndValidateApprovalToken({
      token,
      expectedBinding: REVIEW_BINDING,
      currentCommittedRevision: 'rev-0001',
      nowMs: 10_600,
      consumptionStore: store
    });

    expect(first).toEqual({ ok: true });
    expect(replay).toMatchObject({ ok: false, reason: 'token_consumed' });
    if (!replay.ok) {
      expect(replay.message).toContain('newly issued approval token');
    }
    expect(
      validateApprovalToken({
        token,
        expectedBinding: REVIEW_BINDING,
        currentCommittedRevision: 'rev-0001',
        nowMs: 10_700,
        consumptionStore: store
      })
    ).toMatchObject({ ok: false, reason: 'token_consumed' });
  });

  it('rejects approval apply on committed revision drift with stale_revision reason', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const store = new InMemoryApprovalTokenConsumptionStore();
    const token = issueApprovalToken({
      ...REVIEW_BINDING,
      tokenId: 'token-drift',
      issuedAtMs: 10_000,
      ttlMs: 60_000
    });

    const result = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand(),
      token,
      expectedBinding: REVIEW_BINDING,
      currentCommittedRevision: 'rev-0002',
      nowMs: 10_500,
      consumptionStore: store
    });

    expect(result).toMatchObject({ ok: false, reason: 'stale_revision' });
    if (!result.ok) {
      expect(result.message).toContain('Re-preview');
    }
  });

  it('rejects token binding mismatches with token_mismatch reason', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const store = new InMemoryApprovalTokenConsumptionStore();
    const token = issueApprovalToken({
      ...REVIEW_BINDING,
      tokenId: 'token-mismatch',
      issuedAtMs: 10_000,
      ttlMs: 60_000
    });

    const result = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand(),
      token,
      expectedBinding: {
        ...REVIEW_BINDING,
        planVersion: REVIEW_BINDING.planVersion + 1
      },
      currentCommittedRevision: 'rev-0001',
      nowMs: 10_500,
      consumptionStore: store
    });

    expect(result).toMatchObject({ ok: false, reason: 'token_mismatch' });
    if (!result.ok) {
      expect(result.message).toContain('current review artifact');
    }
  });

  it('rejects approval apply without token with token_required reason and no command execution', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const originalApartment = structuredClone(apartment);
    const store = new InMemoryApprovalTokenConsumptionStore();

    const result = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand(),
      expectedBinding: REVIEW_BINDING,
      currentCommittedRevision: 'rev-0001',
      nowMs: 10_500,
      consumptionStore: store
    });

    expect(result).toMatchObject({ ok: false, reason: 'token_required' });
    if (!result.ok) {
      expect(result.message).toContain('Approval token is required');
    }
    expect(apartment).toEqual(originalApartment);
  });

  it('rejects non-finite issuedAtMs at token issuance', () => {
    expect(() =>
      issueApprovalToken({
        ...REVIEW_BINDING,
        tokenId: 'token-bad-issued-at',
        issuedAtMs: Number.NaN,
        ttlMs: 60_000
      })
    ).toThrow(/issuedAtMs/);
  });

  it('rejects empty token id at token issuance', () => {
    expect(() =>
      issueApprovalToken({
        ...REVIEW_BINDING,
        tokenId: '   ',
        issuedAtMs: 10_000,
        ttlMs: 60_000
      })
    ).toThrow(/tokenId/);
  });

  it('returns command_invalid without consuming token when apartment command is invalid', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const store = new InMemoryApprovalTokenConsumptionStore();
    const token = issueApprovalToken({
      ...REVIEW_BINDING,
      tokenId: 'token-invalid-command',
      issuedAtMs: 10_000,
      ttlMs: 60_000
    });

    const result = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand({ anchorSpaceId: 'space-does-not-exist' }),
      token,
      expectedBinding: REVIEW_BINDING,
      currentCommittedRevision: 'rev-0001',
      nowMs: 10_500,
      consumptionStore: store
    });

    expect(result).toMatchObject({ ok: false, reason: 'command_invalid' });
    if (!result.ok) {
      expect(result.message).toContain('Re-preview');
    }
    expect(store.consume(token.tokenId)).toBe(true);
  });

  it('scenario: duplicate apply attempts allow exactly one success and reject the other as token_consumed', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const store = new InMemoryApprovalTokenConsumptionStore();
    const token = issueApprovalToken({
      ...REVIEW_BINDING,
      tokenId: 'token-race',
      issuedAtMs: 10_000,
      ttlMs: 60_000
    });

    const attempts = [
      applyApprovedApartmentCommand({
        document: apartment,
        command: makeAddSofaCommand(),
        token,
        expectedBinding: REVIEW_BINDING,
        currentCommittedRevision: 'rev-0001',
        nowMs: 10_500,
        consumptionStore: store
      }),
      applyApprovedApartmentCommand({
        document: apartment,
        command: makeAddSofaCommand(),
        token,
        expectedBinding: REVIEW_BINDING,
        currentCommittedRevision: 'rev-0001',
        nowMs: 10_500,
        consumptionStore: store
      })
    ];

    expect(attempts.filter((result) => result.ok)).toHaveLength(1);
    expect(attempts.filter((result) => !result.ok)).toHaveLength(1);
    const rejected = attempts.find((result) => !result.ok);
    expect(rejected).toBeDefined();
    if (rejected && !rejected.ok) {
      expect(rejected.reason).toBe('token_consumed');
      expect(rejected.message).toContain('newly issued approval token');
    }
  });

  it('scenario: recover from stale approval requires regenerated artifact and newly issued token', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const store = new InMemoryApprovalTokenConsumptionStore();
    const stagedV1 = stageReviewArtifact(
      {
        artifactId: 'artifact-stale-v1',
        reviewId: REVIEW_BINDING.reviewId,
        planId: REVIEW_BINDING.planId,
        baseDocumentRevision: 'rev-0001',
        createdAt: '2026-03-25T05:01:00.000Z'
      },
      []
    ).artifact;
    const tokenV1 = issueApprovalToken({
      reviewId: stagedV1.reviewId,
      planId: stagedV1.planId,
      planVersion: stagedV1.planVersion,
      baseDocumentRevision: stagedV1.baseDocumentRevision,
      tokenId: 'token-stale-v1',
      issuedAtMs: 10_000,
      ttlMs: 60_000
    });

    const staleFailure = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand(),
      token: tokenV1,
      expectedBinding: {
        reviewId: stagedV1.reviewId,
        planId: stagedV1.planId,
        planVersion: stagedV1.planVersion,
        baseDocumentRevision: stagedV1.baseDocumentRevision
      },
      currentCommittedRevision: 'rev-0002',
      nowMs: 10_500,
      consumptionStore: store
    });
    expect(staleFailure).toMatchObject({ ok: false, reason: 'stale_revision' });
    expect(staleFailure.ok).toBe(false);
    if (staleFailure.ok) {
      throw new Error('Expected stale failure');
    }
    if (staleFailure.reason !== 'stale_revision') {
      throw new Error(`Expected stale_revision, got ${staleFailure.reason}`);
    }

    const requirement = createReapprovalRequirement({
      failedReason: staleFailure.reason,
      failedToken: tokenV1
    });

    const withoutRegeneratedArtifact = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand(),
      token: issueApprovalToken({
        reviewId: stagedV1.reviewId,
        planId: stagedV1.planId,
        planVersion: stagedV1.planVersion,
        baseDocumentRevision: 'rev-0002',
        tokenId: 'token-stale-no-artifact',
        issuedAtMs: 10_700,
        ttlMs: 60_000
      }),
      expectedBinding: {
        reviewId: stagedV1.reviewId,
        planId: stagedV1.planId,
        planVersion: stagedV1.planVersion,
        baseDocumentRevision: 'rev-0002'
      },
      currentCommittedRevision: 'rev-0002',
      nowMs: 10_800,
      consumptionStore: store,
      reapprovalRequirement: requirement
    });
    expect(withoutRegeneratedArtifact).toMatchObject({ ok: false, reason: 'token_mismatch' });
    if (!withoutRegeneratedArtifact.ok) {
      expect(withoutRegeneratedArtifact.message).toContain('regenerate');
    }

    const stagedV2 = stageReviewArtifact(
      {
        artifactId: 'artifact-stale-v2',
        reviewId: REVIEW_BINDING.reviewId,
        planId: REVIEW_BINDING.planId,
        baseDocumentRevision: 'rev-0002',
        createdAt: '2026-03-25T05:02:00.000Z'
      },
      [stagedV1]
    ).artifact;

    const reusedTokenIdAttempt = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand(),
      token: issueApprovalToken({
        reviewId: stagedV2.reviewId,
        planId: stagedV2.planId,
        planVersion: stagedV2.planVersion,
        baseDocumentRevision: stagedV2.baseDocumentRevision,
        tokenId: tokenV1.tokenId,
        issuedAtMs: 10_900,
        ttlMs: 60_000
      }),
      expectedBinding: {
        reviewId: stagedV2.reviewId,
        planId: stagedV2.planId,
        planVersion: stagedV2.planVersion,
        baseDocumentRevision: stagedV2.baseDocumentRevision
      },
      currentCommittedRevision: 'rev-0002',
      nowMs: 11_000,
      consumptionStore: store,
      reapprovalRequirement: requirement
    });
    expect(reusedTokenIdAttempt).toMatchObject({ ok: false, reason: 'token_consumed' });
    if (!reusedTokenIdAttempt.ok) {
      expect(reusedTokenIdAttempt.message).toContain('newly issued approval token');
    }

    const recovered = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand(),
      token: issueApprovalToken({
        reviewId: stagedV2.reviewId,
        planId: stagedV2.planId,
        planVersion: stagedV2.planVersion,
        baseDocumentRevision: stagedV2.baseDocumentRevision,
        tokenId: 'token-stale-v2',
        issuedAtMs: 11_100,
        ttlMs: 60_000
      }),
      expectedBinding: {
        reviewId: stagedV2.reviewId,
        planId: stagedV2.planId,
        planVersion: stagedV2.planVersion,
        baseDocumentRevision: stagedV2.baseDocumentRevision
      },
      currentCommittedRevision: 'rev-0002',
      nowMs: 11_200,
      consumptionStore: store,
      reapprovalRequirement: requirement
    });

    expect(recovered.ok).toBe(true);
  });

  it('scenario: recover from replay rejection requires regenerated artifact and newly issued token', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const store = new InMemoryApprovalTokenConsumptionStore();
    const stagedV1 = stageReviewArtifact(
      {
        artifactId: 'artifact-replay-v1',
        reviewId: REVIEW_BINDING.reviewId,
        planId: REVIEW_BINDING.planId,
        baseDocumentRevision: 'rev-0001',
        createdAt: '2026-03-25T06:01:00.000Z'
      },
      []
    ).artifact;
    const tokenV1 = issueApprovalToken({
      reviewId: stagedV1.reviewId,
      planId: stagedV1.planId,
      planVersion: stagedV1.planVersion,
      baseDocumentRevision: stagedV1.baseDocumentRevision,
      tokenId: 'token-replay-v1',
      issuedAtMs: 20_000,
      ttlMs: 60_000
    });
    store.consume(tokenV1.tokenId);

    const replayFailure = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand({ id: 'entity-sofa-replay' }),
      token: tokenV1,
      expectedBinding: {
        reviewId: stagedV1.reviewId,
        planId: stagedV1.planId,
        planVersion: stagedV1.planVersion,
        baseDocumentRevision: stagedV1.baseDocumentRevision
      },
      currentCommittedRevision: 'rev-0001',
      nowMs: 20_500,
      consumptionStore: store
    });
    expect(replayFailure).toMatchObject({ ok: false, reason: 'token_consumed' });
    expect(replayFailure.ok).toBe(false);
    if (replayFailure.ok) {
      throw new Error('Expected replay failure');
    }
    if (replayFailure.reason !== 'token_consumed') {
      throw new Error(`Expected token_consumed, got ${replayFailure.reason}`);
    }

    const requirement = createReapprovalRequirement({
      failedReason: replayFailure.reason,
      failedToken: tokenV1
    });
    const withoutRegeneratedArtifact = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand({ id: 'entity-sofa-replay' }),
      token: issueApprovalToken({
        reviewId: stagedV1.reviewId,
        planId: stagedV1.planId,
        planVersion: stagedV1.planVersion,
        baseDocumentRevision: stagedV1.baseDocumentRevision,
        tokenId: 'token-replay-no-artifact',
        issuedAtMs: 20_600,
        ttlMs: 60_000
      }),
      expectedBinding: {
        reviewId: stagedV1.reviewId,
        planId: stagedV1.planId,
        planVersion: stagedV1.planVersion,
        baseDocumentRevision: stagedV1.baseDocumentRevision
      },
      currentCommittedRevision: 'rev-0001',
      nowMs: 20_700,
      consumptionStore: store,
      reapprovalRequirement: requirement
    });
    expect(withoutRegeneratedArtifact).toMatchObject({ ok: false, reason: 'token_mismatch' });

    const stagedV2 = stageReviewArtifact(
      {
        artifactId: 'artifact-replay-v2',
        reviewId: REVIEW_BINDING.reviewId,
        planId: REVIEW_BINDING.planId,
        baseDocumentRevision: 'rev-0001',
        createdAt: '2026-03-25T06:02:00.000Z'
      },
      [stagedV1]
    ).artifact;

    const reusedTokenIdAttempt = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand({ id: 'entity-sofa-replay' }),
      token: issueApprovalToken({
        reviewId: stagedV2.reviewId,
        planId: stagedV2.planId,
        planVersion: stagedV2.planVersion,
        baseDocumentRevision: stagedV2.baseDocumentRevision,
        tokenId: tokenV1.tokenId,
        issuedAtMs: 20_800,
        ttlMs: 60_000
      }),
      expectedBinding: {
        reviewId: stagedV2.reviewId,
        planId: stagedV2.planId,
        planVersion: stagedV2.planVersion,
        baseDocumentRevision: stagedV2.baseDocumentRevision
      },
      currentCommittedRevision: 'rev-0001',
      nowMs: 20_900,
      consumptionStore: store,
      reapprovalRequirement: requirement
    });
    expect(reusedTokenIdAttempt).toMatchObject({ ok: false, reason: 'token_consumed' });

    const recovered = applyApprovedApartmentCommand({
      document: apartment,
      command: makeAddSofaCommand({ id: 'entity-sofa-replay' }),
      token: issueApprovalToken({
        reviewId: stagedV2.reviewId,
        planId: stagedV2.planId,
        planVersion: stagedV2.planVersion,
        baseDocumentRevision: stagedV2.baseDocumentRevision,
        tokenId: 'token-replay-v2',
        issuedAtMs: 21_000,
        ttlMs: 60_000
      }),
      expectedBinding: {
        reviewId: stagedV2.reviewId,
        planId: stagedV2.planId,
        planVersion: stagedV2.planVersion,
        baseDocumentRevision: stagedV2.baseDocumentRevision
      },
      currentCommittedRevision: 'rev-0001',
      nowMs: 21_100,
      consumptionStore: store,
      reapprovalRequirement: requirement
    });

    expect(recovered.ok).toBe(true);
  });
});
