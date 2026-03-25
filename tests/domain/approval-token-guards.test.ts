import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { type ApartmentCommand } from '../../src/domain/apartment-commands';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import {
  InMemoryApprovalTokenConsumptionStore,
  applyApprovedApartmentCommand,
  checkApprovalToken,
  consumeAndValidateApprovalToken,
  issueApprovalToken,
  validateApprovalToken
} from '../../src/domain/approval-token-guards';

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

    expect(result).toEqual({ ok: false, reason: 'token_expired' });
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
    expect(replay).toEqual({ ok: false, reason: 'token_consumed' });
    expect(
      validateApprovalToken({
        token,
        expectedBinding: REVIEW_BINDING,
        currentCommittedRevision: 'rev-0001',
        nowMs: 10_700,
        consumptionStore: store
      })
    ).toEqual({ ok: false, reason: 'token_consumed' });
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

    expect(result).toEqual({ ok: false, reason: 'stale_revision' });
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

    expect(result).toEqual({ ok: false, reason: 'token_mismatch' });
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

    expect(result).toEqual({ ok: false, reason: 'token_required' });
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

    expect(result).toEqual({ ok: false, reason: 'command_invalid' });
    expect(store.consume(token.tokenId)).toBe(true);
  });
});
