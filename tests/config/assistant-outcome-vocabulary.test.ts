import { describe, expect, it } from 'vitest';
import {
  ASSISTANT_OUTCOME_VOCABULARY,
  ASSISTANT_OUTCOME_VOCABULARY_CANONICAL_LABELS,
  ASSISTANT_OUTCOME_VOCABULARY_CONSUMER_GUIDANCE_REQUIRED,
  ASSISTANT_OUTCOME_VOCABULARY_RELEASES,
  ASSISTANT_OUTCOME_VOCABULARY_ROLLOUT_REQUIRED,
  ASSISTANT_OUTCOME_VOCABULARY_VERSION,
  AssistantOutcomeVocabularyGovernanceError,
  assertAssistantOutcomeVocabularyGovernance,
  fingerprintAssistantOutcomeVocabulary
} from '../../src/config/assistant-outcome-vocabulary';

describe('assistant outcome vocabulary governance', () => {
  it('pins canonical labels and version metadata', () => {
    expect(ASSISTANT_OUTCOME_VOCABULARY_VERSION).toBe('1.0.0');
    expect(ASSISTANT_OUTCOME_VOCABULARY_CANONICAL_LABELS).toEqual([
      'clarified',
      'staged',
      'awaiting_approval',
      'applied',
      'rejected',
      'failed'
    ]);
  });

  it('publishes compatibility guidance for UI and runtime consumers', () => {
    const release = ASSISTANT_OUTCOME_VOCABULARY_RELEASES.find((entry) => entry.version === ASSISTANT_OUTCOME_VOCABULARY_VERSION);

    expect(release).toBeDefined();
    expect(release?.compatibilityGuidance.ui.length).toBeGreaterThan(0);
    expect(release?.compatibilityGuidance.runtime.length).toBeGreaterThan(0);
  });

  it('rejects label/semantic changes that do not bump version with compatibility rollout metadata', () => {
    const mutated = {
      ...ASSISTANT_OUTCOME_VOCABULARY,
      states: ASSISTANT_OUTCOME_VOCABULARY.states.map((state) =>
        state.label === 'staged'
          ? {
              ...state,
              semantics: 'Plan is queued for auto-apply without human approval.'
            }
          : state
      )
    };

    expect(() => assertAssistantOutcomeVocabularyGovernance(mutated)).toThrowError(
      ASSISTANT_OUTCOME_VOCABULARY_ROLLOUT_REQUIRED
    );
  });

  it('keeps v1.0.0 state snapshot immutable for compatibility governance', () => {
    const v1Release = ASSISTANT_OUTCOME_VOCABULARY_RELEASES.find((entry) => entry.version === '1.0.0');
    expect(v1Release).toBeDefined();
    expect(v1Release?.stateFingerprint).toBe('0fca036f');
    expect(fingerprintAssistantOutcomeVocabulary(ASSISTANT_OUTCOME_VOCABULARY.states)).toBe('0fca036f');
    expect(Object.isFrozen(ASSISTANT_OUTCOME_VOCABULARY.states)).toBe(true);
    expect(Object.isFrozen(ASSISTANT_OUTCOME_VOCABULARY.states[0])).toBe(true);
    expect(Object.isFrozen(ASSISTANT_OUTCOME_VOCABULARY.states[0]?.allowedNextStates)).toBe(true);
  });

  it('provides a concrete governance error payload for rollout failures', () => {
    try {
      assertAssistantOutcomeVocabularyGovernance({
        ...ASSISTANT_OUTCOME_VOCABULARY,
        states: [
          ...ASSISTANT_OUTCOME_VOCABULARY.states,
          {
            label: 'queued',
            semantics: 'Plan has been accepted but delayed for execution.',
            terminal: false,
            allowedNextStates: ['applied', 'failed']
          }
        ]
      });
      expect.fail('expected governance assertion to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(AssistantOutcomeVocabularyGovernanceError);
      const typedError = error as AssistantOutcomeVocabularyGovernanceError;
      expect(typedError.code).toBe(ASSISTANT_OUTCOME_VOCABULARY_ROLLOUT_REQUIRED);
      expect(typedError.details.currentVersion).toBe('1.0.0');
      expect(typedError.details.suggestedAction).toContain('bump vocabulary version');
    }
  });

  it('returns governance error instead of type error when compatibility guidance shape is malformed', () => {
    const malformed = {
      ...ASSISTANT_OUTCOME_VOCABULARY,
      releases: [
        {
          ...ASSISTANT_OUTCOME_VOCABULARY_RELEASES[0],
          compatibilityGuidance: undefined
        }
      ]
    };
    try {
      assertAssistantOutcomeVocabularyGovernance(malformed as unknown as typeof ASSISTANT_OUTCOME_VOCABULARY);
      expect.fail('expected governance assertion to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(AssistantOutcomeVocabularyGovernanceError);
      const typedError = error as AssistantOutcomeVocabularyGovernanceError;
      expect(typedError.code).toBe(ASSISTANT_OUTCOME_VOCABULARY_CONSUMER_GUIDANCE_REQUIRED);
    }
  });
});
