import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ApartmentDocument, ApartmentEntity } from '../domain/apartment-document';
import { applyApartmentCommand, undoLastApartmentCommand, type ApartmentCommand } from '../domain/apartment-commands';
import { buildApartmentScene, type ApartmentSelectionContext } from '../scene/build-scene';
import {
  captureRuntimeTargetIdentity,
  documentDigest,
  validateRuntimeTargetIdentity,
  type RuntimeTargetIdentity,
  type SceneTraceRecorder
} from '../scene/trace-harness';
import { disconnectScene } from '../scene/scene-lifecycle';
import { renderHud, type HudState } from '../ui/hud';

const DEFAULT_CAMERA_POSITION = new THREE.Vector3(0, 5.4, 6.5);
const DEFAULT_CONTROL_TARGET = new THREE.Vector3(0, 0.6, 0);

export interface ViewerAppOptions {
  traceRecorder?: SceneTraceRecorder;
  captureTimingEvents?: boolean;
}

export function createViewerApp(
  root: HTMLElement,
  hud: HTMLElement,
  apartment: ApartmentDocument,
  options: ViewerAppOptions = {}
) {
  const traceRecorder = options.traceRecorder;
  let currentDocument = structuredClone(apartment) as ApartmentDocument;
  let selectedEntityId: string | undefined;
  let previewCommand: ApartmentCommand | undefined;
  let previewBaseDigest: string | undefined;
  let previewTargetIdentity: RuntimeTargetIdentity | undefined;
  let previewError: string | null = null;
  let currentScene = new THREE.Scene();
  let selectableObjects: THREE.Object3D[] = [];
  let selectionContext: ApartmentSelectionContext = {
    selectedEntityId: null,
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
    disconnectScene(currentScene);
    const built = buildApartmentScene(currentDocument, {
      selectedEntityId,
      previewCommand
    });
    currentScene = built.scene;
    selectableObjects = built.selectableObjects;
    selectionContext = built.selectionContext;
    traceRecorder?.recordZonePublish('runtime.selection_context', selectionContext);
    if (previewError) {
      traceRecorder?.recordZonePublish('runtime.preview_error', { message: previewError });
    }
    renderHudState();
  }

  function renderHudState() {
    const selectedEntity = selectionContext.selectedEntityId
      ? currentDocument.entities.find((entity) => entity.id === selectionContext.selectedEntityId) ?? null
      : null;
    const previewLabel = previewCommand ? describeCommand(previewCommand, currentDocument) : null;

    const hudState: HudState = {
      activeModeLabel: previewCommand ? 'Preview staged' : 'Editor ready',
      selectedEntityName: selectedEntity ? describeEntityTitle(currentDocument, selectedEntity) : 'Nothing selected',
      selectedEntityDetail: selectedEntity
        ? `${selectedEntity.id} in ${selectionContext.selectedAnchorSpaceId ?? 'unknown space'}`
        : 'Click a furniture proxy in the viewport to target future edits.',
      previewTitle: previewError ? 'Preview blocked' : previewLabel ?? 'No pending preview',
      previewDetail: previewError ?? describePreviewDetail(previewCommand, currentDocument),
      footnote: previewCommand
        ? 'Preview objects are transient. Apply to commit through the deterministic command layer.'
        : 'Every runtime edit path is intended to flow through canonical document commands.'
    };

    renderHud(hud, currentDocument, hudState);

    bindHudAction('preview-edit', stagePreviewCommand);
    bindHudAction('apply-edit', applyPreviewCommand);
    bindHudAction('undo-last', undoLastCommand);
    bindHudAction('clear-selection', clearSelection);
    bindHudAction('recenter-camera', recenterCamera);
  }

  function recoverStaleTarget(input: { message: string; staleEntityId?: string; reason?: string }) {
    if (input.staleEntityId && selectedEntityId === input.staleEntityId) {
      selectedEntityId = undefined;
    }
    clearPreviewState();
    previewError = input.message;
    traceRecorder?.recordZonePublish('runtime.stale_target_recovery', {
      reason: input.reason ?? 'target_identity_mismatch',
      staleEntityId: input.staleEntityId ?? null,
      message: input.message
    });
  }

  function bindHudAction(action: string, handler: () => void) {
    hud.querySelector<HTMLElement>(`[data-action="${action}"]`)?.addEventListener('click', handler);
  }

  function clearPreviewState() {
    previewCommand = undefined;
    previewBaseDigest = undefined;
    previewTargetIdentity = undefined;
    previewError = null;
  }

  function stagePreviewCommand() {
    traceRecorder?.recordInput('hud.preview-edit', { selectedEntityId: selectedEntityId ?? null });
    clearPreviewState();
    previewCommand = derivePreviewCommand(currentDocument, selectedEntityId);
    if (!previewCommand) {
      previewError = selectedEntityId
        ? 'No safe deterministic preview was found for the current selection.'
        : 'No safe deterministic add preview was found for the current apartment state.';
      rebuildScene();
      return;
    }

    const targetEntityId = extractTargetEntityId(previewCommand);
    if (targetEntityId) {
      const targetIdentity = captureRuntimeTargetIdentity(currentDocument, targetEntityId);
      if (!targetIdentity) {
        recoverStaleTarget({
          message: `Target ${targetEntityId} was removed before preview staging. Re-select and try again.`,
          staleEntityId: targetEntityId,
          reason: 'target_missing'
        });
        rebuildScene();
        return;
      }
      previewTargetIdentity = targetIdentity;
      previewBaseDigest = documentDigest(currentDocument);
    }
    rebuildScene();
  }

  function applyPreviewCommand() {
    traceRecorder?.recordInput('hud.apply-edit', {
      hasPreviewCommand: Boolean(previewCommand),
      selectedEntityId: selectedEntityId ?? null
    });
    if (!previewCommand) return;
    if (previewTargetIdentity) {
      const continuity = validateRuntimeTargetIdentity(currentDocument, previewTargetIdentity);
      if (!continuity.ok) {
        recoverStaleTarget({
          message: continuity.message ?? 'Target identity changed after preview. Re-select or regenerate preview before applying.',
          staleEntityId: previewTargetIdentity.entityId,
          reason: continuity.reason
        });
        rebuildScene();
        return;
      }
      if (previewBaseDigest && documentDigest(currentDocument) !== previewBaseDigest) {
        recoverStaleTarget({
          message: 'Committed state changed since preview staging. Re-preview before applying to avoid stale targeting.',
          staleEntityId: previewTargetIdentity.entityId,
          reason: 'revision_mismatch'
        });
        rebuildScene();
        return;
      }
    }
    const before = currentDocument;
    currentDocument = applyApartmentCommand(currentDocument, previewCommand);
    traceRecorder?.recordMutation(previewCommand, before, currentDocument);
    selectedEntityId = extractAffectedEntityId(previewCommand) ?? selectedEntityId;
    clearPreviewState();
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
    currentDocument = undoLastApartmentCommand(currentDocument);
    clearPreviewState();
    if (selectedEntityId && !currentDocument.entities.some((entity) => entity.id === selectedEntityId)) {
      selectedEntityId = undefined;
    }
    rebuildScene();
  }

  function clearSelection() {
    traceRecorder?.recordInput('hud.clear-selection');
    selectedEntityId = undefined;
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
    const entityId = intersection ? findEntityId(intersection.object) : undefined;
    traceRecorder?.recordInput('viewport.pointerdown', {
      normalizedPointer: { x: pointer.x, y: pointer.y },
      selectedEntityId: entityId ?? null
    });
    selectedEntityId = entityId;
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

function derivePreviewCommand(document: ApartmentDocument, selectedEntityId?: string): ApartmentCommand | undefined {
  if (selectedEntityId) {
    return deriveSelectedEntityPreview(document, selectedEntityId);
  }
  return deriveAddEntityPreview(document);
}

function deriveSelectedEntityPreview(document: ApartmentDocument, selectedEntityId: string): ApartmentCommand | undefined {
  const entity = document.entities.find((item) => item.id === selectedEntityId);
  if (!entity) return undefined;

  const isBlue = entity.materialOverrides.some((override) => override.slot === 'upholstery' && override.colorHex === '#1d4ed8');
  if (!isBlue) {
    return {
      type: 'update_entity_material',
      entityId: entity.id,
      materialOverrides: [{ slot: 'upholstery', colorHex: '#1d4ed8' }]
    };
  }

  const rotationDeg = (entity.rotationDeg + 90) % 360;
  const candidates: ApartmentCommand[] = [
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

  return findFirstValidCommand(document, candidates);
}

function deriveAddEntityPreview(document: ApartmentDocument): ApartmentCommand | undefined {
  const candidates: ApartmentCommand[] = [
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

  return findFirstValidCommand(document, candidates);
}

function findFirstValidCommand(document: ApartmentDocument, candidates: ApartmentCommand[]) {
  for (const candidate of candidates) {
    try {
      applyApartmentCommand(document, candidate);
      return candidate;
    } catch {
      continue;
    }
  }
  return undefined;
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
    case 'remove_entity':
      return command.entityId;
    default: {
      const exhaustive: never = command;
      return (exhaustive as { entityId?: string }).entityId;
    }
  }
}

function extractTargetEntityId(command: ApartmentCommand) {
  switch (command.type) {
    case 'add_entity':
      return undefined;
    case 'update_entity_transform':
    case 'update_entity_material':
    case 'remove_entity':
      return command.entityId;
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
    case 'remove_entity':
      return 'Preview removal';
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

  const entity = document.entities.find((item) => item.id === command.entityId);
  return `Remove ${entity ? describeEntityTitle(document, entity) : command.entityId} from the current layout.`;
}

function findEntityId(object: THREE.Object3D): string | undefined {
  let current: THREE.Object3D | null = object;
  while (current) {
    const targetIdentityEntityId = current.userData.targetIdentity?.entityId;
    if (typeof targetIdentityEntityId === 'string') {
      return targetIdentityEntityId;
    }
    if (typeof current.userData.entityId === 'string') {
      return current.userData.entityId as string;
    }
    current = current.parent;
  }
  return undefined;
}
