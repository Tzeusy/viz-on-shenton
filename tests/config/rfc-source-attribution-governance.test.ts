import { describe, expect, it } from 'vitest';
import {
  RFC_SOURCE_ATTRIBUTION_GOVERNANCE_REQUIREMENTS,
  evaluateRfcSourceAttributionGovernance,
  type SourceAttributionGovernanceInput
} from '../../src/config/rfc-source-attribution-governance';

function run(
  input: Partial<SourceAttributionGovernanceInput> & {
    documents: SourceAttributionGovernanceInput['documents'];
  }
) {
  return evaluateRfcSourceAttributionGovernance({
    baselineDocuments: [],
    rationaleEntries: [],
    traceabilityEntries: [],
    reconciledConflicts: [],
    ...input
  });
}

describe('evaluateRfcSourceAttributionGovernance', () => {
  it('flags assistant-facing requirements that lack subsystem RFC sources', () => {
    const report = run({
      documents: [
        {
          changeId: 'natural-language-edit-assistant',
          filePath:
            'openspec/changes/natural-language-edit-assistant/specs/conversational-response/spec.md',
          content: `### Requirement: Conversational pacing\n\nAssistant responses must remain clear.\n\nSource: RFC 0002\n\n#### Scenario: reply\n- **WHEN** user asks\n- **THEN** assistant responds`
        }
      ]
    });

    expect(report.blocking).toBe(true);
    expect(report.violations.map((item) => item.code)).toContain('MISSING_SUBSYSTEM_RFC_SOURCE');
  });

  it('flags umbrella-only attribution drift for assistant-facing requirements', () => {
    const report = run({
      documents: [
        {
          changeId: 'natural-language-edit-assistant',
          filePath:
            'openspec/changes/natural-language-edit-assistant/specs/intent-resolution/spec.md',
          content: `### Requirement: Assistant intent response policy\n\nAssistant responses should respect intent.\n\nSource: RFC 0001, RFC 0002\n\n#### Scenario: classify intent\n- **WHEN** user asks for recolor\n- **THEN** assistant classifies intent`
        }
      ]
    });

    expect(report.violations.map((item) => item.code)).toContain('UMBRELLA_ONLY_ATTRIBUTION');
  });

  it('requires rationale entries when attribution sources change', () => {
    const document = {
      changeId: 'rfc-assistant-governance-alignment-wave-2',
      filePath:
        'openspec/changes/rfc-assistant-governance-alignment-wave-2/specs/assistant-state-vocabulary-and-truthfulness/spec.md',
      content: `### Requirement: Assistant state vocabulary\n\nState terms are deterministic.\n\nSource: RFC 0009\n\n#### Scenario: expose pending\n- **WHEN** command waits\n- **THEN** assistant reports pending`
    };

    const baseline = {
      ...document,
      content: document.content.replace('Source: RFC 0009', 'Source: RFC 0002')
    };

    const withoutRationale = run({
      documents: [document],
      baselineDocuments: [baseline]
    });

    expect(withoutRationale.violations.map((item) => item.code)).toContain(
      'SOURCE_CHANGE_MISSING_RATIONALE'
    );

    const withRationale = run({
      documents: [document],
      baselineDocuments: [baseline],
      rationaleEntries: [
        {
          changeId: document.changeId,
          filePath: document.filePath,
          requirement: 'Assistant state vocabulary',
          rationale:
            'Migrated from umbrella attribution to assistant response-policy contract coverage.',
          historyRef: 'commit:abc123'
        }
      ]
    });

    expect(withRationale.violations.map((item) => item.code)).not.toContain(
      'SOURCE_CHANGE_MISSING_RATIONALE'
    );
  });

  it('blocks conflicting cross-change authority for overlapping assistant requirements', () => {
    const report = run({
      documents: [
        {
          changeId: 'change-a',
          filePath: 'openspec/changes/change-a/specs/assistant/spec.md',
          content: `### Requirement: Assistant state vocabulary\n\nSame behavior one.\n\nSource: RFC 0008\n\n#### Scenario: one\n- **WHEN** x\n- **THEN** y`
        },
        {
          changeId: 'change-b',
          filePath: 'openspec/changes/change-b/specs/assistant/spec.md',
          content: `### Requirement: Assistant state vocabulary\n\nSame behavior two.\n\nSource: RFC 0009\n\n#### Scenario: two\n- **WHEN** x\n- **THEN** y`
        }
      ]
    });

    expect(report.violations.map((item) => item.code)).toContain('CROSS_CHANGE_SOURCE_CONFLICT');
    expect(report.blocking).toBe(true);
  });

  it('accepts reconciled conflicts provided as human-readable requirement titles', () => {
    const report = run({
      documents: [
        {
          changeId: 'change-a',
          filePath: 'openspec/changes/change-a/specs/assistant/spec.md',
          content: `### Requirement: Assistant state vocabulary\n\nSame behavior one.\n\nSource: RFC 0008\n\n#### Scenario: one\n- **WHEN** x\n- **THEN** y`
        },
        {
          changeId: 'change-b',
          filePath: 'openspec/changes/change-b/specs/assistant/spec.md',
          content: `### Requirement: Assistant state vocabulary\n\nSame behavior two.\n\nSource: RFC 0009\n\n#### Scenario: two\n- **WHEN** x\n- **THEN** y`
        }
      ],
      reconciledConflicts: ['  Assistant   state Vocabulary  ']
    });

    expect(report.violations.map((item) => item.code)).not.toContain('CROSS_CHANGE_SOURCE_CONFLICT');
  });

  it('requires traceability matrix entries for assistant-governance acceptance checks', () => {
    const doc = {
      changeId: 'rfc-assistant-governance-alignment-wave-2',
      filePath:
        'openspec/changes/rfc-assistant-governance-alignment-wave-2/specs/rfc-source-attribution-governance/spec.md',
      content: `### Requirement: Acceptance gates require traceability proof\n\nAssistant changes need requirement-to-RFC mapping.\n\nSource: RFC 0008\n\n#### Scenario: accept wave\n- **WHEN** maintainers prepare acceptance\n- **THEN** traceability proof is attached`
    };

    const missing = run({ documents: [doc] });
    expect(missing.violations.map((item) => item.code)).toContain('TRACEABILITY_PROOF_MISSING');

    const satisfied = run({
      documents: [doc],
      traceabilityEntries: [
        {
          changeId: doc.changeId,
          filePath: doc.filePath,
          requirement: 'Acceptance gates require traceability proof',
          rfcClauses: ['RFC 0008 §3.2'],
          affectedSpecs: [
            'openspec/changes/rfc-assistant-governance-alignment-wave-2/specs/assistant-state-vocabulary-and-truthfulness/spec.md'
          ]
        }
      ]
    });

    expect(satisfied.violations.map((item) => item.code)).not.toContain('TRACEABILITY_PROOF_MISSING');
  });

  it('requires RFC 0010 source linkage for performance-sensitive assistant policy', () => {
    const report = run({
      documents: [
        {
          changeId: 'natural-language-edit-assistant',
          filePath:
            'openspec/changes/natural-language-edit-assistant/specs/conversational-response/spec.md',
          content: `### Requirement: Assistant pacing budget\n\nResponse verbosity must avoid added latency.\n\nSource: RFC 0009\n\n#### Scenario: long explanation\n- **WHEN** prompt is broad\n- **THEN** assistant keeps pacing within policy`
        }
      ]
    });

    expect(report.violations.map((item) => item.code)).toContain(
      'PERFORMANCE_POLICY_RFC0010_REQUIRED'
    );
  });

  it('does not classify generic runtime performance requirements as assistant-facing', () => {
    const report = run({
      documents: [
        {
          changeId: 'runtime-foundation',
          filePath: 'openspec/changes/runtime-foundation/specs/render-loop/spec.md',
          content: `### Requirement: Frame latency budget\n\nRuntime loop performance must remain under budget.\n\nSource: RFC 0002\n\n#### Scenario: steady frame times\n- **WHEN** scene updates\n- **THEN** frame latency stays within budget`
        }
      ]
    });

    expect(report.violations.map((item) => item.code)).not.toContain('MISSING_SUBSYSTEM_RFC_SOURCE');
    expect(report.violations.map((item) => item.code)).not.toContain('PERFORMANCE_POLICY_RFC0010_REQUIRED');
  });
});

describe('RFC_SOURCE_ATTRIBUTION_GOVERNANCE_REQUIREMENTS', () => {
  it('maps all governance spec requirement sections to executable checks', () => {
    expect(RFC_SOURCE_ATTRIBUTION_GOVERNANCE_REQUIREMENTS).toEqual([
      'assistant-facing-subsystem-sources',
      'umbrella-only-attribution-drift',
      'source-updates-versioned-and-reviewable',
      'cross-change-source-consistency',
      'acceptance-gates-traceability-proof',
      'performance-policy-rfc0010-linkage'
    ]);
  });
});
