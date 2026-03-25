import { describe, expect, it } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { type ApartmentCommand } from '../../src/domain/apartment-commands';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import {
  defaultCatalogPolicySnapshot,
  evaluatePlannerUiCatalogParity,
  type CatalogPolicySnapshot
} from '../../src/domain/planner-ui-catalog-parity';

function makeAddCommand(assetId: string, entityId: string, position: { x: number; z: number }): ApartmentCommand {
  return {
    type: 'add_entity',
    entity: {
      id: entityId,
      kind: 'furniture',
      assetId,
      anchorSpaceId: 'space-living-dining',
      positionM: position,
      rotationDeg: 0,
      materialOverrides: []
    }
  };
}

function makeParityInput(policySnapshot: CatalogPolicySnapshot) {
  const document = validateApartmentDocument(apartmentFixture);
  return {
    document,
    requestKey: 'replace-sofa',
    policySnapshot
  };
}

describe('evaluatePlannerUiCatalogParity', () => {
  it('uses one shared policy surface for planner and UI candidate sets', () => {
    const policySnapshot: CatalogPolicySnapshot = {
      revisionId: 'catalog-rev-1',
      approvedAssetIds: ['asset-sofa-2seat', 'asset-coffee-table-round'],
      retiredAssetIds: []
    };

    const result = evaluatePlannerUiCatalogParity({
      ...makeParityInput(policySnapshot),
      plannerCandidates: [
        { command: makeAddCommand('asset-sofa-2seat', 'entity-sofa-1', { x: 3.06, z: 0.59 }) },
        { command: makeAddCommand('asset-coffee-table-round', 'entity-table-1', { x: 3.05, z: -0.52 }) }
      ],
      uiCandidates: [
        { command: makeAddCommand('asset-coffee-table-round', 'entity-table-1', { x: 3.05, z: -0.52 }) },
        { command: makeAddCommand('asset-sofa-2seat', 'entity-sofa-1', { x: 3.06, z: 0.59 }) }
      ]
    });

    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.policyRevisionId).toBe('catalog-rev-1');
    expect(result.orderedCandidateIds).toHaveLength(2);
    expect(result.selectedCommand).toBeDefined();
  });

  it('returns deterministic ordering for equivalent inputs regardless of candidate order', () => {
    const policySnapshot: CatalogPolicySnapshot = {
      revisionId: 'catalog-rev-2',
      approvedAssetIds: ['asset-sofa-2seat', 'asset-coffee-table-round'],
      retiredAssetIds: []
    };

    const sofa = { command: makeAddCommand('asset-sofa-2seat', 'entity-sofa-1', { x: 3.06, z: 0.59 }) };
    const table = { command: makeAddCommand('asset-coffee-table-round', 'entity-table-1', { x: 3.05, z: -0.52 }) };

    const first = evaluatePlannerUiCatalogParity({
      ...makeParityInput(policySnapshot),
      plannerCandidates: [sofa, table],
      uiCandidates: [sofa, table]
    });

    const second = evaluatePlannerUiCatalogParity({
      ...makeParityInput(policySnapshot),
      plannerCandidates: [table, sofa],
      uiCandidates: [table, sofa]
    });

    expect(first.status).toBe('ok');
    expect(second.status).toBe('ok');
    if (first.status !== 'ok' || second.status !== 'ok') return;
    expect(first.orderedCandidateIds).toEqual(second.orderedCandidateIds);
  });

  it('fails explicitly when planner references candidates outside the active policy snapshot', () => {
    const policySnapshot: CatalogPolicySnapshot = {
      revisionId: 'catalog-rev-3',
      approvedAssetIds: ['asset-sofa-2seat'],
      retiredAssetIds: []
    };

    const result = evaluatePlannerUiCatalogParity({
      ...makeParityInput(policySnapshot),
      plannerCandidates: [
        { command: makeAddCommand('asset-sofa-2seat', 'entity-sofa-1', { x: 3.06, z: 0.59 }) },
        { command: makeAddCommand('asset-coffee-table-round', 'entity-table-1', { x: 3.05, z: -0.52 }) }
      ],
      uiCandidates: [{ command: makeAddCommand('asset-sofa-2seat', 'entity-sofa-1', { x: 3.06, z: 0.59 }) }]
    });

    expect(result.status).toBe('parity_mismatch');
    if (result.status !== 'parity_mismatch') return;
    expect(result.reasonCode).toBe('planner_policy_violation');
    expect(result.nonCommit).toBe(true);
    expect(result.plannerPolicyRejectedCandidateIds.length).toBeGreaterThan(0);
    expect(result.message).toContain('No changes were committed');
  });

  it('returns truthful non-commit guidance when policy parity drifts', () => {
    const policySnapshot: CatalogPolicySnapshot = {
      revisionId: 'catalog-rev-4',
      approvedAssetIds: ['asset-sofa-2seat', 'asset-coffee-table-round'],
      retiredAssetIds: []
    };

    const result = evaluatePlannerUiCatalogParity({
      ...makeParityInput(policySnapshot),
      plannerCandidates: [{ command: makeAddCommand('asset-sofa-2seat', 'entity-sofa-1', { x: 3.06, z: 0.59 }) }],
      uiCandidates: [{ command: makeAddCommand('asset-coffee-table-round', 'entity-table-1', { x: 3.05, z: -0.52 }) }]
    });

    expect(result.status).toBe('parity_mismatch');
    if (result.status !== 'parity_mismatch') return;
    expect(result.reasonCode).toBe('candidate_set_mismatch');
    expect(result.nonCommit).toBe(true);
    expect(result.message).toContain('No changes were committed');
    expect(result.guidance).toContain('Refresh');
  });

  it('derives the default policy revision and approved assets from the document snapshot', () => {
    const document = validateApartmentDocument(apartmentFixture);
    const snapshot = defaultCatalogPolicySnapshot(document);

    expect(snapshot.revisionId).toBe(document.snapshot.snapshotId);
    expect(snapshot.approvedAssetIds).toEqual((document.assetCatalog ?? []).map((asset) => asset.id));
    expect(snapshot.retiredAssetIds).toEqual([]);
  });
});
