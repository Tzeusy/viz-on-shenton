import { fnv1aHex } from '../utils/canonical-json';

export const ASSISTANT_OUTCOME_VOCABULARY_ROLLOUT_REQUIRED =
  'ASSISTANT_OUTCOME_VOCABULARY_ROLLOUT_REQUIRED' as const;
export const ASSISTANT_OUTCOME_VOCABULARY_CONSUMER_GUIDANCE_REQUIRED =
  'ASSISTANT_OUTCOME_VOCABULARY_CONSUMER_GUIDANCE_REQUIRED' as const;

type AssistantOutcomeVocabularyGovernanceCode =
  | typeof ASSISTANT_OUTCOME_VOCABULARY_ROLLOUT_REQUIRED
  | typeof ASSISTANT_OUTCOME_VOCABULARY_CONSUMER_GUIDANCE_REQUIRED;

export interface AssistantOutcomeVocabularyGovernanceDetails {
  currentVersion: string;
  currentFingerprint: string;
  knownFingerprint?: string;
  suggestedAction: string;
}

export class AssistantOutcomeVocabularyGovernanceError extends Error {
  readonly code: AssistantOutcomeVocabularyGovernanceCode;
  readonly details: AssistantOutcomeVocabularyGovernanceDetails;

  constructor(code: AssistantOutcomeVocabularyGovernanceCode, details: AssistantOutcomeVocabularyGovernanceDetails) {
    super(`${code}: ${JSON.stringify(details)}`);
    this.name = 'AssistantOutcomeVocabularyGovernanceError';
    this.code = code;
    this.details = details;
  }
}

export const ASSISTANT_OUTCOME_VOCABULARY_VERSION = '1.0.0' as const;

export const ASSISTANT_OUTCOME_VOCABULARY_CANONICAL_LABELS = Object.freeze([
  'clarified',
  'staged',
  'awaiting_approval',
  'applied',
  'rejected',
  'failed'
]) as readonly string[];

export interface AssistantOutcomeStateDefinition {
  label: string;
  semantics: string;
  terminal: boolean;
  allowedNextStates: readonly string[];
}

export interface AssistantOutcomeConsumerCompatibilityGuidance {
  ui: readonly string[];
  runtime: readonly string[];
}

export interface AssistantOutcomeVocabularyRelease {
  version: string;
  previousVersion?: string;
  stateFingerprint: string;
  changeSummary: string;
  compatibilityGuidance: AssistantOutcomeConsumerCompatibilityGuidance;
}

export interface AssistantOutcomeVocabularyContract {
  version: string;
  states: readonly AssistantOutcomeStateDefinition[];
  releases: readonly AssistantOutcomeVocabularyRelease[];
}

const CANONICAL_OUTCOME_STATES = freezeOutcomeStates([
  {
    label: 'clarified',
    semantics: 'Assistant requires missing disambiguation signals before creating a deterministic plan.',
    terminal: false,
    allowedNextStates: ['staged', 'awaiting_approval', 'rejected', 'failed']
  },
  {
    label: 'staged',
    semantics: 'Plan is prepared as a preview and is not committed to document state.',
    terminal: false,
    allowedNextStates: ['awaiting_approval', 'applied', 'rejected', 'failed']
  },
  {
    label: 'awaiting_approval',
    semantics: 'User approval is required before any committed-state mutation can occur.',
    terminal: false,
    allowedNextStates: ['applied', 'rejected', 'failed']
  },
  {
    label: 'applied',
    semantics: 'Deterministic validation passed and the committed document mutation completed.',
    terminal: true,
    allowedNextStates: []
  },
  {
    label: 'rejected',
    semantics: 'Request cannot proceed and must include a machine-readable reason plus safe next step.',
    terminal: true,
    allowedNextStates: []
  },
  {
    label: 'failed',
    semantics: 'Execution or validation failed; no applied claim is permitted.',
    terminal: true,
    allowedNextStates: []
  }
]);

const CURRENT_STATE_FINGERPRINT = fingerprintAssistantOutcomeVocabulary(CANONICAL_OUTCOME_STATES);

const LOCKED_FINGERPRINT_BY_VERSION = Object.freeze({
  '1.0.0': '0fca036f'
}) as Readonly<Record<string, string>>;

export const ASSISTANT_OUTCOME_VOCABULARY_RELEASES = freezeReleases([
  {
    version: '1.0.0',
    stateFingerprint: '0fca036f',
    changeSummary: 'Initial canonical outcome-state vocabulary and truthfulness-aligned semantics.',
    compatibilityGuidance: {
      ui: [
        'Display unknown future states as non-success and preserve the raw label in diagnostics.',
        'Treat only `applied` as committed success; do not infer success from `staged` or `awaiting_approval`.',
        'If state is unknown, render a neutral fallback plus guidance to refresh consumer vocabulary support.'
      ],
      runtime: [
        'Persist vocabulary version with every emitted assistant outcome for deterministic replay.',
        'Unknown states must not unlock apply-complete behavior; gate success flows on explicit `applied`.',
        'When state is unknown, classify as non-applied and emit compatibility telemetry for upgrade planning.'
      ]
    }
  }
]);

export const ASSISTANT_OUTCOME_VOCABULARY = Object.freeze({
  version: ASSISTANT_OUTCOME_VOCABULARY_VERSION,
  states: CANONICAL_OUTCOME_STATES,
  releases: ASSISTANT_OUTCOME_VOCABULARY_RELEASES
}) as AssistantOutcomeVocabularyContract;

export function assertAssistantOutcomeVocabularyGovernance(
  contract: AssistantOutcomeVocabularyContract = ASSISTANT_OUTCOME_VOCABULARY
): void {
  const currentFingerprint = fingerprintAssistantOutcomeVocabulary(contract.states);
  const currentRelease = contract.releases.find((release) => release.version === contract.version);
  const knownFingerprint = LOCKED_FINGERPRINT_BY_VERSION[contract.version];

  if (!currentRelease) {
    throw rolloutRequired(contract.version, currentFingerprint, knownFingerprint, 'publish release metadata');
  }

  if (
    !currentRelease.compatibilityGuidance ||
    !Array.isArray(currentRelease.compatibilityGuidance.ui) ||
    !Array.isArray(currentRelease.compatibilityGuidance.runtime) ||
    currentRelease.compatibilityGuidance.ui.length === 0 ||
    currentRelease.compatibilityGuidance.runtime.length === 0
  ) {
    throw new AssistantOutcomeVocabularyGovernanceError(ASSISTANT_OUTCOME_VOCABULARY_CONSUMER_GUIDANCE_REQUIRED, {
      currentVersion: contract.version,
      currentFingerprint,
      knownFingerprint,
      suggestedAction: 'add compatibility guidance for both UI and runtime consumers'
    });
  }

  if (knownFingerprint && currentFingerprint !== knownFingerprint) {
    throw rolloutRequired(contract.version, currentFingerprint, knownFingerprint, 'bump vocabulary version');
  }

  if (knownFingerprint && currentRelease.stateFingerprint !== knownFingerprint) {
    throw rolloutRequired(
      contract.version,
      currentFingerprint,
      knownFingerprint,
      'restore locked release fingerprint or bump vocabulary version'
    );
  }

  if (!knownFingerprint) {
    if (!currentRelease.previousVersion) {
      throw rolloutRequired(
        contract.version,
        currentFingerprint,
        undefined,
        'declare previousVersion and compatibility rollout for this new version'
      );
    }
    const previousKnown = LOCKED_FINGERPRINT_BY_VERSION[currentRelease.previousVersion];
    if (!previousKnown) {
      throw rolloutRequired(
        contract.version,
        currentFingerprint,
        undefined,
        'anchor rollout to a known previous version before introducing new states'
      );
    }
  }

  if (currentRelease.stateFingerprint !== currentFingerprint) {
    throw rolloutRequired(
      contract.version,
      currentFingerprint,
      knownFingerprint,
      'update release metadata to match current state semantics'
    );
  }
}

function rolloutRequired(
  currentVersion: string,
  currentFingerprint: string,
  knownFingerprint: string | undefined,
  actionPrefix: string
): AssistantOutcomeVocabularyGovernanceError {
  return new AssistantOutcomeVocabularyGovernanceError(ASSISTANT_OUTCOME_VOCABULARY_ROLLOUT_REQUIRED, {
    currentVersion,
    currentFingerprint,
    knownFingerprint,
    suggestedAction: `${actionPrefix}, append compatibility guidance, and publish governed release notes`
  });
}

export function fingerprintAssistantOutcomeVocabulary(states: readonly AssistantOutcomeStateDefinition[]): string {
  const serializedStates = states
    .map((state) => {
      const nextStates = state.allowedNextStates.join(',');
      return `${state.label}|${state.terminal ? '1' : '0'}|${state.semantics}|${nextStates}`;
    })
    .join('||');
  return fnv1aHex(serializedStates);
}

function freezeOutcomeStates(states: readonly AssistantOutcomeStateDefinition[]): readonly AssistantOutcomeStateDefinition[] {
  return Object.freeze(
    states.map((state) =>
      Object.freeze({
        ...state,
        allowedNextStates: Object.freeze([...state.allowedNextStates])
      })
    )
  );
}

function freezeReleases(releases: readonly AssistantOutcomeVocabularyRelease[]): readonly AssistantOutcomeVocabularyRelease[] {
  return Object.freeze(
    releases.map((release) =>
      Object.freeze({
        ...release,
        compatibilityGuidance: Object.freeze({
          ui: Object.freeze([...release.compatibilityGuidance.ui]),
          runtime: Object.freeze([...release.compatibilityGuidance.runtime])
        })
      })
    )
  );
}

if (CURRENT_STATE_FINGERPRINT !== LOCKED_FINGERPRINT_BY_VERSION[ASSISTANT_OUTCOME_VOCABULARY_VERSION]) {
  throw new Error(
    `assistant outcome vocabulary fingerprint mismatch for ${ASSISTANT_OUTCOME_VOCABULARY_VERSION}: expected ${
      LOCKED_FINGERPRINT_BY_VERSION[ASSISTANT_OUTCOME_VOCABULARY_VERSION]
    }, got ${CURRENT_STATE_FINGERPRINT}`
  );
}
