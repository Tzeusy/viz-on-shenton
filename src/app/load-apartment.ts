import type { ApartmentDocument } from '../domain/apartment-document';
import { resolveApartmentDocument } from '../domain/apartment-document';
import {
  applyCatalogReplayGovernance,
  type CatalogReplayGovernanceDiagnostic,
  type CatalogReplayGovernanceOptions
} from './catalog-replay-governance';

export interface LoadApartmentOptions {
  catalogReplay?: CatalogReplayGovernanceOptions;
}

export class CatalogReplayLoadError extends Error {
  readonly code: 'CATALOG_REPLAY_UNRESOLVED' | 'CATALOG_REPLAY_REVIEW_REQUIRED';
  readonly diagnostics: CatalogReplayGovernanceDiagnostic[];

  constructor(
    code: 'CATALOG_REPLAY_UNRESOLVED' | 'CATALOG_REPLAY_REVIEW_REQUIRED',
    diagnostics: CatalogReplayGovernanceDiagnostic[],
    fallbackReason: string
  ) {
    const primaryReason = diagnostics[0]?.reason ?? fallbackReason;
    super(`Failed to load apartment document: ${code} (${primaryReason})`);
    this.name = 'CatalogReplayLoadError';
    this.code = code;
    this.diagnostics = diagnostics;
  }
}

export async function loadApartmentDocument(url: string, options: LoadApartmentOptions = {}): Promise<ApartmentDocument> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Failed to load apartment document: HTTP ${response.status}`);
  }

  const payload = (await response.json()) as unknown;
  const resolution = resolveApartmentDocument(payload);
  if (!resolution.document) {
    throw new Error(
      `Failed to load apartment document: ${resolution.outcome.decision} (${resolution.outcome.reason ?? 'unknown reason'})`
    );
  }

  if (!options.catalogReplay) {
    return resolution.document;
  }

  const governanceResult = applyCatalogReplayGovernance(resolution.document, options.catalogReplay);
  if (governanceResult.status === 'unresolved') {
    assertGovernanceDiagnostics(governanceResult.diagnostics, governanceResult.status);
    throw new CatalogReplayLoadError(
      'CATALOG_REPLAY_UNRESOLVED',
      governanceResult.diagnostics,
      'unknown replay resolution failure'
    );
  }

  if (governanceResult.status === 'requires_review') {
    assertGovernanceDiagnostics(governanceResult.diagnostics, governanceResult.status);
    throw new CatalogReplayLoadError(
      'CATALOG_REPLAY_REVIEW_REQUIRED',
      governanceResult.diagnostics,
      'reload review is required'
    );
  }

  return governanceResult.document;
}

function assertGovernanceDiagnostics(
  diagnostics: CatalogReplayGovernanceDiagnostic[],
  status: 'unresolved' | 'requires_review'
): void {
  if (diagnostics.length > 0) {
    return;
  }

  const reason =
    status === 'unresolved'
      ? 'Inconsistent catalog replay state; unresolved without diagnostics.'
      : 'Inconsistent catalog replay state; requires review without diagnostics.';
  throw new Error(`Failed to load apartment document: ${reason}`);
}
