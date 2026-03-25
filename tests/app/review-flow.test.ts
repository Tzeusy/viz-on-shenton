import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import { applyApartmentCommand, type ApartmentCommand } from '../../src/domain/apartment-commands';
import {
  applyStagedReviewPreview,
  createReviewFlowState,
  PREVIEW_POLICY_DRIFT_CODE,
  PREVIEW_POLICY_DRIFT_MESSAGE,
  PREVIEW_STALE_MESSAGE,
  redoCommittedReviewCommand,
  stageReviewPreview,
  undoCommittedReviewCommand
} from '../../src/app/review-flow';

function makeAddSofaCommand(
  overrides?: Partial<Extract<ApartmentCommand, { type: 'add_entity' }>['entity']>
): ApartmentCommand {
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

function makeAddTableCommand(): ApartmentCommand {
  return {
    type: 'add_entity',
    entity: {
      id: 'entity-table-1',
      kind: 'furniture',
      assetId: 'asset-coffee-table-round',
      anchorSpaceId: 'space-living-dining',
      positionM: { x: 3.05, z: -0.52 },
      rotationDeg: 0,
      materialOverrides: [{ slot: 'top', colorHex: '#d97706' }]
    }
  };
}

describe('review flow state', () => {
  it('supports redo after undo while redo path is still valid', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withSofa = applyApartmentCommand(apartment, makeAddSofaCommand());
    const initialState = createReviewFlowState();

    const undone = undoCommittedReviewCommand(initialState, withSofa);

    expect(undone.undone).toBe(true);
    expect(undone.document.entities).toHaveLength(0);
    expect(undone.state.redoStack).toHaveLength(1);

    const redone = redoCommittedReviewCommand(undone.state, undone.document);

    expect(redone.redoneCommand?.type).toBe('add_entity');
    expect(redone.document.entities).toHaveLength(1);
    expect(redone.document.entities[0].id).toBe('entity-sofa-1');
    expect(redone.state.redoStack).toHaveLength(0);
  });

  it('invalidates redo after a divergent committed edit', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withSofa = applyApartmentCommand(apartment, makeAddSofaCommand());
    const initialState = createReviewFlowState();
    const undone = undoCommittedReviewCommand(initialState, withSofa);
    const previewState = stageReviewPreview(
      undone.state,
      undone.document,
      makeAddSofaCommand({ id: 'entity-sofa-2', positionM: { x: 2.15, z: 0.52 } })
    );
    const committed = applyStagedReviewPreview(previewState, undone.document);

    expect(committed.committedCommand?.type).toBe('add_entity');
    expect(committed.state.redoStack).toHaveLength(0);

    const redoAttempt = redoCommittedReviewCommand(committed.state, committed.document);

    expect(redoAttempt.redoneCommand).toBeUndefined();
    expect(redoAttempt.document.entities).toHaveLength(1);
    expect(redoAttempt.document.entities[0].id).toBe('entity-sofa-2');
  });

  it('drops stale redo entries when redo command is rejected', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withSofa = applyApartmentCommand(apartment, makeAddSofaCommand());
    const initialState = createReviewFlowState();
    const undone = undoCommittedReviewCommand(initialState, withSofa);
    const drifted = applyApartmentCommand(undone.document, makeAddSofaCommand());

    const redoAttempt = redoCommittedReviewCommand(undone.state, drifted);

    expect(redoAttempt.redoneCommand).toBeUndefined();
    expect(redoAttempt.state.previewError).toContain('Redo rejected:');
    expect(redoAttempt.state.redoStack).toHaveLength(0);
  });

  it('rejects stale preview approval when committed state drifts', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const withSofa = applyApartmentCommand(apartment, makeAddSofaCommand());
    const initialState = createReviewFlowState();
    const staged = stageReviewPreview(initialState, withSofa, {
      type: 'update_entity_transform',
      entityId: 'entity-sofa-1',
      patch: {
        positionM: { x: 2.36, z: -0.03 },
        rotationDeg: 90
      }
    });
    const drifted = applyApartmentCommand(withSofa, {
      type: 'update_entity_material',
      entityId: 'entity-sofa-1',
      materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
    });

    const result = applyStagedReviewPreview(staged, drifted);

    expect(result.committedCommand).toBeUndefined();
    expect(result.state.previewError).toBe(PREVIEW_STALE_MESSAGE);
    expect(result.document.entities[0].rotationDeg).toBe(0);
    expect(result.document.entities[0].materialOverrides).toEqual([{ slot: 'upholstery', colorHex: '#1d4ed8' }]);
  });

  it('applies staged preview when bound policy revision is still active for this request cycle', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const initialState = createReviewFlowState();
    const staged = stageReviewPreview(initialState, apartment, makeAddSofaCommand(), undefined, {
      policyRevisionId: 'catalog-r1'
    });

    const result = applyStagedReviewPreview(staged, apartment, {
      currentPolicyRevisionId: 'catalog-r1'
    });

    expect(result.committedCommand?.type).toBe('add_entity');
    expect(result.state.previewError).toBeNull();
    expect(result.state.previewErrorCode).toBeUndefined();
    expect(result.document.entities.some((entity) => entity.id === 'entity-sofa-1')).toBe(true);
  });

  it('rejects staged preview apply with explicit policy drift reason when policy revision changes mid-cycle', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const initialState = createReviewFlowState();
    const staged = stageReviewPreview(initialState, apartment, makeAddSofaCommand(), undefined, {
      policyRevisionId: 'catalog-r1'
    });

    const result = applyStagedReviewPreview(staged, apartment, {
      currentPolicyRevisionId: 'catalog-r2'
    });

    expect(result.committedCommand).toBeUndefined();
    expect(result.state.previewErrorCode).toBe(PREVIEW_POLICY_DRIFT_CODE);
    expect(result.state.previewError).toBe(PREVIEW_POLICY_DRIFT_MESSAGE);
    expect(result.document.entities).toHaveLength(0);
  });

  it('rejects apply on empty-string policy drift values when both revisions are explicitly provided', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const initialState = createReviewFlowState();
    const staged = stageReviewPreview(initialState, apartment, makeAddSofaCommand(), undefined, {
      policyRevisionId: ''
    });

    const result = applyStagedReviewPreview(staged, apartment, {
      currentPolicyRevisionId: 'catalog-r2'
    });

    expect(result.committedCommand).toBeUndefined();
    expect(result.state.previewErrorCode).toBe(PREVIEW_POLICY_DRIFT_CODE);
    expect(result.state.previewError).toBe(PREVIEW_POLICY_DRIFT_MESSAGE);
    expect(result.document.entities).toHaveLength(0);
  });

  it('surfaces actionable apply rejection messaging', () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const initialState = createReviewFlowState();
    const staged = stageReviewPreview(
      initialState,
      apartment,
      makeAddSofaCommand({ id: 'entity-sofa-invalid', positionM: { x: 10, z: 10 } })
    );

    const result = applyStagedReviewPreview(staged, apartment);

    expect(result.committedCommand).toBeUndefined();
    expect(result.document.entities).toHaveLength(0);
    expect(result.state.previewError).toContain('Apply rejected:');
    expect(result.state.previewError).toContain('outside the apartment shell');
    expect(result.state.previewError).toContain('Re-preview or clear pending changes.');
  });
});
