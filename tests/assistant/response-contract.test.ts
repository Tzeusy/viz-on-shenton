import { describe, expect, it } from 'vitest';
import {
  CANONICAL_ASSISTANT_OUTCOME_STATES,
  AssistantResponseContractError,
  createAppliedResponse,
  createClarificationResponse,
  createPassiveResponse,
  createRejectedResponse
} from '../../src/assistant/response-contract';

describe('assistant response contract', () => {
  it('exposes the canonical assistant outcome-state vocabulary only', () => {
    expect(CANONICAL_ASSISTANT_OUTCOME_STATES).toEqual([
      'clarified',
      'staged',
      'awaiting_approval',
      'applied',
      'rejected',
      'failed'
    ]);
    expect(Object.isFrozen(CANONICAL_ASSISTANT_OUTCOME_STATES)).toBe(true);
  });

  it('permits non-applied passive states without overclaiming apply', () => {
    expect(createPassiveResponse('staged', 'Preview prepared.')).toEqual({
      state: 'staged',
      message: 'Preview prepared.'
    });
    expect(createPassiveResponse('awaiting_approval', 'Waiting for explicit approval.')).toEqual({
      state: 'awaiting_approval',
      message: 'Waiting for explicit approval.'
    });
    expect(createPassiveResponse('failed', 'Validation failed before apply.')).toEqual({
      state: 'failed',
      message: 'Validation failed before apply.'
    });
  });

  it('allows `applied` only when deterministic validation passed and mutation committed', () => {
    const applied = createAppliedResponse({
      message: 'Applied successfully.',
      deterministicValidationPassed: true,
      mutationCommitted: true,
      revisionId: 'rev-42'
    });

    expect(applied).toEqual({
      state: 'applied',
      message: 'Applied successfully.',
      validation: {
        deterministic: true,
        passed: true
      },
      mutation: {
        committed: true,
        revisionId: 'rev-42'
      }
    });
  });

  it('rejects `applied` when validation or mutation commit did not succeed', () => {
    expect(() =>
      createAppliedResponse({
        message: 'Applied successfully.',
        deterministicValidationPassed: false,
        mutationCommitted: true,
        revisionId: 'rev-42'
      })
    ).toThrowError(AssistantResponseContractError);

    expect(() =>
      createAppliedResponse({
        message: 'Applied successfully.',
        deterministicValidationPassed: true,
        mutationCommitted: false,
        revisionId: 'rev-42'
      })
    ).toThrow('`applied` requires deterministic validation pass and committed mutation.');
  });

  it('rejects `applied` when revisionId is missing', () => {
    expect(() =>
      createAppliedResponse({
        message: 'Applied successfully.',
        deterministicValidationPassed: true,
        mutationCommitted: true,
        revisionId: ''
      })
    ).toThrow('`applied` requires a committed revisionId.');
  });

  it('requires rejected responses to include machine-readable reason category and safe next-step guidance', () => {
    const rejected = createRejectedResponse({
      message: 'Structural wall moves are outside v1 scope.',
      reasonCategory: 'unsupported-capability'
    });

    expect(rejected).toEqual({
      state: 'rejected',
      message: 'Structural wall moves are outside v1 scope.',
      reasonCategory: 'unsupported-capability',
      nextStep: 'Try a supported v1 edit such as moving furniture or changing finishes.'
    });
  });

  it('prefers explicit nextStep and rejects empty guidance strings', () => {
    const rejected = createRejectedResponse({
      message: 'Outside supported workflow.',
      reasonCategory: 'scope-boundary',
      nextStep: 'Choose one supported room-level finish change.'
    });

    expect(rejected.nextStep).toBe('Choose one supported room-level finish change.');

    expect(() =>
      createRejectedResponse({
        message: 'Outside supported workflow.',
        reasonCategory: 'scope-boundary',
        nextStep: ''
      })
    ).toThrowError(AssistantResponseContractError);
  });

  it('accepts deprecated safeNextStep alias for backward compatibility', () => {
    const rejected = createRejectedResponse({
      message: 'Outside supported workflow.',
      reasonCategory: 'scope-boundary',
      safeNextStep: 'Choose one supported room-level finish change.'
    });

    expect(rejected.nextStep).toBe('Choose one supported room-level finish change.');
  });

  it('builds bounded clarification prompts using only missing disambiguation signals', () => {
    const clarification = createClarificationResponse({
      intentClass: 'supported_ambiguous_edit',
      missingSignals: ['target_entity', 'placement_variant', 'target_entity']
    });

    expect(clarification.state).toBe('clarified');
    expect(clarification.intentClass).toBe('supported_ambiguous_edit');
    expect(clarification.missingSignals).toEqual(['target_entity', 'placement_variant']);
    expect(clarification.prompt).toBe('Which exact item should I target? Which placement option should I use?');
  });

  it('rejects clarification prompts that request signals outside the bounded intent class', () => {
    expect(() =>
      createClarificationResponse({
        intentClass: 'invalid_request_shape',
        missingSignals: ['target_entity']
      })
    ).toThrow('is not allowed for intent class');
  });

  it('rejects clarification prompts without missing signals', () => {
    expect(() =>
      createClarificationResponse({
        intentClass: 'supported_ambiguous_edit',
        missingSignals: []
      })
    ).toThrowError(AssistantResponseContractError);
  });

  it('rejects overly verbose response messages to preserve edit flow pacing', () => {
    const verboseMessage =
      'Preview is now prepared and staged for review while additional context is described in narrative detail that does not help the next edit action.';

    expect(() => createPassiveResponse('staged', verboseMessage)).toThrowError(AssistantResponseContractError);
  });

  it('rejects non-action-oriented response messages', () => {
    expect(() => createPassiveResponse('staged', 'Everything is nice.')).toThrowError(AssistantResponseContractError);
  });

  it('rejects responses that exceed the sentence cap even when char limit passes', () => {
    expect(() => createPassiveResponse('staged', 'Preview ready. Review now. Approve next.')).toThrowError(
      AssistantResponseContractError
    );
  });

  it('rejects clarification prompts that ask too many questions at once', () => {
    expect(() =>
      createClarificationResponse({
        intentClass: 'supported_ambiguous_edit',
        missingSignals: ['target_entity', 'target_space', 'placement_variant']
      })
    ).toThrowError(AssistantResponseContractError);
  });
});
