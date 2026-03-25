import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import type { SingleApartmentCommand } from '../../src/domain/apartment-commands';
import {
  buildPlannerInputEnvelope,
  createStructuredCommandPlan,
  recordAssistantPlanProvenance,
  validateStructuredCommandPlan
} from '../../src/domain/planner-substrate';

function makeAddSofaCommand(
  overrides?: Partial<Extract<SingleApartmentCommand, { type: 'add_entity' }>['entity']>
): SingleApartmentCommand {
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

describe('planner substrate', () => {
  it('builds bounded planner input with stable context references', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    apartment.entities = [
      {
        id: 'entity-sofa-selected',
        kind: 'furniture',
        assetId: 'asset-sofa-2seat',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 2.0, z: 0.0 },
        rotationDeg: 0,
        materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
      }
    ];
    apartment.history = [
      {
        command: { type: 'update_entity_material', entityId: 'entity-sofa-selected' },
        inverse: { type: 'update_entity_material', entityId: 'entity-sofa-selected' },
        recordedAtIso: '2026-03-25T00:00:00.000Z',
        provenance: {
          actor: 'assistant',
          resolvedIntent: 'recolor entity',
          selectedContextIds: ['entity-sofa-selected'],
          structuredPlanSummary: 'plan=plan-old'
        },
        outcome: {
          status: 'accepted'
        }
      }
    ];

    const envelope = buildPlannerInputEnvelope(apartment, {
      requestId: 'req-1',
      userRequest: 'make that sofa blue',
      selectedEntityIds: ['entity-sofa-selected', 'entity-missing'],
      focusedSpaceId: 'space-living-dining',
      allowedAssetKinds: ['furniture'],
      maxRecentHistoryEntries: 1
    });

    expect(envelope.snapshotRef).toEqual({
      apartmentId: apartment.apartmentId,
      schemaVersion: apartment.schemaVersion,
      snapshotId: apartment.snapshot.snapshotId,
      capturedAtIso: apartment.snapshot.capturedAtIso
    });
    expect(envelope.selection.entityIds).toEqual(['entity-sofa-selected']);
    expect(envelope.selection.spaceIds).toEqual(['space-living-dining']);
    expect(envelope.allowedAssets.every((asset) => asset.kind === 'furniture')).toBe(true);
    expect(envelope.allowedMaterials.length).toBeGreaterThan(0);
    expect(envelope.recentHistory).toHaveLength(1);
    expect('conversationHistory' in envelope).toBe(false);
  });

  it('preserves command ordering and validates plans before apply', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const plan = createStructuredCommandPlan({
      planId: 'plan-1',
      requestId: 'req-1',
      intentClass: 'add_and_tune',
      riskTier: 'medium',
      rationale: 'Add a sofa then move it to the selected spot',
      commands: [
        makeAddSofaCommand(),
        {
          type: 'update_entity_transform',
          entityId: 'entity-sofa-1',
          patch: {
            positionM: { x: 2.36, z: -0.03 },
            rotationDeg: 90
          }
        }
      ]
    });

    const validation = validateStructuredCommandPlan(apartment, plan);
    expect(validation.status).toBe('accepted');
    expect(validation.validationIssues).toHaveLength(0);

    const invalidPlan = createStructuredCommandPlan({
      planId: 'plan-invalid',
      requestId: 'req-2',
      intentClass: 'place_outside_shell',
      riskTier: 'high',
      rationale: 'Attempt invalid placement',
      commands: [makeAddSofaCommand({ positionM: { x: 10, z: 10 } })]
    });
    const invalidValidation = validateStructuredCommandPlan(apartment, invalidPlan);
    expect(invalidValidation.status).toBe('rejected');
    expect(invalidValidation.validationIssues[0]?.code).toBe('validation.constraint.outside_shell');
  });

  it('records accepted assistant provenance with applied state mutation', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const plan = createStructuredCommandPlan({
      planId: 'plan-accept',
      requestId: 'req-accept',
      intentClass: 'add_entity',
      riskTier: 'low',
      rationale: 'Add one sofa in living room',
      commands: [makeAddSofaCommand()]
    });
    const validation = validateStructuredCommandPlan(apartment, plan);

    const updated = recordAssistantPlanProvenance(apartment, {
      userRequest: 'put a sofa here',
      resolvedIntent: 'add sofa in selected area',
      selectedContextIds: ['space-living-dining'],
      plan,
      validation
    });

    expect(updated.entities).toHaveLength(1);
    expect(updated.entities[0].id).toBe('entity-sofa-1');
    expect(updated.history).toHaveLength(1);
    expect(updated.history?.[0].provenance.actor).toBe('assistant');
    expect(updated.history?.[0].provenance.userRequest).toBe('put a sofa here');
    expect(updated.history?.[0].outcome.status).toBe('accepted');
  });

  it('records staged and rejected provenance without mutating apartment state', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const plan = createStructuredCommandPlan({
      planId: 'plan-stage',
      requestId: 'req-stage',
      intentClass: 'add_entity',
      riskTier: 'medium',
      rationale: 'Stage before approval',
      reviewRequired: true,
      commands: [makeAddSofaCommand()]
    });
    const validation = validateStructuredCommandPlan(apartment, plan);
    expect(validation.status).toBe('accepted');

    const staged = recordAssistantPlanProvenance(apartment, {
      userRequest: 'stage sofa',
      resolvedIntent: 'stage add sofa',
      selectedContextIds: ['space-living-dining'],
      plan,
      validation,
      outcomeStatus: 'staged'
    });
    expect(staged.entities).toHaveLength(0);
    expect(staged.history).toHaveLength(1);
    expect(staged.history?.[0].outcome.status).toBe('staged');

    const rejectedPlan = createStructuredCommandPlan({
      planId: 'plan-reject',
      requestId: 'req-reject',
      intentClass: 'invalid_place',
      riskTier: 'high',
      rationale: 'Try invalid command',
      commands: [makeAddSofaCommand({ positionM: { x: 10, z: 10 } })]
    });
    const rejectedValidation = validateStructuredCommandPlan(apartment, rejectedPlan);
    expect(rejectedValidation.status).toBe('rejected');

    const rejected = recordAssistantPlanProvenance(apartment, {
      userRequest: 'put sofa outside',
      resolvedIntent: 'invalid placement',
      selectedContextIds: ['space-living-dining'],
      plan: rejectedPlan,
      validation: rejectedValidation
    });
    expect(rejected.entities).toHaveLength(0);
    expect(rejected.history).toHaveLength(1);
    expect(rejected.history?.[0].outcome.status).toBe('rejected');
    expect(rejected.history?.[0].outcome.validationErrors?.length).toBeGreaterThan(0);
  });
});
