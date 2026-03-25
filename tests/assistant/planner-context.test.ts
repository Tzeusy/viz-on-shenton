import { describe, expect, it } from 'vitest';
import {
  PLANNER_CONTEXT_BUDGET_POLICY,
  PLANNER_CONTEXT_BUDGET_POLICY_VERSION,
  compactPlannerContext,
  type PlannerContextEnvelopeInput
} from '../../src/assistant/planner-context';

function makeEnvelope(overrides: Partial<PlannerContextEnvelopeInput> = {}): PlannerContextEnvelopeInput {
  return {
    requestId: 'req-001',
    snapshotRevisionRef: 'snapshot-2026-03-25.rev-3',
    selectedTargetIds: ['entity-c', 'entity-a'],
    activeConstraints: [
      { id: 'constraint-clearance', detail: 'Maintain opening clearance near balcony doors.' },
      { id: 'constraint-egress', detail: 'Do not block egress path to corridor.' }
    ],
    catalogCandidates: [
      { id: 'asset-sofa-1', label: 'Sofa A' },
      { id: 'asset-sofa-2', label: 'Sofa B' },
      { id: 'asset-sofa-3', label: 'Sofa C' }
    ],
    recentHistory: [
      { turnId: 'turn-3', summary: 'Moved table near window.' },
      { turnId: 'turn-2', summary: 'Changed rug material to light gray.' },
      { turnId: 'turn-1', summary: 'Selected living room sofa.' }
    ],
    ...overrides
  };
}

describe('planner context compaction policy', () => {
  it('defines explicit deterministic small, standard, and heavy tiers', () => {
    expect(PLANNER_CONTEXT_BUDGET_POLICY.version).toBe(PLANNER_CONTEXT_BUDGET_POLICY_VERSION);
    expect(PLANNER_CONTEXT_BUDGET_POLICY.tiers.small).toEqual({
      tokenTarget: 280,
      maxCatalogCandidates: 2,
      minCatalogCandidates: 1,
      maxRecentHistory: 1
    });
    expect(PLANNER_CONTEXT_BUDGET_POLICY.tiers.standard).toEqual({
      tokenTarget: 520,
      maxCatalogCandidates: 4,
      minCatalogCandidates: 2,
      maxRecentHistory: 3
    });
    expect(PLANNER_CONTEXT_BUDGET_POLICY.tiers.heavy).toEqual({
      tokenTarget: 900,
      maxCatalogCandidates: 8,
      minCatalogCandidates: 3,
      maxRecentHistory: 6
    });
  });

  it('applies deterministic compaction order and preserves mandatory anchors', () => {
    const envelope = makeEnvelope({
      catalogCandidates: [
        { id: 'asset-z', label: 'z' },
        { id: 'asset-a', label: 'a' },
        { id: 'asset-b', label: 'b' },
        { id: 'asset-y', label: 'y' }
      ],
      recentHistory: [
        { turnId: 'turn-4', summary: 'four' },
        { turnId: 'turn-3', summary: 'three' },
        { turnId: 'turn-2', summary: 'two' },
        { turnId: 'turn-1', summary: 'one' }
      ]
    });

    const result = compactPlannerContext(envelope, 'small');
    expect(result.outcome).toBe('ready');
    if (result.outcome !== 'ready') {
      throw new Error('Expected ready outcome');
    }

    expect(result.envelope.requestId).toBe('req-001');
    expect(result.envelope.snapshotRevisionRef).toBe('snapshot-2026-03-25.rev-3');
    expect(result.envelope.selectedTargetIds).toEqual(['entity-a', 'entity-c']);
    expect(result.envelope.activeConstraints.map((item) => item.id)).toEqual(['constraint-clearance', 'constraint-egress']);
    expect(result.envelope.catalogCandidates.map((item) => item.id)).toEqual(['asset-a', 'asset-b']);
    expect(result.envelope.recentHistory.map((item) => item.turnId)).toEqual(['turn-4']);

    expect(result.metadata.removedFields).toEqual([
      'recentHistory[turn-1]',
      'recentHistory[turn-2]',
      'recentHistory[turn-3]',
      'catalogCandidates[asset-z]',
      'catalogCandidates[asset-y]'
    ]);
  });

  it('orders multi-digit turn ids numerically when bounding recent history', () => {
    const envelope = makeEnvelope({
      recentHistory: [
        { turnId: 'turn-9', summary: 'nine' },
        { turnId: 'turn-10', summary: 'ten' },
        { turnId: 'turn-8', summary: 'eight' }
      ]
    });

    const result = compactPlannerContext(envelope, 'small');
    expect(result.outcome).toBe('ready');
    if (result.outcome !== 'ready') {
      throw new Error('Expected ready outcome');
    }

    expect(result.envelope.recentHistory.map((item) => item.turnId)).toEqual(['turn-10']);
    expect(result.metadata.removedFields).toContain('recentHistory[turn-8]');
    expect(result.metadata.removedFields).toContain('recentHistory[turn-9]');
  });

  it('returns explicit safe fallback when mandatory anchors cannot fit budget', () => {
    const envelope = makeEnvelope({
      activeConstraints: [
        {
          id: 'constraint-long',
          detail:
            'This is intentionally large anchor detail that exceeds small budget and should force a safe fallback outcome while preserving explicit overflow reason metadata.'
        }
      ],
      catalogCandidates: [],
      recentHistory: []
    });

    const result = compactPlannerContext(envelope, 'small', { tokenTargetOverride: 35 });

    expect(result.outcome).toBe('needs_rescope');
    if (result.outcome === 'ready') {
      throw new Error('Expected fallback outcome');
    }
    expect(result.reason).toContain('mandatory anchors exceed tier budget');
    expect(result.metadata.overflowReason).toBe('mandatory_anchors_exceed_budget');
  });

  it('emits machine-readable compaction metadata for audit tracing', () => {
    const result = compactPlannerContext(makeEnvelope(), 'standard');

    expect(result.metadata.policyVersion).toBe(PLANNER_CONTEXT_BUDGET_POLICY_VERSION);
    expect(result.metadata.selectedTier).toBe('standard');
    expect(typeof result.metadata.estimatedTokens).toBe('number');
    expect(Array.isArray(result.metadata.retainedSections)).toBe(true);
    expect(Array.isArray(result.metadata.removedFields)).toBe(true);
  });
});
