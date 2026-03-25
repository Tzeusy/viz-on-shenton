export type PointPx = [number, number];

export type OpeningKind = 'entry' | 'balcony' | 'doorway' | 'window';
export type EntityKind = 'furniture';

export interface Opening {
  id: string;
  edgeIndex: number;
  startRatio: number;
  endRatio: number;
  kind: OpeningKind;
}

export interface Space {
  id: string;
  name: string;
  polygonPx: PointPx[];
}

export interface MaterialDefinition {
  id: string;
  baseColorTextureUri: string;
}

export interface Waypoint {
  id: string;
  name: string;
  pointPx: PointPx;
}

export interface AssetDefinition {
  id: string;
  kind: EntityKind;
  name: string;
  widthM: number;
  depthM: number;
  heightM: number;
}

export interface EntityMaterialOverride {
  slot: string;
  colorHex?: string;
  materialId?: string;
}

export interface ApartmentEntity {
  id: string;
  kind: EntityKind;
  assetId: string;
  anchorSpaceId: string;
  positionM: {
    x: number;
    z: number;
  };
  rotationDeg: number;
  materialOverrides: EntityMaterialOverride[];
}

export interface OpeningClearanceConstraint {
  id: string;
  type: 'opening_clearance';
  openingId: string;
  clearanceM: number;
}

export type ApartmentConstraint = OpeningClearanceConstraint;

export interface ApartmentHistoryEntry {
  command: { type: string; [key: string]: unknown };
  inverse: { type: string; [key: string]: unknown };
}

export interface ApartmentDocument {
  schemaVersion: string;
  apartmentId: string;
  metadata: {
    name: string;
    targetAreaM2: number;
    sourceFloorplanImageUri?: string;
  };
  shell: {
    wallHeightM: number;
    wallThicknessM: number;
    floorThicknessM: number;
    ceilingThicknessM: number;
    footprintPx: PointPx[];
    openings: Opening[];
  };
  spaces: Space[];
  surfaces: unknown[];
  entities: ApartmentEntity[];
  constraints: ApartmentConstraint[];
  materialCatalog?: {
    floor: MaterialDefinition;
    wall: MaterialDefinition;
    ceiling: MaterialDefinition;
  };
  assetCatalog?: AssetDefinition[];
  waypoints?: Waypoint[];
  history?: ApartmentHistoryEntry[];
}

export function validateApartmentDocument(document: unknown): ApartmentDocument {
  if (!document || typeof document !== 'object') {
    throw new Error('Apartment document must be an object');
  }

  const candidate = document as ApartmentDocument;

  if (!candidate.schemaVersion) throw new Error('schemaVersion is required');
  if (!candidate.apartmentId) throw new Error('apartmentId is required');
  if (!candidate.metadata?.name) throw new Error('metadata.name is required');
  if (typeof candidate.metadata?.targetAreaM2 !== 'number') {
    throw new Error('metadata.targetAreaM2 must be a number');
  }
  if (!Array.isArray(candidate.shell?.footprintPx) || candidate.shell.footprintPx.length < 3) {
    throw new Error('shell.footprintPx must contain at least 3 points');
  }
  if (!Array.isArray(candidate.shell?.openings)) throw new Error('shell.openings must be an array');
  if (!Array.isArray(candidate.spaces) || candidate.spaces.length === 0) {
    throw new Error('spaces must contain at least one item');
  }

  for (const opening of candidate.shell.openings) {
    if (!opening.id) throw new Error('opening.id is required');
    if (opening.startRatio >= opening.endRatio) {
      throw new Error(`opening ${opening.id} must have startRatio < endRatio`);
    }
  }

  for (const space of candidate.spaces) {
    if (!space.id) throw new Error('space.id is required');
    if (!space.name) throw new Error('space.name is required');
    if (!Array.isArray(space.polygonPx) || space.polygonPx.length < 3) {
      throw new Error(`space ${space.id} must contain at least 3 polygon points`);
    }
  }

  if (!Array.isArray(candidate.surfaces)) throw new Error('surfaces must be an array');
  if (!Array.isArray(candidate.entities)) throw new Error('entities must be an array');
  if (!Array.isArray(candidate.constraints)) throw new Error('constraints must be an array');

  if (candidate.materialCatalog) {
    if (!candidate.materialCatalog.floor?.baseColorTextureUri) {
      throw new Error('materialCatalog.floor.baseColorTextureUri is required');
    }
    if (!candidate.materialCatalog.wall?.baseColorTextureUri) {
      throw new Error('materialCatalog.wall.baseColorTextureUri is required');
    }
    if (!candidate.materialCatalog.ceiling?.baseColorTextureUri) {
      throw new Error('materialCatalog.ceiling.baseColorTextureUri is required');
    }
  }

  if (candidate.assetCatalog && !Array.isArray(candidate.assetCatalog)) {
    throw new Error('assetCatalog must be an array when provided');
  }

  if (candidate.waypoints && !Array.isArray(candidate.waypoints)) {
    throw new Error('waypoints must be an array when provided');
  }

  if (candidate.history && !Array.isArray(candidate.history)) {
    throw new Error('history must be an array when provided');
  }

  return candidate;
}
