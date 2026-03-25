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
  return { state, message };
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

  return {
    state: 'applied',
    message: input.message,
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
  safeNextStep?: string;
}): RejectedResponse {
  const nextStep = input.nextStep ?? input.safeNextStep ?? SAFE_FALLBACK_NEXT_STEPS[input.reasonCategory];
  if (!nextStep) {
    throw new AssistantResponseContractError('`rejected` responses require a safe next-step guidance string.');
  }

  return {
    state: 'rejected',
    message: input.message,
    reasonCategory: input.reasonCategory,
    nextStep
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
  const uniqueSignals: ClarificationSignal[] = [];
  for (const signal of input.missingSignals) {
    if (!allowedSignals.has(signal)) {
      throw new AssistantResponseContractError(
        `Signal "${signal}" is not allowed for intent class "${input.intentClass}".`
      );
    }
    if (!uniqueSignals.includes(signal)) {
      uniqueSignals.push(signal);
    }
  }

  const prompt = uniqueSignals.map((signal) => SIGNAL_PROMPTS[signal]).join(' ');

  return {
    state: 'clarified',
    message: 'Need clarification to safely continue with this request.',
    intentClass: input.intentClass,
    missingSignals: uniqueSignals,
    prompt
  };
}
