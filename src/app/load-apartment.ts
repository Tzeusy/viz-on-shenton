import type { ApartmentDocument } from '../domain/apartment-document';
import { resolveApartmentDocument } from '../domain/apartment-document';

export async function loadApartmentDocument(url: string): Promise<ApartmentDocument> {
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
  return resolution.document;
}
