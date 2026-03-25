import type { ApartmentDocument, SurfaceKind } from '../domain/apartment-document';

export function findPrimarySurfaceByKind(
  document: ApartmentDocument,
  kind: SurfaceKind
): ApartmentDocument['surfaces'][number] | undefined {
  return document.surfaces.find((surface) => surface.kind === kind);
}
