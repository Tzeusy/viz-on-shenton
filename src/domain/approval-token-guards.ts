import { applyApartmentCommand, type ApartmentCommand } from './apartment-commands';
import type { ApartmentDocument } from './apartment-document';

export type ApprovalTokenFailureReason = 'stale_revision' | 'token_expired' | 'token_consumed' | 'token_mismatch';
export type ApprovalApplyFailureReason = ApprovalTokenFailureReason | 'token_required' | 'command_invalid';
export type ReapprovalFailureReason = Extract<ApprovalTokenFailureReason, 'stale_revision' | 'token_consumed'>;

export interface ApprovalTokenBinding {
  reviewId: string;
  planId: string;
  planVersion: number;
  baseDocumentRevision: string;
}

export interface ApprovalToken extends ApprovalTokenBinding {
  tokenId: string;
  issuedAtMs: number;
  expiresAtMs: number;
}

export interface ReapprovalRequirement {
  failedReason: ReapprovalFailureReason;
  failedToken: ApprovalToken;
}

export interface ApprovalTokenIssueInput extends ApprovalTokenBinding {
  tokenId: string;
  issuedAtMs: number;
  ttlMs: number;
}

export interface ApprovalTokenConsumptionStore {
  consume(tokenId: string): boolean;
}

export class InMemoryApprovalTokenConsumptionStore implements ApprovalTokenConsumptionStore {
  private readonly consumedTokenIds = new Set<string>();

  consume(tokenId: string): boolean {
    if (this.consumedTokenIds.has(tokenId)) {
      return false;
    }
    this.consumedTokenIds.add(tokenId);
    return true;
  }
}

export interface ValidateApprovalTokenInput {
  token: ApprovalToken;
  expectedBinding: ApprovalTokenBinding;
  currentCommittedRevision: string;
  nowMs: number;
  consumptionStore: ApprovalTokenConsumptionStore;
}

export interface CheckApprovalTokenInput {
  token: ApprovalToken;
  expectedBinding: ApprovalTokenBinding;
  currentCommittedRevision: string;
  nowMs: number;
}

export type ValidateApprovalTokenResult =
  | {
      ok: true;
    }
  | {
      ok: false;
      reason: ApprovalTokenFailureReason;
      message: string;
    };

export type ApprovalTokenFailureResult = Extract<ValidateApprovalTokenResult, { ok: false }>;

export interface ApplyApprovedCommandInput {
  document: ApartmentDocument;
  command: ApartmentCommand;
  token?: ApprovalToken;
  expectedBinding: ApprovalTokenBinding;
  currentCommittedRevision: string;
  nowMs: number;
  consumptionStore: ApprovalTokenConsumptionStore;
  reapprovalRequirement?: ReapprovalRequirement;
}

export type ApplyApprovedCommandResult =
  | {
      ok: true;
      document: ApartmentDocument;
    }
  | {
      ok: false;
      reason: ApprovalApplyFailureReason;
      message: string;
    };

export function createReapprovalRequirement(input: ReapprovalRequirement): ReapprovalRequirement {
  return {
    failedReason: input.failedReason,
    failedToken: structuredClone(input.failedToken)
  };
}

export function getApprovalFailureMessage(reason: ApprovalApplyFailureReason): string {
  switch (reason) {
    case 'token_required':
      return 'Approval token is required. Re-preview the current plan and request approval before applying.';
    case 'token_mismatch':
      return 'Approval token does not match the current review artifact binding. Re-preview the current plan and request a new approval token.';
    case 'stale_revision':
      return 'Approval token is stale because committed revision changed. Re-preview to regenerate the review artifact and request a newly issued approval token.';
    case 'token_expired':
      return 'Approval token has expired. Re-preview the current plan and request a new approval token.';
    case 'token_consumed':
      return 'Approval token has already been consumed. Re-preview the current plan and request a newly issued approval token.';
    case 'command_invalid':
      return 'Approved command is no longer valid for the current apartment state. Re-preview and request approval again.';
    default: {
      const exhaustive: never = reason;
      throw new Error(`Unknown approval failure reason: ${String(exhaustive)}`);
    }
  }
}

export function issueApprovalToken(input: ApprovalTokenIssueInput): ApprovalToken {
  if (!input.tokenId.trim()) {
    throw new Error('Approval token tokenId must be a non-empty string');
  }

  if (!Number.isFinite(input.issuedAtMs)) {
    throw new Error('Approval token issuedAtMs must be a finite number');
  }

  if (!Number.isFinite(input.ttlMs) || input.ttlMs <= 0) {
    throw new Error('Approval token ttlMs must be a positive finite number');
  }

  const expiresAtMs = input.issuedAtMs + input.ttlMs;
  if (!Number.isFinite(expiresAtMs)) {
    throw new Error('Approval token expiresAtMs must be a finite number');
  }

  return {
    tokenId: input.tokenId,
    reviewId: input.reviewId,
    planId: input.planId,
    planVersion: input.planVersion,
    baseDocumentRevision: input.baseDocumentRevision,
    issuedAtMs: input.issuedAtMs,
    expiresAtMs
  };
}

export function checkApprovalToken(input: CheckApprovalTokenInput): ValidateApprovalTokenResult {
  if (!isStructurallyValidToken(input.token) || !matchesBinding(input.token, input.expectedBinding)) {
    return failureWithGuidance('token_mismatch');
  }

  if (input.currentCommittedRevision !== input.token.baseDocumentRevision) {
    return failureWithGuidance('stale_revision');
  }

  if (input.nowMs >= input.token.expiresAtMs) {
    return failureWithGuidance('token_expired');
  }

  return { ok: true };
}

export function consumeAndValidateApprovalToken(input: ValidateApprovalTokenInput): ValidateApprovalTokenResult {
  const checked = checkApprovalToken(input);
  if (!checked.ok) {
    return checked;
  }

  if (!input.consumptionStore.consume(input.token.tokenId)) {
    return failureWithGuidance('token_consumed');
  }

  return { ok: true };
}

export function validateApprovalToken(input: ValidateApprovalTokenInput): ValidateApprovalTokenResult {
  return consumeAndValidateApprovalToken(input);
}

export function applyApprovedApartmentCommand(input: ApplyApprovedCommandInput): ApplyApprovedCommandResult {
  if (!input.token) {
    return failureWithGuidance('token_required');
  }

  const reapprovalFailure = validateReapprovalRequirement(
    input.reapprovalRequirement,
    input.token,
    input.expectedBinding
  );
  if (reapprovalFailure) {
    return reapprovalFailure;
  }

  const validation = checkApprovalToken({
    token: input.token,
    expectedBinding: input.expectedBinding,
    currentCommittedRevision: input.currentCommittedRevision,
    nowMs: input.nowMs
  });

  if (!validation.ok) {
    return validation;
  }

  let nextDocument: ApartmentDocument;
  try {
    nextDocument = applyApartmentCommand(input.document, input.command);
  } catch {
    return failureWithGuidance('command_invalid');
  }

  if (!input.consumptionStore.consume(input.token.tokenId)) {
    return failureWithGuidance('token_consumed');
  }

  return {
    ok: true,
    document: nextDocument
  };
}

function matchesBinding(token: ApprovalToken, expectedBinding: ApprovalTokenBinding): boolean {
  return (
    token.reviewId === expectedBinding.reviewId &&
    token.planId === expectedBinding.planId &&
    token.planVersion === expectedBinding.planVersion &&
    token.baseDocumentRevision === expectedBinding.baseDocumentRevision
  );
}

function isStructurallyValidToken(token: ApprovalToken): boolean {
  return (
    typeof token.tokenId === 'string' &&
    token.tokenId.trim().length > 0 &&
    Number.isFinite(token.issuedAtMs) &&
    Number.isFinite(token.expiresAtMs)
  );
}

function validateReapprovalRequirement(
  requirement: ReapprovalRequirement | undefined,
  token: ApprovalToken,
  expectedBinding: ApprovalTokenBinding
): ApprovalTokenFailureResult | null {
  if (!requirement) {
    return null;
  }

  if (expectedBinding.reviewId !== requirement.failedToken.reviewId || expectedBinding.planId !== requirement.failedToken.planId) {
    return failureWithGuidance(
      'token_mismatch',
      'Re-approval must stay on the same review/plan lineage. Re-preview the current plan and request a new approval token.'
    );
  }

  if (expectedBinding.planVersion <= requirement.failedToken.planVersion) {
    return failureWithGuidance(
      'token_mismatch',
      'Re-approval requires a regenerated review artifact with a newer plan version. Re-preview to regenerate before applying.'
    );
  }

  if (
    requirement.failedReason === 'stale_revision' &&
    expectedBinding.baseDocumentRevision === requirement.failedToken.baseDocumentRevision
  ) {
    return failureWithGuidance(
      'stale_revision',
      'Stale approval recovery requires re-previewing against the latest committed revision and issuing a newly approved token.'
    );
  }

  if (token.tokenId === requirement.failedToken.tokenId) {
    return failureWithGuidance(
      'token_consumed',
      'Re-approval requires a newly issued approval token. Reusing a prior token id is not allowed.'
    );
  }

  return null;
}

function failureWithGuidance<R extends ApprovalApplyFailureReason>(
  reason: R,
  message: string = getApprovalFailureMessage(reason)
): {
  ok: false;
  reason: R;
  message: string;
} {
  return {
    ok: false,
    reason,
    message
  };
}
