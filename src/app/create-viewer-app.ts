import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ApartmentDocument, ApartmentEntity, SurfaceKind } from '../domain/apartment-document';
import { applyApartmentCommand, type ApartmentCommand } from '../domain/apartment-commands';
import {
  defaultCatalogPolicySnapshot,
  evaluatePlannerUiCatalogParity,
  type PlannerUiParityFailure
} from '../domain/planner-ui-catalog-parity';
import { buildApartmentScene, type ApartmentSelectionContext } from '../scene/build-scene';
import type { SceneTraceRecorder } from '../scene/trace-harness';
import { disconnectScene } from '../scene/scene-lifecycle';
import { renderHud, type HudState } from '../ui/hud';
import {
  applyStagedReviewPreview,
  clearReviewPreview,
  createReviewFlowState,
  redoCommittedReviewCommand,
  stageReviewPreview,
  undoCommittedReviewCommand
} from './review-flow';

const DEFAULT_CAMERA_POSITION = new THREE.Vector3(0, 5.4, 6.5);
const DEFAULT_CONTROL_TARGET = new THREE.Vector3(0, 0.6, 0);

export interface ViewerAppOptions {
  traceRecorder?: SceneTraceRecorder;
  captureTimingEvents?: boolean;
}

export type PreviewDerivationResult =
  | {
      status: 'success';
      command: ApartmentCommand;
      staleContext?: false;
    }
  | {
      status: 'error';
      errorMessage: string;
      staleContext?: boolean;
      parityFailure?: PlannerUiParityFailure;
    };

export function createViewerApp(
  root: HTMLElement,
  hud: HTMLElement,
  apartment: ApartmentDocument,
  options: ViewerAppOptions = {}
) {
  const traceRecorder = options.traceRecorder;
  let currentDocument = structuredClone(apartment) as ApartmentDocument;
  let selectedEntityId: string | undefined;
  let selectedSurfaceId: string | undefined;
  let reviewState = createReviewFlowState();
  let previewParityFailure: PlannerUiParityFailure | null = null;
  let currentScene = new THREE.Scene();
  let selectableObjects: THREE.Object3D[] = [];
  let selectionContext: ApartmentSelectionContext = {
    selectedEntityId: null,
    selectedSurfaceId: null,
    selectedSurfaceKind: null,
    selectedAnchorSpaceId: null,
    selectedAssetId: null,
    selectedTargetIdentity: null
  };

  const viewport = document.createElement('div');
  viewport.className = 'viewport';
  root.replaceChildren(viewport);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(viewport.clientWidth || window.innerWidth, viewport.clientHeight || window.innerHeight);
  renderer.shadowMap.enabled = true;
  viewport.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(
    55,
    (viewport.clientWidth || window.innerWidth) / (viewport.clientHeight || window.innerHeight),
    0.1,
    100
  );
  camera.position.copy(DEFAULT_CAMERA_POSITION);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(DEFAULT_CONTROL_TARGET);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2.05;
  controls.minDistance = 2;
  controls.maxDistance = 18;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function rebuildScene() {
    if (selectedEntityId && !currentDocument.entities.some((entity) => entity.id === selectedEntityId)) {
      recoverStaleTarget({
        message: `Selected target ${selectedEntityId} is no longer available. Re-select an object before staging another preview.`,
        staleEntityId: selectedEntityId
      });
    }
    if (selectedSurfaceId && !currentDocument.surfaces.some((surface) => surface.id === selectedSurfaceId)) {
      recoverStaleTarget({
        message: `Selected surface ${selectedSurfaceId} is no longer available. Re-select a surface before staging another preview.`,
        staleSurfaceId: selectedSurfaceId,
        reason: 'surface_target_missing'
      });
    }
    disconnectScene(currentScene);
    const built = buildApartmentScene(currentDocument, {
      selectedEntityId,
      selectedSurfaceId,
      previewCommand: reviewState.previewCommand
    });
    currentScene = built.scene;
    selectableObjects = built.selectableObjects;
    selectionContext = built.selectionContext;
    traceRecorder?.recordZonePublish('runtime.selection_context', selectionContext);
    if (reviewState.previewError) {
      traceRecorder?.recordZonePublish('runtime.preview_error', { message: reviewState.previewError });
    }
    renderHudState();
  }

  function renderHudState() {
    const selectedEntity = selectionContext.selectedEntityId
      ? currentDocument.entities.find((entity) => entity.id === selectionContext.selectedEntityId) ?? null
      : null;
    const selectedSurface = selectionContext.selectedSurfaceId
      ? currentDocument.surfaces.find((surface) => surface.id === selectionContext.selectedSurfaceId) ?? null
      : null;
    const previewLabel = reviewState.previewCommand ? describeCommand(reviewState.previewCommand, currentDocument) : null;
    const selectedTargetName = selectedEntity
      ? describeEntityTitle(currentDocument, selectedEntity)
      : selectedSurface
        ? `Surface ${formatSurfaceKind(selectedSurface.kind)}`
        : 'Nothing selected';
    const selectedTargetDetail = selectedEntity
      ? `${selectedEntity.id} in ${selectionContext.selectedAnchorSpaceId ?? 'unknown space'}`
      : selectedSurface
        ? `${selectedSurface.id}${selectedSurface.anchorSpaceId ? ` in ${selectedSurface.anchorSpaceId}` : ''}`
        : 'Click a furniture proxy or editable surface in the viewport to target future edits.';

    const hudState: HudState = {
      activeModeLabel: previewParityFailure ? 'Parity mismatch (non-commit)' : reviewState.previewCommand ? 'Preview staged' : 'Editor ready',
      selectedEntityName: selectedTargetName,
      selectedEntityDetail: selectedTargetDetail,
      previewTitle: previewParityFailure
        ? 'Parity mismatch (non-commit)'
        : reviewState.previewError
          ? 'Preview blocked'
          : previewLabel ?? 'No pending preview',
      previewDetail: reviewState.previewError ?? describePreviewDetail(reviewState.previewCommand, currentDocument),
      footnote: reviewState.previewCommand
        ? 'Preview objects are transient. Apply to commit through the deterministic command layer.'
        : previewParityFailure
          ? 'No changes were committed because planner/UI catalog policy parity failed for this request cycle.'
          : selectedSurface
            ? 'Surface target selected. Surface preview commands are not yet enabled in this runtime scaffold.'
          : reviewState.redoStack.length > 0
            ? 'Redo is available until a new commit diverges from the undone branch.'
          : 'Every runtime edit path is intended to flow through canonical document commands.'
    };

    renderHud(hud, currentDocument, hudState);

    bindHudAction('preview-edit', stagePreviewCommand);
    bindHudAction('apply-edit', applyPreviewCommand);
    bindHudAction('undo-last', undoLastCommand);
    bindHudAction('redo-last', redoLastCommand);
    bindHudAction('clear-selection', clearSelection);
    bindHudAction('recenter-camera', recenterCamera);
  }

  function recoverStaleTarget(input: { message: string; staleEntityId?: string; staleSurfaceId?: string; reason?: string }) {
    if (input.staleEntityId && selectedEntityId === input.staleEntityId) {
      selectedEntityId = undefined;
    }
    if (input.staleSurfaceId && selectedSurfaceId === input.staleSurfaceId) {
      selectedSurfaceId = undefined;
    }
    clearPreviewState();
    reviewState = { ...reviewState, previewError: input.message };
    traceRecorder?.recordZonePublish('runtime.stale_target_recovery', {
      reason: input.reason ?? 'target_identity_mismatch',
      staleEntityId: input.staleEntityId ?? null,
      staleSurfaceId: input.staleSurfaceId ?? null,
      message: input.message
    });
  }

  function bindHudAction(action: string, handler: () => void) {
    hud.querySelector<HTMLElement>(`[data-action="${action}"]`)?.addEventListener('click', handler);
  }

  function clearPreviewState() {
    reviewState = clearReviewPreview(reviewState);
    previewParityFailure = null;
  }

  function stagePreviewCommand() {
    traceRecorder?.recordInput('hud.preview-edit', {
      selectedEntityId: selectedEntityId ?? null,
      selectedSurfaceId: selectedSurfaceId ?? null
    });
    clearPreviewState();
    if (selectedSurfaceId && !selectedEntityId) {
      reviewState = stageReviewPreview(
        reviewState,
        currentDocument,
        undefined,
        'Surface target selected. Surface previews are not yet enabled in this runtime scaffold.'
      );
      rebuildScene();
      return;
    }
    const previewDerivation = derivePreviewForContext(currentDocument, selectedEntityId);
    if (previewDerivation.status === 'error') {
      reviewState = stageReviewPreview(reviewState, currentDocument, undefined, previewDerivation.errorMessage);
      if (previewDerivation.staleContext) {
        selectedEntityId = undefined;
      }
      if (previewDerivation.parityFailure) {
        previewParityFailure = previewDerivation.parityFailure;
        traceRecorder?.recordZonePublish('runtime.parity_mismatch', {
          reasonCode: previewDerivation.parityFailure.reasonCode,
          policyRevisionId: previewDerivation.parityFailure.policyRevisionId,
          nonCommit: previewDerivation.parityFailure.nonCommit
        });
      }
      rebuildScene();
      return;
    }
    reviewState = stageReviewPreview(reviewState, currentDocument, previewDerivation.command);
    rebuildScene();
  }

  function applyPreviewCommand() {
    const hadPreview = Boolean(reviewState.previewCommand);
    traceRecorder?.recordInput('hud.apply-edit', {
      hasPreviewCommand: hadPreview,
      hasParityFailure: Boolean(previewParityFailure),
      selectedEntityId: selectedEntityId ?? null,
      selectedSurfaceId: selectedSurfaceId ?? null
    });
    if (previewParityFailure) return;
    if (!hadPreview) return;
    const result = applyStagedReviewPreview(reviewState, currentDocument);
    reviewState = result.state;
    previewParityFailure = null;
    if (!result.committedCommand) {
      rebuildScene();
      return;
    }

    const before = currentDocument;
    currentDocument = result.document;
    traceRecorder?.recordMutation(result.committedCommand, before, currentDocument);
    selectedEntityId = extractAffectedEntityId(result.committedCommand) ?? selectedEntityId;
    selectedSurfaceId = undefined;
    rebuildScene();
  }

  function undoLastCommand() {
    traceRecorder?.recordInput('hud.undo-last');
    if (traceRecorder) {
      traceRecorder.recordZonePublish('runtime.trace_warning', {
        action: 'hud.undo-last',
        message: 'Undo is disabled while trace capture is active to preserve deterministic replay.'
      });
      return;
    }
    const result = undoCommittedReviewCommand(reviewState, currentDocument);
    if (!result.undone) return;
    currentDocument = result.document;
    reviewState = result.state;
    previewParityFailure = null;
    if (selectedEntityId && !currentDocument.entities.some((entity) => entity.id === selectedEntityId)) {
      selectedEntityId = undefined;
    }
    rebuildScene();
  }

  function redoLastCommand() {
    traceRecorder?.recordInput('hud.redo-last');
    if (traceRecorder) {
      traceRecorder.recordZonePublish('runtime.trace_warning', {
        action: 'hud.redo-last',
        message: 'Redo is disabled while trace capture is active to preserve deterministic replay.'
      });
      return;
    }

    const result = redoCommittedReviewCommand(reviewState, currentDocument);
    reviewState = result.state;
    previewParityFailure = null;
    if (!result.redoneCommand) {
      if (reviewState.previewError) {
        rebuildScene();
      }
      return;
    }

    currentDocument = result.document;
    selectedEntityId = extractAffectedEntityId(result.redoneCommand) ?? selectedEntityId;
    rebuildScene();
  }

  function clearSelection() {
    traceRecorder?.recordInput('hud.clear-selection');
    selectedEntityId = undefined;
    selectedSurfaceId = undefined;
    clearPreviewState();
    rebuildScene();
  }

  function recenterCamera() {
    traceRecorder?.recordInput('hud.recenter-camera', { selectedEntityId: selectedEntityId ?? null });
    const selectedEntity = selectedEntityId
      ? currentDocument.entities.find((entity) => entity.id === selectedEntityId) ?? null
      : null;
    const nextTarget = selectedEntity
      ? new THREE.Vector3(selectedEntity.positionM.x, 0.6, selectedEntity.positionM.z)
      : DEFAULT_CONTROL_TARGET;
    controls.target.copy(nextTarget);
    if (!selectedEntity) {
      camera.position.copy(DEFAULT_CAMERA_POSITION);
    }
    controls.update();
  }

  function onViewportPointerDown(event: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const intersection = raycaster.intersectObjects(selectableObjects, false)[0];
    const selection = intersection ? findSelectionTarget(intersection.object) : undefined;
    traceRecorder?.recordInput('viewport.pointerdown', {
      normalizedPointer: { x: pointer.x, y: pointer.y },
      selectedEntityId: selection?.entityId ?? null,
      selectedSurfaceId: selection?.surfaceId ?? null
    });
    selectedEntityId = selection?.entityId;
    selectedSurfaceId = selection?.surfaceId;
    clearPreviewState();
    rebuildScene();
  }

  const resize = () => {
    const width = viewport.clientWidth || window.innerWidth;
    const height = viewport.clientHeight || window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  };

  let animationFrame = 0;
  let previousFrameTime = 0;
  let elapsedMs = 0;
  const frame = (timeMs: number) => {
    if (options.captureTimingEvents) {
      const deltaMs = previousFrameTime === 0 ? 0 : Math.max(0, timeMs - previousFrameTime);
      previousFrameTime = timeMs;
      elapsedMs += deltaMs;
      traceRecorder?.recordTiming({ deltaMs, elapsedMs });
    }
    controls.update();
    renderer.render(currentScene, camera);
    animationFrame = window.requestAnimationFrame(frame);
  };

  renderer.domElement.addEventListener('pointerdown', onViewportPointerDown);
  window.addEventListener('resize', resize);

  rebuildScene();
  resize();
  animationFrame = window.requestAnimationFrame(frame);

  return {
    dispose() {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener('resize', resize);
      renderer.domElement.removeEventListener('pointerdown', onViewportPointerDown);
      controls.dispose();
      disconnectScene(currentScene);
      renderer.dispose();
    }
  };
}

function derivePreviewCommand(
  document: ApartmentDocument,
  selectedEntityId?: string
): { command?: ApartmentCommand; parityFailure?: PlannerUiParityFailure } {
  const plannerCandidates = selectedEntityId
    ? deriveSelectedEntityPreviewCandidates(document, selectedEntityId)
    : deriveAddEntityPreviewCandidates(document);

  const parity = evaluatePlannerUiCatalogParity({
    document,
    requestKey: selectedEntityId ? 'runtime.selected-entity-preview' : 'runtime.add-entity-preview',
    policySnapshot: defaultCatalogPolicySnapshot(document),
    plannerCandidates: plannerCandidates.map((command) => ({ command })),
    uiCandidates: plannerCandidates.map((command) => ({ command }))
  });

  if (parity.status === 'parity_mismatch') {
    return { parityFailure: parity };
  }

  return { command: parity.selectedCommand };
}

export function derivePreviewForContext(
  document: ApartmentDocument,
  selectedEntityId?: string
): PreviewDerivationResult {
  if (selectedEntityId) {
    const selectedEntityExists = document.entities.some((entity) => entity.id === selectedEntityId);
    if (!selectedEntityExists) {
      return {
        status: 'error',
        staleContext: true,
        errorMessage:
          'Selection context is stale. Re-select the intended object and re-preview before applying.'
      };
    }
  }

  const previewResult = derivePreviewCommand(document, selectedEntityId);
  if (previewResult.parityFailure) {
    return {
      status: 'error',
      errorMessage: `${previewResult.parityFailure.message} ${previewResult.parityFailure.guidance}`,
      parityFailure: previewResult.parityFailure
    };
  }

  const command = previewResult.command;
  if (command) {
    return { status: 'success', command };
  }

  if (selectedEntityId) {
    return {
      status: 'error',
      errorMessage: 'No safe deterministic preview was found for the current selection.'
    };
  }

  return {
    status: 'error',
    errorMessage: 'No safe deterministic add preview was found for the current apartment state.'
  };
}

function deriveSelectedEntityPreviewCandidates(document: ApartmentDocument, selectedEntityId: string): ApartmentCommand[] {
  return deriveSelectedEntityPreview(document, selectedEntityId);
}

function deriveSelectedEntityPreview(document: ApartmentDocument, selectedEntityId: string): ApartmentCommand[] {
  const entity = document.entities.find((item) => item.id === selectedEntityId);
  if (!entity) return [];

  const isBlue = entity.materialOverrides.some((override) => override.slot === 'upholstery' && override.colorHex === '#1d4ed8');
  if (!isBlue) {
    return [
      {
        type: 'update_entity_material',
        entityId: entity.id,
        materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
      }
    ];
  }

  const rotationDeg = (entity.rotationDeg + 90) % 360;
  return [
    {
      type: 'update_entity_transform',
      entityId: entity.id,
      patch: {
        positionM: { x: entity.positionM.x - 0.7, z: entity.positionM.z - 0.62 },
        rotationDeg
      }
    },
    {
      type: 'update_entity_transform',
      entityId: entity.id,
      patch: {
        positionM: { x: entity.positionM.x - 0.7, z: entity.positionM.z },
        rotationDeg
      }
    },
    {
      type: 'update_entity_transform',
      entityId: entity.id,
      patch: {
        positionM: { x: entity.positionM.x, z: entity.positionM.z - 0.62 },
        rotationDeg
      }
    }
  ];
}

function deriveAddEntityPreviewCandidates(document: ApartmentDocument): ApartmentCommand[] {
  return [
    {
      type: 'add_entity',
      entity: {
        id: nextEntityId(document, 'sofa'),
        kind: 'furniture',
        assetId: 'asset-sofa-2seat',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 3.06, z: 0.59 },
        rotationDeg: 0,
        materialOverrides: []
      }
    },
    {
      type: 'add_entity',
      entity: {
        id: nextEntityId(document, 'table'),
        kind: 'furniture',
        assetId: 'asset-coffee-table-round',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 3.05, z: -0.52 },
        rotationDeg: 0,
        materialOverrides: [{ slot: 'top', colorHex: '#d97706' }]
      }
    },
    {
      type: 'add_entity',
      entity: {
        id: nextEntityId(document, 'table'),
        kind: 'furniture',
        assetId: 'asset-coffee-table-round',
        anchorSpaceId: 'space-living-dining',
        positionM: { x: 2.15, z: 0.52 },
        rotationDeg: 0,
        materialOverrides: [{ slot: 'top', colorHex: '#d97706' }]
      }
    }
  ];
}

function nextEntityId(document: ApartmentDocument, stem: string): string {
  const suffix = document.entities.length + 1;
  return `entity-${stem}-${suffix}`;
}

function extractAffectedEntityId(command: ApartmentCommand) {
  switch (command.type) {
    case 'add_entity':
      return command.entity.id;
    case 'update_entity_transform':
    case 'update_entity_material':
    case 'replace_entity_asset':
    case 'remove_entity':
      return command.entityId;
    case 'update_surface_material':
    case 'batch_apply':
      return undefined;
    default: {
      const exhaustive: never = command;
      return (exhaustive as { entityId?: string }).entityId;
    }
  }
}

function describeEntityTitle(document: ApartmentDocument, entity: ApartmentEntity): string {
  const assetName = document.assetCatalog?.find((asset) => asset.id === entity.assetId)?.name ?? entity.assetId;
  return assetName;
}

function describeCommand(command: ApartmentCommand, document: ApartmentDocument): string {
  switch (command.type) {
    case 'add_entity':
      return `Preview add ${describeEntityTitle(document, command.entity)}`;
    case 'update_entity_material':
      return 'Preview material change';
    case 'update_entity_transform':
      return 'Preview transform change';
    case 'replace_entity_asset':
      return 'Preview asset replacement';
    case 'update_surface_material':
      return 'Preview surface finish change';
    case 'remove_entity':
      return 'Preview removal';
    case 'batch_apply':
      return `Preview batch (${command.commands.length} commands)`;
    default: {
      const exhaustive: never = command;
      return `Preview ${(exhaustive as { type: string }).type}`;
    }
  }
}

function describePreviewDetail(command: ApartmentCommand | undefined, document: ApartmentDocument): string {
  if (!command) {
    return 'Use the panel to stage a deterministic preview before commit.';
  }

  if (command.type === 'add_entity') {
    return `${command.entity.assetId} at x ${command.entity.positionM.x.toFixed(2)}, z ${command.entity.positionM.z.toFixed(2)}.`;
  }

  if (command.type === 'update_entity_transform') {
    const position = command.patch.positionM;
    return position
      ? `Move target to x ${position.x.toFixed(2)}, z ${position.z.toFixed(2)} with rotation ${command.patch.rotationDeg ?? 'unchanged'} degrees.`
      : `Rotate target to ${command.patch.rotationDeg ?? 'unchanged'} degrees.`;
  }

  if (command.type === 'update_entity_material') {
    const color = command.materialOverrides.find((override) => override.colorHex)?.colorHex ?? 'catalog material';
    return `Apply ${color} to ${command.entityId}.`;
  }

  if (command.type === 'replace_entity_asset') {
    return `Replace ${command.entityId} with ${command.assetId}.`;
  }

  if (command.type === 'update_surface_material') {
    return `Update ${command.surfaceId} finish slots.`;
  }

  if (command.type === 'batch_apply') {
    return `Apply ${command.commands.length} deterministic edits in one batch.`;
  }

  const entity = document.entities.find((item) => item.id === command.entityId);
  return `Remove ${entity ? describeEntityTitle(document, entity) : command.entityId} from the current layout.`;
}

function formatSurfaceKind(kind: SurfaceKind): string {
  return kind
    .split('_')
    .map((segment) => segment.slice(0, 1).toUpperCase() + segment.slice(1))
    .join(' ');
}

function findSelectionTarget(object: THREE.Object3D): { entityId?: string; surfaceId?: string } | undefined {
  let current: THREE.Object3D | null = object;
  while (current) {
    const targetIdentityEntityId = current.userData.targetIdentity?.entityId;
    if (typeof targetIdentityEntityId === 'string') {
      return { entityId: targetIdentityEntityId };
    }
    if (typeof current.userData.entityId === 'string') {
      return { entityId: current.userData.entityId as string };
    }
    if (typeof current.userData.surfaceId === 'string') {
      return { surfaceId: current.userData.surfaceId as string };
    }
    current = current.parent;
  }
  return undefined;
}
