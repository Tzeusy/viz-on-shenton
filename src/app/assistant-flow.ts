import type { ApartmentDocument } from '../domain/apartment-document';
import {
  APARTMENT_COMMAND_VALIDATION_CODES,
  validateApartmentCommand,
  type ApartmentCommand
} from '../domain/apartment-commands';
import type { ApartmentSelectionContext } from '../scene/build-scene';

export type AssistantIntentClass =
  | 'supported_deterministic_edit'
  | 'supported_ambiguous_edit'
  | 'supported_but_unsafe_without_review'
  | 'unsupported_v1_request'
  | 'invalid_request_shape';

export type AssistantRoute =
  | 'ask_clarification'
  | 'present_alternatives'
  | 'route_to_review'
  | 'route_to_validation'
  | 'reject_request';

export type AssistantOutcomeState = 'clarified' | 'staged' | 'review_required' | 'applied' | 'rejected';

export interface AssistantCandidatePlan {
  optionLabel: string;
  command: ApartmentCommand;
  rationale: string;
}

export interface ResolveAssistantTurnInput {
  utterance: string;
  document: ApartmentDocument;
  selectionContext: ApartmentSelectionContext;
  hasStagedPreview: boolean;
  pendingCandidatePlans: AssistantCandidatePlan[];
}

export interface AssistantTurnDecision {
  intentClass: AssistantIntentClass;
  route: AssistantRoute;
  outcomeState: AssistantOutcomeState;
  responseSummary: string;
  reasonCode?: string;
  command?: ApartmentCommand;
  candidatePlans?: AssistantCandidatePlan[];
  requestApprovalApply?: boolean;
  autoApply?: boolean;
}

const COLOR_BY_TOKEN: Record<string, string> = {
  blue: '#1d4ed8',
  navy: '#1e3a8a',
  green: '#16a34a',
  white: '#f8fafc',
  gray: '#64748b',
  grey: '#64748b',
  orange: '#ea580c'
};

export function resolveAssistantTurn(input: ResolveAssistantTurnInput): AssistantTurnDecision {
  const utterance = input.utterance.trim();
  const normalized = normalize(utterance);

  if (!utterance) {
    return reject('invalid.empty_request', 'Share one edit request, for example: "make that sofa blue".');
  }

  const selectedOption = resolveOptionSelection(normalized, input.pendingCandidatePlans);
  if (selectedOption) {
    return {
      intentClass: 'supported_but_unsafe_without_review',
      route: 'route_to_review',
      outcomeState: 'staged',
      command: selectedOption.command,
      responseSummary: `${selectedOption.optionLabel} staged for review. Approve to apply or ask for another option.`
    };
  }

  if (isApprovalRequest(normalized)) {
    if (!input.hasStagedPreview) {
      return reject(
        'approval.preview_missing',
        'There is no staged preview to approve. Ask for an edit first, then approve.'
      );
    }
    return {
      intentClass: 'supported_deterministic_edit',
      route: 'route_to_validation',
      outcomeState: 'applied',
      requestApprovalApply: true,
      responseSummary: 'Applied the staged preview to committed state.'
    };
  }

  if (isUnsupportedStructuralRequest(normalized)) {
    return reject(
      'unsupported.structural_change',
      'Structural wall or shell edits are out of scope in v1. Try furniture placement, move, recolor, replace, or remove.'
    );
  }

  const recolor = resolveRecolorRequest(normalized, input);
  if (recolor) {
    return recolor;
  }

  const addSofa = resolveAddSofaRequest(normalized, input);
  if (addSofa) {
    return addSofa;
  }

  if (isAddTableAmbiguous(normalized)) {
    return {
      intentClass: 'supported_ambiguous_edit',
      route: 'ask_clarification',
      outcomeState: 'clarified',
      responseSummary: 'Which spot should I use for the table: near the sofa, near the window, or centered in the living area?'
    };
  }

  return reject(
    'unsupported.intent_family',
    'I can help with add, move, rotate, recolor, replace, or remove edits on supported furniture in this apartment.'
  );
}

function resolveRecolorRequest(normalized: string, input: ResolveAssistantTurnInput): AssistantTurnDecision | null {
  if (!/(make|paint|recolor|color)\b/.test(normalized)) {
    return null;
  }

  const colorHex = findColorHex(normalized);
  if (!colorHex) {
    return {
      intentClass: 'supported_ambiguous_edit',
      route: 'ask_clarification',
      outcomeState: 'clarified',
      responseSummary: 'Which color should I apply?'
    };
  }

  const selectedEntityId = input.selectionContext.selectedEntityId;
  if (!selectedEntityId) {
    return {
      intentClass: 'supported_ambiguous_edit',
      route: 'ask_clarification',
      outcomeState: 'clarified',
      responseSummary: 'Which selected item should I recolor? Select one target and try again.'
    };
  }

  const command: ApartmentCommand = {
    type: 'update_entity_material',
    entityId: selectedEntityId,
    materialOverrides: [{ slot: 'upholstery', colorHex }]
  };

  const validation = validateApartmentCommand(input.document, command);
  if (!validation.ok) {
    return rejectFromValidation(validation.errors[0]);
  }

  return {
    intentClass: 'supported_deterministic_edit',
    route: 'route_to_validation',
    outcomeState: 'applied',
    command: validation.command,
    autoApply: true,
    responseSummary: `Applied ${colorHex} upholstery on ${selectedEntityId}.`
  };
}

function resolveAddSofaRequest(normalized: string, input: ResolveAssistantTurnInput): AssistantTurnDecision | null {
  if (!/(add|put|place)\b/.test(normalized) || !/\bsofa\b/.test(normalized)) {
    return null;
  }

  const anchorSpaceId = input.selectionContext.selectedAnchorSpaceId ?? 'space-living-dining';
  const nextSuffix = input.document.entities.length + 1;
  const candidates = ([
    {
      optionLabel: 'Option 1',
      command: {
        type: 'add_entity',
        entity: {
          id: `entity-sofa-${nextSuffix}`,
          kind: 'furniture',
          assetId: 'asset-sofa-2seat',
          anchorSpaceId,
          positionM: { x: 3.06, z: 0.59 },
          rotationDeg: 0,
          materialOverrides: []
        }
      },
      rationale: 'Faces the living area near the main circulation path.'
    },
    {
      optionLabel: 'Option 2',
      command: {
        type: 'add_entity',
        entity: {
          id: `entity-sofa-${nextSuffix + 1}`,
          kind: 'furniture',
          assetId: 'asset-sofa-2seat',
          anchorSpaceId,
          positionM: { x: 2.25, z: 0.42 },
          rotationDeg: 90,
          materialOverrides: []
        }
      },
      rationale: 'Rotated to open a clearer path to nearby openings.'
    }
  ] satisfies AssistantCandidatePlan[]).filter((candidate) => validateApartmentCommand(input.document, candidate.command).ok);

  if (candidates.length === 0) {
    return reject('validation.no_safe_candidates', 'No safe sofa placement was found for the current constraints.');
  }

  if (candidates.length === 1) {
    return {
      intentClass: 'supported_but_unsafe_without_review',
      route: 'route_to_review',
      outcomeState: 'review_required',
      command: candidates[0].command,
      responseSummary: `${candidates[0].optionLabel} prepared. Review then approve to commit.`
    };
  }

  const summary = `${candidates[0].optionLabel}: ${candidates[0].rationale} ${candidates[1].optionLabel}: ${candidates[1].rationale} Reply with "option 1" or "option 2".`;
  return {
    intentClass: 'supported_ambiguous_edit',
    route: 'present_alternatives',
    outcomeState: 'review_required',
    candidatePlans: candidates,
    responseSummary: summary
  };
}

function resolveOptionSelection(
  normalized: string,
  pendingCandidatePlans: AssistantCandidatePlan[]
): AssistantCandidatePlan | null {
  if (pendingCandidatePlans.length === 0) return null;
  const matchedOption = normalized.match(/\boption\s*(\d+)\b/);
  if (!matchedOption) return null;
  const index = Number(matchedOption[1]) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= pendingCandidatePlans.length) {
    return null;
  }
  return pendingCandidatePlans[index] ?? null;
}

function rejectFromValidation(error: { code: string; summary: string }): AssistantTurnDecision {
  if (error.code === APARTMENT_COMMAND_VALIDATION_CODES.unknownEntity) {
    return reject('clarification.target_missing', 'I cannot resolve that target from the current selection. Select the target and retry.');
  }
  return reject(`validation.${error.code}`, `I could not stage this edit safely: ${error.summary}`);
}

function reject(reasonCode: string, summary: string): AssistantTurnDecision {
  return {
    intentClass: reasonCode.startsWith('unsupported') ? 'unsupported_v1_request' : 'invalid_request_shape',
    route: 'reject_request',
    outcomeState: 'rejected',
    reasonCode,
    responseSummary: summary
  };
}

function isUnsupportedStructuralRequest(normalized: string): boolean {
  return /(wall|structural|plumbing|shell)/.test(normalized);
}

function isApprovalRequest(normalized: string): boolean {
  return /\b(approve|approved|apply|confirm|go ahead|yes)\b/.test(normalized);
}

function isAddTableAmbiguous(normalized: string): boolean {
  return /(add|put|place)\b/.test(normalized) && /\btable\b/.test(normalized);
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findColorHex(normalized: string): string | undefined {
  const explicitHex = normalized.match(/#([0-9a-f]{6})\b/);
  if (explicitHex) {
    return `#${explicitHex[1]}`;
  }

  for (const [token, colorHex] of Object.entries(COLOR_BY_TOKEN)) {
    const escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tokenRegex = new RegExp(`\\b${escapedToken}\\b`);
    if (tokenRegex.test(normalized)) {
      return colorHex;
    }
  }

  return undefined;
}
