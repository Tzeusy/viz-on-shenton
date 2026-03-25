import { applyApartmentCommand, type ApartmentCommand } from './apartment-commands';
import type { ApartmentDocument } from './apartment-document';

export type ApprovalTokenFailureReason = 'stale_revision' | 'token_expired' | 'token_consumed' | 'token_mismatch';
export type ApprovalApplyFailureReason = ApprovalTokenFailureReason | 'token_required' | 'command_invalid';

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
    };

export interface ApplyApprovedCommandInput {
  document: ApartmentDocument;
  command: ApartmentCommand;
  token?: ApprovalToken;
  expectedBinding: ApprovalTokenBinding;
  currentCommittedRevision: string;
  nowMs: number;
  consumptionStore: ApprovalTokenConsumptionStore;
}

export type ApplyApprovedCommandResult =
  | {
      ok: true;
      document: ApartmentDocument;
    }
  | {
      ok: false;
      reason: ApprovalApplyFailureReason;
    };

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
    return { ok: false, reason: 'token_mismatch' };
  }

  if (input.currentCommittedRevision !== input.token.baseDocumentRevision) {
    return { ok: false, reason: 'stale_revision' };
  }

  if (input.nowMs >= input.token.expiresAtMs) {
    return { ok: false, reason: 'token_expired' };
  }

  return { ok: true };
}

export function consumeAndValidateApprovalToken(input: ValidateApprovalTokenInput): ValidateApprovalTokenResult {
  const checked = checkApprovalToken(input);
  if (!checked.ok) {
    return checked;
  }

  if (!input.consumptionStore.consume(input.token.tokenId)) {
    return { ok: false, reason: 'token_consumed' };
  }

  return { ok: true };
}

export function validateApprovalToken(input: ValidateApprovalTokenInput): ValidateApprovalTokenResult {
  return consumeAndValidateApprovalToken(input);
}

export function applyApprovedApartmentCommand(input: ApplyApprovedCommandInput): ApplyApprovedCommandResult {
  if (!input.token) {
    return { ok: false, reason: 'token_required' };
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
    return { ok: false, reason: 'command_invalid' };
  }

  if (!input.consumptionStore.consume(input.token.tokenId)) {
    return { ok: false, reason: 'token_consumed' };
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
