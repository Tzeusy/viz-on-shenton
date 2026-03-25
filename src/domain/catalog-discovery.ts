import type { ApartmentDocument, AssetDefinition, CatalogLifecycleStatus, MaterialDefinition } from './apartment-document';

export interface CatalogDiscoverySelectionContext {
  selectedEntityId?: string | null;
  selectedAnchorSpaceId?: string | null;
  selectedAssetId?: string | null;
}

export interface CatalogDiscoveryContext {
  catalogRevision: string;
  selection: {
    selectedEntityId: string | null;
    selectedAnchorSpaceId: string | null;
    selectedAssetId: string | null;
  };
  assets: AssetDefinition[];
  materials: MaterialDefinition[];
  assetUsageRecencyById: Record<string, number>;
  materialUsageRecencyById: Record<string, number>;
}

type CatalogDiscoveryInputContext = CatalogDiscoverySelectionContext | CatalogDiscoveryContext;

interface CatalogQueryBase {
  text?: string;
  styleTags?: readonly string[];
  limit?: number;
  lifecycle?: readonly CatalogLifecycleStatus[];
}

export interface AssetCatalogQuery extends CatalogQueryBase {
  target: 'asset';
  anchorSpaceId?: string;
  categories?: readonly string[];
  maxWidthM?: number;
  maxDepthM?: number;
}

export interface MaterialCatalogQuery extends CatalogQueryBase {
  target: 'material';
  slot?: string;
  compatibleAssetId?: string;
  family?: string;
  colorDescriptors?: readonly string[];
}

export type CatalogDiscoveryQuery = AssetCatalogQuery | MaterialCatalogQuery;

export interface CatalogSuggestion {
  suggestionId: string;
  target: CatalogDiscoveryQuery['target'];
  catalogId: string;
  label: string;
  summary: string;
}

interface RankedSuggestion extends CatalogSuggestion {
  score: number;
  recency: number;
}

export function buildCatalogDiscoveryContext(
  document: ApartmentDocument,
  selection: CatalogDiscoverySelectionContext = {}
): CatalogDiscoveryContext {
  const selectedEntity = selection.selectedEntityId
    ? document.entities.find((entity) => entity.id === selection.selectedEntityId) ?? null
    : null;

  const materials = collectMaterialCatalog(document);
  const usage = collectRecency(document);
  const revisions = [
    document.materialCatalog?.revision,
    ...(document.assetCatalog?.map((asset) => asset.lifecycle?.catalogRevision) ?? []),
    ...materials.map((material) => material.lifecycle?.catalogRevision)
  ].filter((value): value is string => typeof value === 'string' && value.length > 0);

  return {
    catalogRevision: revisions.sort()[revisions.length - 1] ?? `snapshot:${document.snapshot.snapshotId}`,
    selection: {
      selectedEntityId: selectedEntity?.id ?? selection.selectedEntityId ?? null,
      selectedAnchorSpaceId: selectedEntity?.anchorSpaceId ?? selection.selectedAnchorSpaceId ?? null,
      selectedAssetId: selectedEntity?.assetId ?? selection.selectedAssetId ?? null
    },
    assets: document.assetCatalog ? structuredClone(document.assetCatalog) : [],
    materials,
    assetUsageRecencyById: Object.fromEntries(usage.assetById),
    materialUsageRecencyById: Object.fromEntries(usage.materialById)
  };
}

export function queryCatalogSuggestions(context: CatalogDiscoveryContext, query: CatalogDiscoveryQuery): CatalogSuggestion[] {
  const recency = {
    assetById: new Map(Object.entries(context.assetUsageRecencyById)),
    materialById: new Map(Object.entries(context.materialUsageRecencyById))
  };
  const ranked = query.target === 'asset'
    ? queryAssets(context, query, recency.assetById)
    : queryMaterials(context, query, recency.materialById);

  return ranked.map(({ score: _score, recency: _recency, ...rest }) => rest);
}

export function queryCatalogSuggestionsForRuntime(
  document: ApartmentDocument,
  query: CatalogDiscoveryQuery,
  selectionOrContext?: CatalogDiscoveryInputContext
): CatalogSuggestion[] {
  return queryCatalogSuggestions(resolveDiscoveryContext(document, selectionOrContext), query);
}

export function queryCatalogSuggestionsForPlanner(
  document: ApartmentDocument,
  query: CatalogDiscoveryQuery,
  selectionOrContext?: CatalogDiscoveryInputContext
): CatalogSuggestion[] {
  return queryCatalogSuggestions(resolveDiscoveryContext(document, selectionOrContext), query);
}

function resolveDiscoveryContext(
  document: ApartmentDocument,
  selectionOrContext?: CatalogDiscoveryInputContext
): CatalogDiscoveryContext {
  if (isCatalogDiscoveryContext(selectionOrContext)) {
    return selectionOrContext;
  }
  return buildCatalogDiscoveryContext(document, selectionOrContext);
}

function isCatalogDiscoveryContext(value: unknown): value is CatalogDiscoveryContext {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<CatalogDiscoveryContext>;
  return (
    typeof candidate.catalogRevision === 'string' &&
    Array.isArray(candidate.assets) &&
    Array.isArray(candidate.materials) &&
    typeof candidate.selection === 'object' &&
    candidate.selection !== null &&
    typeof candidate.assetUsageRecencyById === 'object' &&
    candidate.assetUsageRecencyById !== null &&
    typeof candidate.materialUsageRecencyById === 'object' &&
    candidate.materialUsageRecencyById !== null
  );
}

function queryAssets(
  context: CatalogDiscoveryContext,
  query: AssetCatalogQuery,
  assetRecency: Map<string, number>
): RankedSuggestion[] {
  return rankSuggestions(
    context.assets
      .filter((asset) => statusAllowed(asset.lifecycle?.status ?? asset.status, query.lifecycle))
      .filter((asset) => assetMatchesFacets(asset, query))
      .map((asset) => {
        const metadataScore = scoreAsset(asset, query);
        return {
          suggestionId: `asset:${asset.id}`,
          target: 'asset' as const,
          catalogId: asset.id,
          label: asset.name,
          summary: `${asset.kind} • ${asset.widthM.toFixed(2)}m × ${asset.depthM.toFixed(2)}m`,
          score: metadataScore,
          recency: assetRecency.get(asset.id) ?? 0
        };
      }),
    query.limit
  );
}

function queryMaterials(
  context: CatalogDiscoveryContext,
  query: MaterialCatalogQuery,
  materialRecency: Map<string, number>
): RankedSuggestion[] {
  const effectiveAssetId = query.compatibleAssetId ?? context.selection.selectedAssetId ?? undefined;
  const effectiveAsset = effectiveAssetId
    ? context.assets.find((asset) => asset.id === effectiveAssetId) ?? null
    : null;

  return rankSuggestions(
    context.materials
      .filter((material) => statusAllowed(material.lifecycle?.status ?? material.status, query.lifecycle))
      .filter((material) => materialMatchesFacets(material, query, effectiveAsset))
      .map((material) => {
        const metadataScore = scoreMaterial(material, query, effectiveAsset);
        const descriptor = material.discovery?.colorDescriptors?.[0] ?? material.discovery?.colorTags?.[0] ?? material.family;
        return {
          suggestionId: `material:${material.id}`,
          target: 'material' as const,
          catalogId: material.id,
          label: material.displayName ?? material.id,
          summary: `${descriptor} • ${material.family ?? 'unspecified family'}`,
          score: metadataScore,
          recency: materialRecency.get(material.id) ?? 0
        };
      }),
    query.limit
  );
}

function rankSuggestions(suggestions: RankedSuggestion[], limit?: number): RankedSuggestion[] {
  const sorted = suggestions.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.recency !== b.recency) return b.recency - a.recency;
    if (a.catalogId < b.catalogId) return -1;
    if (a.catalogId > b.catalogId) return 1;
    return 0;
  });
  if (typeof limit === 'number') {
    return sorted.slice(0, Math.max(0, limit));
  }
  return sorted;
}

function statusAllowed(
  status: CatalogLifecycleStatus | undefined,
  allowed: readonly CatalogLifecycleStatus[] | undefined
): boolean {
  const effectiveStatus = status ?? 'approved';
  const allowlist = allowed ?? ['approved'];
  return allowlist.includes(effectiveStatus);
}

function assetMatchesFacets(asset: AssetDefinition, query: AssetCatalogQuery): boolean {
  if (!textMatches(query.text, buildAssetSearchText(asset))) {
    return false;
  }

  if (
    query.anchorSpaceId &&
    !asset.discovery?.roomFitSpaceIds?.includes(query.anchorSpaceId) &&
    !asset.discovery?.roomFit?.includes(query.anchorSpaceId)
  ) {
    return false;
  }

  if (query.categories && !includesAll(asset.discovery?.categories, query.categories)) {
    return false;
  }

  if (query.styleTags && !includesAll(asset.discovery?.styleTags, query.styleTags)) {
    return false;
  }

  if (typeof query.maxWidthM === 'number' && asset.widthM > query.maxWidthM) {
    return false;
  }

  if (typeof query.maxDepthM === 'number' && asset.depthM > query.maxDepthM) {
    return false;
  }

  return true;
}

function materialMatchesFacets(
  material: MaterialDefinition,
  query: MaterialCatalogQuery,
  effectiveAsset: AssetDefinition | null
): boolean {
  if (!textMatches(query.text, buildMaterialSearchText(material))) {
    return false;
  }

  if (query.family && material.family !== query.family) {
    return false;
  }

  if (query.slot && !material.compatibleSlots?.includes(query.slot)) {
    return false;
  }

  if (query.styleTags && !includesAll(material.discovery?.styleTags, query.styleTags)) {
    return false;
  }

  if (
    query.colorDescriptors &&
    !includesAll(material.discovery?.colorDescriptors ?? material.discovery?.colorTags, query.colorDescriptors)
  ) {
    return false;
  }

  if (effectiveAsset && material.compatibleAssetKinds && !material.compatibleAssetKinds.includes(effectiveAsset.kind)) {
    return false;
  }

  return true;
}

function scoreAsset(asset: AssetDefinition, query: AssetCatalogQuery): number {
  let score = textScore(query.text, buildAssetSearchText(asset));

  if (query.anchorSpaceId && (asset.discovery?.roomFitSpaceIds?.includes(query.anchorSpaceId) || asset.discovery?.roomFit?.includes(query.anchorSpaceId))) {
    score += 20;
  }

  if (query.categories) {
    score += countMatches(asset.discovery?.categories, query.categories) * 8;
  }

  if (query.styleTags) {
    score += countMatches(asset.discovery?.styleTags, query.styleTags) * 6;
  }

  if (typeof query.maxWidthM === 'number') {
    score += Math.max(0, Math.floor((query.maxWidthM - asset.widthM) * 10));
  }

  if (typeof query.maxDepthM === 'number') {
    score += Math.max(0, Math.floor((query.maxDepthM - asset.depthM) * 10));
  }

  return score;
}

function scoreMaterial(material: MaterialDefinition, query: MaterialCatalogQuery, effectiveAsset: AssetDefinition | null): number {
  let score = textScore(query.text, buildMaterialSearchText(material));

  if (query.family && material.family === query.family) {
    score += 12;
  }

  if (query.slot && material.compatibleSlots?.includes(query.slot)) {
    score += 10;
  }

  if (query.styleTags) {
    score += countMatches(material.discovery?.styleTags, query.styleTags) * 6;
  }

  if (query.colorDescriptors) {
    score += countMatches(material.discovery?.colorDescriptors ?? material.discovery?.colorTags, query.colorDescriptors) * 8;
  }

  if (effectiveAsset && material.compatibleAssetKinds?.includes(effectiveAsset.kind)) {
    score += 8;
  }

  return score;
}

function collectMaterialCatalog(document: ApartmentDocument): MaterialDefinition[] {
  if (!document.materialCatalog) {
    return [];
  }

  return [...document.materialCatalog.entries].map((entry) => structuredClone(entry));
}

function collectRecency(document: ApartmentDocument): {
  assetById: Map<string, number>;
  materialById: Map<string, number>;
} {
  const assetById = new Map<string, number>();
  const materialById = new Map<string, number>();
  let tick = 0;

  const markAsset = (assetId: unknown) => {
    if (typeof assetId !== 'string' || assetId.length === 0) return;
    tick += 1;
    assetById.set(assetId, tick);
  };

  const markMaterial = (materialId: unknown) => {
    if (typeof materialId !== 'string' || materialId.length === 0) return;
    tick += 1;
    materialById.set(materialId, tick);
  };

  const markMaterialOverrides = (overrides: unknown) => {
    if (!Array.isArray(overrides)) return;
    for (const override of overrides) {
      if (!override || typeof override !== 'object') continue;
      markMaterial((override as { materialId?: unknown }).materialId);
    }
  };

  for (const entry of document.history ?? []) {
    if (entry.outcome.status !== 'accepted') continue;
    const command = entry.command as { type?: unknown; [key: string]: unknown };
    if (command.type === 'add_entity' && command.entity && typeof command.entity === 'object') {
      const entity = command.entity as { assetId?: unknown; materialOverrides?: unknown };
      markAsset(entity.assetId);
      markMaterialOverrides(entity.materialOverrides);
    }
    if (command.type === 'update_entity_material') {
      markMaterialOverrides(command.materialOverrides);
    }
  }

  for (const entity of document.entities) {
    markAsset(entity.assetId);
    for (const override of entity.materialOverrides) {
      if (override.materialId) {
        markMaterial(override.materialId);
      }
    }
  }

  for (const surface of document.surfaces) {
    for (const slotState of surface.finishState) {
      if (slotState.materialId) {
        tick += 1;
        materialById.set(slotState.materialId, tick);
      }
    }
  }

  return { assetById, materialById };
}

function buildAssetSearchText(asset: AssetDefinition): string {
  return [
    asset.id,
    asset.name,
    ...(asset.discovery?.aliases ?? []),
    ...(asset.discovery?.styleTags ?? []),
    ...(asset.discovery?.categories ?? []),
    ...(asset.discovery?.roomFitSpaceIds ?? []),
    ...(asset.discovery?.roomFit ?? [])
  ]
    .join(' ')
    .toLowerCase();
}

function buildMaterialSearchText(material: MaterialDefinition): string {
  return [
    material.id,
    material.displayName,
    material.family,
    ...(material.discovery?.aliases ?? []),
    ...(material.discovery?.styleTags ?? []),
    ...(material.discovery?.colorDescriptors ?? []),
    ...(material.discovery?.colorTags ?? []),
    ...(material.discovery?.textureDescriptors ?? [])
  ]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(' ')
    .toLowerCase();
}

function textMatches(text: string | undefined, haystack: string): boolean {
  if (!text) return true;
  const tokens = tokenize(text);
  return tokens.every((token) => haystack.includes(token));
}

function textScore(text: string | undefined, haystack: string): number {
  if (!text) return 0;
  let score = 0;
  for (const token of tokenize(text)) {
    if (haystack.includes(token)) {
      score += 4;
    }
  }
  return score;
}

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/g)
    .filter((part) => part.length > 0);
}

function includesAll(values: string[] | undefined, required: readonly string[]): boolean {
  if (!values) return false;
  const valueSet = new Set(values.map((value) => value.toLowerCase()));
  return required.every((item) => valueSet.has(item.toLowerCase()));
}

function countMatches(values: string[] | undefined, expected: readonly string[]): number {
  if (!values) return 0;
  const valueSet = new Set(values.map((value) => value.toLowerCase()));
  return expected.filter((item) => valueSet.has(item.toLowerCase())).length;
}
