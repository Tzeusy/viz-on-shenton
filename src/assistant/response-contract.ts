export const CANONICAL_ASSISTANT_OUTCOME_STATES = Object.freeze([
  'clarified',
  'staged',
  'awaiting_approval',
  'applied',
  'rejected',
  'failed'
] as const);

export type AssistantOutcomeState = (typeof CANONICAL_ASSISTANT_OUTCOME_STATES)[number];

export type BoundedV1IntentClass =
  | 'supported_deterministic_edit'
  | 'supported_ambiguous_edit'
  | 'supported_but_unsafe_without_review'
  | 'unsupported_v1_request'
  | 'invalid_request_shape';

export type ClarificationSignal =
  | 'target_entity'
  | 'target_space'
  | 'material_slot'
  | 'placement_variant'
  | 'request_payload';

export type RejectionReasonCategory =
  | 'unsupported-capability'
  | 'scope-boundary'
  | 'constraint-violation'
  | 'invalid-request-shape'
  | 'unsafe-without-review';

export class AssistantResponseContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssistantResponseContractError';
  }
}

interface ResponseBase {
  state: AssistantOutcomeState;
  message: string;
}

export interface AppliedResponse extends ResponseBase {
  state: 'applied';
  validation: {
    deterministic: true;
    passed: true;
  };
  mutation: {
    committed: true;
    revisionId: string;
  };
}

export interface RejectedResponse extends ResponseBase {
  state: 'rejected';
  reasonCategory: RejectionReasonCategory;
  nextStep: string;
}

export interface ClarifiedResponse extends ResponseBase {
  state: 'clarified';
  intentClass: Exclude<BoundedV1IntentClass, 'unsupported_v1_request'>;
  missingSignals: ClarificationSignal[];
  prompt: string;
}

type PassiveResponseState = Exclude<AssistantOutcomeState, 'applied' | 'rejected' | 'clarified'>;

export interface PassiveResponse extends ResponseBase {
  state: PassiveResponseState;
}

export const ASSISTANT_RESPONSE_GUARDRAILS = Object.freeze({
  maxMessageChars: 120,
  maxMessageSentences: 2,
  maxClarificationSignals: 2,
  maxClarificationPromptChars: 140,
  maxNextStepChars: 120
});

const STATE_ACTION_KEYWORDS: Record<AssistantOutcomeState, readonly string[]> = {
  clarified: ['clarif', 'question', 'specify', 'target', 'provide'],
  staged: ['stage', 'preview', 'review', 'approve'],
  awaiting_approval: ['approval', 'approve', 'confirm', 'wait', 'review'],
  applied: ['appl', 'saved', 'commit'],
  rejected: ['reject', 'unsupported', 'outside', 'cannot', 'blocked'],
  failed: ['fail', 'error', 'retry', 'validation']
};

const CLARIFIABLE_SIGNAL_SETS: Record<
  Exclude<BoundedV1IntentClass, 'unsupported_v1_request'>,
  readonly ClarificationSignal[]
> = {
  supported_deterministic_edit: ['target_entity', 'target_space', 'material_slot', 'placement_variant'],
  supported_ambiguous_edit: ['target_entity', 'target_space', 'material_slot', 'placement_variant'],
  supported_but_unsafe_without_review: ['target_entity', 'target_space', 'material_slot', 'placement_variant'],
  invalid_request_shape: ['request_payload']
};

const SIGNAL_PROMPTS: Record<ClarificationSignal, string> = {
  target_entity: 'Which exact item should I target?',
  target_space: 'Which room or zone should this apply to?',
  material_slot: 'Which material slot do you want to change?',
  placement_variant: 'Which placement option should I use?',
  request_payload: 'Can you restate the request in a supported edit format?'
};

const SAFE_FALLBACK_NEXT_STEPS: Record<RejectionReasonCategory, string> = {
  'unsupported-capability': 'Try a supported v1 edit such as moving furniture or changing finishes.',
  'scope-boundary': 'Rescope the request to a single-room deterministic edit.',
  'constraint-violation': 'Adjust the request to satisfy placement and clearance constraints.',
  'invalid-request-shape': 'Provide target, action, and value in one concise instruction.',
  'unsafe-without-review': 'Use review flow first, then confirm approval before apply.'
};

export function createPassiveResponse(state: PassiveResponseState, message: string): PassiveResponse {
  const safeMessage = ensureMessageGuardrails(state, message);
  return { state, message: safeMessage };
}

export function createAppliedResponse(input: {
  message: string;
  deterministicValidationPassed: boolean;
  mutationCommitted: boolean;
  revisionId: string;
}): AppliedResponse {
  if (!input.deterministicValidationPassed || !input.mutationCommitted) {
    throw new AssistantResponseContractError(
      '`applied` requires deterministic validation pass and committed mutation.'
    );
  }
  if (!input.revisionId) {
    throw new AssistantResponseContractError('`applied` requires a committed revisionId.');
  }

  const safeMessage = ensureMessageGuardrails('applied', input.message);

  return {
    state: 'applied',
    message: safeMessage,
    validation: {
      deterministic: true,
      passed: true
    },
    mutation: {
      committed: true,
      revisionId: input.revisionId
    }
  };
}

export function createRejectedResponse(input: {
  message: string;
  reasonCategory: RejectionReasonCategory;
  nextStep?: string;
  /**
   * @deprecated Use `nextStep` instead.
   */
  safeNextStep?: string;
}): RejectedResponse {
  const nextStep = input.nextStep ?? input.safeNextStep ?? SAFE_FALLBACK_NEXT_STEPS[input.reasonCategory];
  if (!nextStep) {
    throw new AssistantResponseContractError('`rejected` responses require a safe next-step guidance string.');
  }
  const safeMessage = ensureMessageGuardrails('rejected', input.message);
  const safeNextStep = ensureNextStepGuardrails(nextStep);

  return {
    state: 'rejected',
    message: safeMessage,
    reasonCategory: input.reasonCategory,
    nextStep: safeNextStep
  };
}

export function createClarificationResponse(input: {
  intentClass: Exclude<BoundedV1IntentClass, 'unsupported_v1_request'>;
  missingSignals: readonly ClarificationSignal[];
}): ClarifiedResponse {
  if (input.missingSignals.length === 0) {
    throw new AssistantResponseContractError('Clarification requires at least one missing disambiguation signal.');
  }

  const allowedSignals = new Set(CLARIFIABLE_SIGNAL_SETS[input.intentClass]);
  const seenSignals = new Set<ClarificationSignal>();
  const uniqueSignals: ClarificationSignal[] = [];
  for (const signal of input.missingSignals) {
    if (!allowedSignals.has(signal)) {
      throw new AssistantResponseContractError(
        `Signal "${signal}" is not allowed for intent class "${input.intentClass}".`
      );
    }
    if (seenSignals.has(signal)) {
      continue;
    }
    seenSignals.add(signal);
    uniqueSignals.push(signal);
  }

  if (uniqueSignals.length > ASSISTANT_RESPONSE_GUARDRAILS.maxClarificationSignals) {
    throw new AssistantResponseContractError(
      `Clarification prompts may include at most ${ASSISTANT_RESPONSE_GUARDRAILS.maxClarificationSignals} missing signals.`
    );
  }

  const prompt = uniqueSignals.map((signal) => SIGNAL_PROMPTS[signal]).join(' ');
  if (prompt.length > ASSISTANT_RESPONSE_GUARDRAILS.maxClarificationPromptChars) {
    throw new AssistantResponseContractError(
      `Clarification prompt exceeds ${ASSISTANT_RESPONSE_GUARDRAILS.maxClarificationPromptChars} characters.`
    );
  }

  const message = ensureMessageGuardrails('clarified', 'Need clarification to safely continue with this request.');
  return {
    state: 'clarified',
    message,
    intentClass: input.intentClass,
    missingSignals: uniqueSignals,
    prompt
  };
}

function ensureMessageGuardrails(state: AssistantOutcomeState, message: string): string {
  const normalized = normalizeText(message, 'message');

  if (normalized.length > ASSISTANT_RESPONSE_GUARDRAILS.maxMessageChars) {
    throw new AssistantResponseContractError(
      `Response message exceeds ${ASSISTANT_RESPONSE_GUARDRAILS.maxMessageChars} characters.`
    );
  }

  const sentenceCount = countSentences(normalized);
  if (sentenceCount > ASSISTANT_RESPONSE_GUARDRAILS.maxMessageSentences) {
    throw new AssistantResponseContractError(
      `Response message exceeds ${ASSISTANT_RESPONSE_GUARDRAILS.maxMessageSentences} sentences.`
    );
  }

  const actionKeywords = STATE_ACTION_KEYWORDS[state];
  if (!containsAnyKeyword(normalized, actionKeywords)) {
    throw new AssistantResponseContractError(
      `Response message for state "${state}" must remain action-oriented.`
    );
  }

  return normalized;
}

function ensureNextStepGuardrails(nextStep: string): string {
  const normalized = normalizeText(nextStep, 'nextStep');

  if (normalized.length > ASSISTANT_RESPONSE_GUARDRAILS.maxNextStepChars) {
    throw new AssistantResponseContractError(
      `Rejected next-step guidance exceeds ${ASSISTANT_RESPONSE_GUARDRAILS.maxNextStepChars} characters.`
    );
  }

  if (!containsAnyKeyword(normalized, ['try', 'use', 'adjust', 'provide', 'choose', 'confirm', 'review', 'select'])) {
    throw new AssistantResponseContractError('Rejected next-step guidance must include a concrete action.');
  }

  return normalized;
}

function normalizeText(value: string, fieldName: 'message' | 'nextStep'): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    if (fieldName === 'nextStep') {
      throw new AssistantResponseContractError('`rejected` responses require a safe next-step guidance string.');
    }
    throw new AssistantResponseContractError('Assistant response message must not be empty.');
  }
  return normalized;
}

function containsAnyKeyword(value: string, keywords: readonly string[]): boolean {
  const lower = value.toLowerCase();
  return keywords.some((keyword) => lower.includes(keyword));
}

function countSentences(value: string): number {
  const terminators = value.match(/[.!?]+(?=\s|$)/g);
  if (!terminators) {
    return 1;
  }
  return terminators.length;
}
