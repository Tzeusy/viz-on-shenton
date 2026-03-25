import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import { applyApartmentCommand, type ApartmentCommand } from '../../src/domain/apartment-commands';
import type { ApartmentSelectionContext } from '../../src/scene/build-scene';
import {
  resolveAssistantTurn,
  type AssistantCandidatePlan
} from '../../src/app/assistant-flow';

function makeSelectionContext(overrides: Partial<ApartmentSelectionContext> = {}): ApartmentSelectionContext {
  return {
    selectedEntityId: null,
    selectedSurfaceId: null,
    selectedSurfaceKind: null,
    selectedAnchorSpaceId: null,
    selectedAssetId: null,
    selectedTargetIdentity: null,
    ...overrides
  };
}

function makeAddSofaCommand(
  overrides?: Partial<Extract<ApartmentCommand, { type: 'add_entity' }>['entity']>
): ApartmentCommand {
  return {
    type: 'add_entity',
    entity: {
      id: 'entity-sofa-main',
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

describe('resolveAssistantTurn', () => {
  it('resolves deictic recolor requests using selection context', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withSofa = applyApartmentCommand(apartment, makeAddSofaCommand());

    const decision = resolveAssistantTurn({
      utterance: 'make that sofa blue',
      document: withSofa,
      selectionContext: makeSelectionContext({
        selectedEntityId: 'entity-sofa-main',
        selectedAnchorSpaceId: 'space-living-dining',
        selectedAssetId: 'asset-sofa-2seat'
      }),
      hasStagedPreview: false,
      pendingCandidatePlans: []
    });

    expect(decision.route).toBe('route_to_validation');
    expect(decision.intentClass).toBe('supported_deterministic_edit');
    expect(decision.outcomeState).toBe('applied');
    expect(decision.command).toMatchObject({
      type: 'update_entity_material',
      entityId: 'entity-sofa-main',
      materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
    });
    expect(decision.responseSummary.toLowerCase()).toContain('applied');
  });

  it('asks for clarification when deictic target is unresolved', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    const decision = resolveAssistantTurn({
      utterance: 'make that sofa blue',
      document: apartment,
      selectionContext: makeSelectionContext(),
      hasStagedPreview: false,
      pendingCandidatePlans: []
    });

    expect(decision.route).toBe('ask_clarification');
    expect(decision.intentClass).toBe('supported_ambiguous_edit');
    expect(decision.outcomeState).toBe('clarified');
    expect(decision.responseSummary.toLowerCase()).toContain('which');
  });

  it('presents reviewable alternatives for plausible sofa placements', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    const decision = resolveAssistantTurn({
      utterance: 'put a sofa here',
      document: apartment,
      selectionContext: makeSelectionContext({
        selectedAnchorSpaceId: 'space-living-dining'
      }),
      hasStagedPreview: false,
      pendingCandidatePlans: []
    });

    expect(decision.route).toBe('present_alternatives');
    expect(decision.intentClass).toBe('supported_ambiguous_edit');
    expect(decision.outcomeState).toBe('review_required');
    expect(decision.candidatePlans).toHaveLength(2);
    expect(decision.responseSummary).toContain('Option 1');
    expect(decision.responseSummary).toContain('Option 2');
  });

  it('selects a candidate plan when the user chooses an option', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const pendingCandidatePlans: AssistantCandidatePlan[] = [
      {
        optionLabel: 'Option 1',
        command: {
          type: 'add_entity',
          entity: {
            id: 'entity-sofa-opt-1',
            kind: 'furniture',
            assetId: 'asset-sofa-2seat',
            anchorSpaceId: 'space-living-dining',
            positionM: { x: 3.06, z: 0.59 },
            rotationDeg: 0,
            materialOverrides: []
          }
        },
        rationale: 'Near window'
      }
    ];

    const decision = resolveAssistantTurn({
      utterance: 'option 1',
      document: apartment,
      selectionContext: makeSelectionContext(),
      hasStagedPreview: false,
      pendingCandidatePlans
    });

    expect(decision.route).toBe('route_to_review');
    expect(decision.outcomeState).toBe('staged');
    expect(decision.command).toEqual(pendingCandidatePlans[0].command);
  });

  it('rejects unsupported structural requests explicitly', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    const decision = resolveAssistantTurn({
      utterance: 'move the structural wall by one meter',
      document: apartment,
      selectionContext: makeSelectionContext(),
      hasStagedPreview: false,
      pendingCandidatePlans: []
    });

    expect(decision.route).toBe('reject_request');
    expect(decision.intentClass).toBe('unsupported_v1_request');
    expect(decision.outcomeState).toBe('rejected');
    expect(decision.reasonCode).toBe('unsupported.structural_change');
    expect(decision.responseSummary.toLowerCase()).toContain('out of scope');
  });

  it('does not detect colors from unrelated substrings', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withSofa = applyApartmentCommand(apartment, makeAddSofaCommand());

    const decision = resolveAssistantTurn({
      utterance: 'make that sofa blueprint',
      document: withSofa,
      selectionContext: makeSelectionContext({
        selectedEntityId: 'entity-sofa-main',
        selectedAnchorSpaceId: 'space-living-dining',
        selectedAssetId: 'asset-sofa-2seat'
      }),
      hasStagedPreview: false,
      pendingCandidatePlans: []
    });

    expect(decision.route).toBe('ask_clarification');
    expect(decision.responseSummary.toLowerCase()).toContain('color');
  });

  it('handles approval requests against staged preview state', () => {
    const apartment = validateApartmentDocument(apartmentFixture);

    const decision = resolveAssistantTurn({
      utterance: 'approve it',
      document: apartment,
      selectionContext: makeSelectionContext(),
      hasStagedPreview: true,
      pendingCandidatePlans: []
    });

    expect(decision.route).toBe('route_to_validation');
    expect(decision.intentClass).toBe('supported_deterministic_edit');
    expect(decision.outcomeState).toBe('applied');
    expect(decision.requestApprovalApply).toBe(true);
  });
});
