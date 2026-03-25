import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { ApartmentDocument, ApartmentEntity, SurfaceKind } from '../domain/apartment-document';
import { applyApartmentCommand, type ApartmentCommand } from '../domain/apartment-commands';
import { buildCatalogDiscoveryContext } from '../domain/catalog-discovery';
import {
  defaultCatalogPolicySnapshot,
  evaluatePlannerUiCatalogParity,
  type CatalogPolicySnapshot,
  type PlannerUiParityFailure
} from '../domain/planner-ui-catalog-parity';
import { computeInspectionPose } from './inspection';
import { buildApartmentScene, selectionTargetKey, type ApartmentSelectionContext } from '../scene/build-scene';
import type { SceneTraceRecorder } from '../scene/trace-harness';
import { disconnectScene } from '../scene/scene-lifecycle';
import {
  createLocalStorageSnapshotStorage,
  reloadSnapshot,
  saveSnapshot,
  type SnapshotNotice,
  type SnapshotStorage
} from './snapshot-runtime';
import { renderHud, type HudState } from '../ui/hud';
import {
  PREVIEW_POLICY_DRIFT_CODE,
  applyStagedReviewPreview,
  clearReviewPreview,
  createReviewFlowState,
  redoCommittedReviewCommand,
  stageReviewPreview,
  undoCommittedReviewCommand
} from './review-flow';
import {
  resolveAssistantTurn,
  type AssistantCandidatePlan,
  type AssistantTurnDecision
} from './assistant-flow';

const DEFAULT_CAMERA_POSITION = new THREE.Vector3(0, 5.4, 6.5);
const DEFAULT_CONTROL_TARGET = new THREE.Vector3(0, 0.6, 0);

export interface ViewerAppOptions {
  traceRecorder?: SceneTraceRecorder;
  captureTimingEvents?: boolean;
  catalogPolicySnapshotProvider?: (document: ApartmentDocument) => CatalogPolicySnapshot;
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
  let lastKnownGoodDocument = currentDocument;
  let selectedEntityId: string | undefined;
  let selectedSurfaceId: string | undefined;
  let reviewState = createReviewFlowState();
  let previewParityFailure: PlannerUiParityFailure | null = null;
  let cyclePolicySnapshot: CatalogPolicySnapshot | null = null;
  let snapshotNotice: SnapshotNotice | null = null;
  let assistantDraft = '';
  let assistantTitle = 'Assistant idle';
  let assistantDetail = 'Describe an edit request to stage, review, or apply safely.';
  let pendingAssistantCandidates: AssistantCandidatePlan[] = [];
  let currentScene = new THREE.Scene();
  let selectableObjects: THREE.Object3D[] = [];
  let targetObjects = new Map<string, THREE.Object3D>();
  let selectionContext: ApartmentSelectionContext = {
    selectedEntityId: null,
    selectedSurfaceId: null,
    selectedSurfaceKind: null,
    selectedAnchorSpaceId: null,
    selectedAssetId: null,
    selectedTargetIdentity: null
  };
  const snapshotStorage = createBrowserSnapshotStorage();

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
        reason: 'surface_identity_mismatch'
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
    targetObjects = built.targetObjects;
    selectionContext = built.selectionContext;
    const discoveryContext = buildCatalogDiscoveryContext(currentDocument, selectionContext);
    traceRecorder?.recordZonePublish('runtime.selection_context', selectionContext);
    traceRecorder?.recordZonePublish('runtime.discovery_context', {
      catalogRevision: discoveryContext.catalogRevision,
      selection: discoveryContext.selection,
      assetCount: discoveryContext.assets.length,
      materialCount: discoveryContext.materials.length
    });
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

    const hudState: HudState = {
      activeModeLabel: previewParityFailure ? 'Parity mismatch (non-commit)' : reviewState.previewCommand ? 'Preview staged' : 'Editor ready',
      selectedEntityName: selectedEntity
        ? describeEntityTitle(currentDocument, selectedEntity)
        : selectedSurface
          ? describeSurfaceTitle(selectedSurface)
          : 'Nothing selected',
      selectedEntityDetail: selectedEntity
        ? `${selectedEntity.id} in ${selectionContext.selectedAnchorSpaceId ?? 'unknown space'}`
        : selectedSurface
          ? `${selectedSurface.id} (${selectedSurface.kind})`
          : 'Click a furniture proxy or shell surface in the viewport to target future edits.',
      previewTitle: previewParityFailure
        ? 'Parity mismatch (non-commit)'
        : reviewState.previewError
          ? 'Preview blocked'
          : previewLabel ?? 'No pending preview',
      previewDetail: reviewState.previewError ?? describePreviewDetail(reviewState.previewCommand, currentDocument),
      assistantDraft,
      assistantTitle,
      assistantDetail,
      persistenceTitle: snapshotNotice?.title ?? 'No snapshot activity yet',
      persistenceDetail: snapshotNotice
        ? `${snapshotNotice.detail} Next step: ${describeRecoveryAction(snapshotNotice.recoveryAction)}.`
        : 'Save to persist the current committed state and command history.',
      footnote: reviewState.previewCommand
        ? 'Preview objects are transient. Apply to commit through the deterministic command layer.'
        : previewParityFailure
          ? 'No changes were committed because planner/UI catalog policy parity failed for this request cycle.'
          : reviewState.redoStack.length > 0
            ? 'Redo is available until a new commit diverges from the undone branch.'
          : 'Every runtime edit path is intended to flow through canonical document commands.'
    };

    renderHud(hud, currentDocument, hudState);

    bindHudAction('preview-edit', stagePreviewCommand);
    bindHudAction('apply-edit', applyPreviewCommand);
    bindHudAction('undo-last', undoLastCommand);
    bindHudAction('redo-last', redoLastCommand);
    bindHudAction('save-snapshot', saveCurrentSnapshot);
    bindHudAction('reload-snapshot', reloadCurrentSnapshot);
    bindHudAction('clear-selection', clearSelection);
    bindHudAction('recenter-camera', recenterCamera);
    bindHudAction('assistant-send', handleAssistantRequest);
    bindAssistantInput();
  }

  function bindAssistantInput() {
    const input = hud.querySelector<HTMLInputElement>('[data-assistant-input]');
    if (!input) return;
    const syncDraft = () => {
      assistantDraft = input.value;
    };
    input.addEventListener('input', syncDraft);
    input.addEventListener('change', syncDraft);
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      handleAssistantRequest();
    });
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

  function resolveActivePolicySnapshot(document: ApartmentDocument): CatalogPolicySnapshot {
    const fromProvider = options.catalogPolicySnapshotProvider?.(document);
    if (fromProvider) {
      return {
        revisionId: fromProvider.revisionId,
        approvedAssetIds: [...fromProvider.approvedAssetIds],
        retiredAssetIds: [...fromProvider.retiredAssetIds],
        compatibilityAssetIdsByRequestKey: fromProvider.compatibilityAssetIdsByRequestKey
          ? structuredClone(fromProvider.compatibilityAssetIdsByRequestKey)
          : undefined
      };
    }
    return defaultCatalogPolicySnapshot(document);
  }

  function bindCyclePolicySnapshot(document: ApartmentDocument): CatalogPolicySnapshot {
    if (cyclePolicySnapshot) {
      return cyclePolicySnapshot;
    }
    // openspec/.../catalog-versioning-and-release-policy/spec.md R4:
    // keep one active policy snapshot stable for a single preview/apply cycle.
    cyclePolicySnapshot = resolveActivePolicySnapshot(document);
    return cyclePolicySnapshot;
  }

  function clearPreviewState() {
    reviewState = clearReviewPreview(reviewState);
    previewParityFailure = null;
    cyclePolicySnapshot = null;
  }

  function readAssistantRequest(): string {
    return hud.querySelector<HTMLInputElement>('[data-assistant-input]')?.value ?? assistantDraft;
  }

  function handleAssistantRequest() {
    const utterance = readAssistantRequest().trim();
    assistantDraft = utterance;
    traceRecorder?.recordInput('hud.assistant-send', {
      utteranceLength: utterance.length,
      hasStagedPreview: Boolean(reviewState.previewCommand),
      selectedEntityId: selectedEntityId ?? null,
      selectedSurfaceId: selectedSurfaceId ?? null
    });

    const decision = resolveAssistantTurn({
      utterance,
      document: currentDocument,
      selectionContext,
      hasStagedPreview: Boolean(reviewState.previewCommand),
      pendingCandidatePlans: pendingAssistantCandidates
    });

    assistantTitle = formatAssistantStateLabel(decision);
    assistantDetail = decision.responseSummary;
    pendingAssistantCandidates = decision.candidatePlans ? [...decision.candidatePlans] : [];
    snapshotNotice = null;

    if (decision.route === 'route_to_review' && decision.command) {
      clearPreviewState();
      reviewState = stageReviewPreview(reviewState, currentDocument, decision.command);
      pendingAssistantCandidates = [];
      rebuildScene();
      return;
    }

    if (decision.route === 'route_to_validation') {
      if (decision.requestApprovalApply) {
        const applied = applyCurrentPreview();
        if (!applied) {
          assistantTitle = 'Rejected';
          assistantDetail = reviewState.previewError ?? 'No staged preview could be applied.';
          rebuildScene();
        }
        return;
      }

      if (decision.command) {
        clearPreviewState();
        reviewState = stageReviewPreview(reviewState, currentDocument, decision.command);
        pendingAssistantCandidates = [];
        if (decision.autoApply) {
          const applied = applyCurrentPreview();
          if (!applied) {
            assistantTitle = 'Rejected';
            assistantDetail = reviewState.previewError ?? 'The request could not be applied safely.';
            rebuildScene();
          }
          return;
        }
      }
    }

    rebuildScene();
  }

  function stagePreviewCommand() {
    traceRecorder?.recordInput('hud.preview-edit', {
      selectedEntityId: selectedEntityId ?? null,
      selectedSurfaceId: selectedSurfaceId ?? null
    });
    snapshotNotice = null;
    clearPreviewState();
    const policySnapshot = bindCyclePolicySnapshot(currentDocument);
    const previewDerivation = derivePreviewForContext(currentDocument, selectedEntityId, selectedSurfaceId, policySnapshot);
    if (previewDerivation.status === 'error') {
      reviewState = stageReviewPreview(reviewState, currentDocument, undefined, previewDerivation.errorMessage);
      if (previewDerivation.staleContext) {
        selectedEntityId = undefined;
        selectedSurfaceId = undefined;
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
    reviewState = stageReviewPreview(reviewState, currentDocument, previewDerivation.command, undefined, {
      policyRevisionId: policySnapshot.revisionId
    });
    rebuildScene();
  }

  function applyPreviewCommand() {
    const hadPreview = Boolean(reviewState.previewCommand);
    const stagedPolicyRevisionId = reviewState.previewPolicyRevisionId;
    const activePolicySnapshot = resolveActivePolicySnapshot(currentDocument);
    traceRecorder?.recordInput('hud.apply-edit', {
      hasPreviewCommand: hadPreview,
      hasParityFailure: Boolean(previewParityFailure),
      stagedPolicyRevisionId: stagedPolicyRevisionId ?? null,
      activePolicyRevisionId: activePolicySnapshot.revisionId,
      selectedEntityId: selectedEntityId ?? null,
      selectedSurfaceId: selectedSurfaceId ?? null
    });
    if (!hadPreview || previewParityFailure) return;
    applyCurrentPreview({
      stagedPolicyRevisionId,
      activePolicyRevisionId: activePolicySnapshot.revisionId
    });
  }

  function applyCurrentPreview(context?: { stagedPolicyRevisionId?: string; activePolicyRevisionId?: string }) {
    if (previewParityFailure) return false;
    if (!reviewState.previewCommand) return false;
    const activePolicyRevisionId = context?.activePolicyRevisionId ?? resolveActivePolicySnapshot(currentDocument).revisionId;
    const stagedPolicyRevisionId = context?.stagedPolicyRevisionId ?? reviewState.previewPolicyRevisionId;
    const result = applyStagedReviewPreview(reviewState, currentDocument, {
      currentPolicyRevisionId: activePolicyRevisionId
    });
    reviewState = result.state;
    previewParityFailure = null;
    cyclePolicySnapshot = null;
    if (!result.committedCommand) {
      if (result.state.previewErrorCode === PREVIEW_POLICY_DRIFT_CODE) {
        traceRecorder?.recordZonePublish('runtime.policy_revision_drift', {
          reasonCode: PREVIEW_POLICY_DRIFT_CODE,
          stagedPolicyRevisionId: stagedPolicyRevisionId ?? null,
          activePolicyRevisionId: activePolicyRevisionId,
          nonCommit: true,
          guidance: 'Refresh catalog-backed suggestions and regenerate preview before applying.'
        });
      }
      rebuildScene();
      return false;
    }

    const before = currentDocument;
    currentDocument = result.document;
    lastKnownGoodDocument = currentDocument;
    snapshotNotice = null;
    traceRecorder?.recordMutation(result.committedCommand, before, currentDocument);
    const affectedEntityId = extractAffectedEntityId(result.committedCommand);
    const affectedSurfaceId = extractAffectedSurfaceId(result.committedCommand);
    if (affectedEntityId) {
      selectedEntityId = affectedEntityId;
      selectedSurfaceId = undefined;
    } else if (affectedSurfaceId) {
      selectedSurfaceId = affectedSurfaceId;
      selectedEntityId = undefined;
    }
    rebuildScene();
    return true;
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
    lastKnownGoodDocument = currentDocument;
    reviewState = result.state;
    previewParityFailure = null;
    cyclePolicySnapshot = null;
    snapshotNotice = null;
    if (selectedEntityId && !currentDocument.entities.some((entity) => entity.id === selectedEntityId)) {
      selectedEntityId = undefined;
    }
    if (selectedSurfaceId && !currentDocument.surfaces.some((surface) => surface.id === selectedSurfaceId)) {
      selectedSurfaceId = undefined;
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
    cyclePolicySnapshot = null;
    if (!result.redoneCommand) {
      if (reviewState.previewError) {
        rebuildScene();
      }
      return;
    }

    currentDocument = result.document;
    lastKnownGoodDocument = currentDocument;
    snapshotNotice = null;
    const affectedEntityId = extractAffectedEntityId(result.redoneCommand);
    const affectedSurfaceId = extractAffectedSurfaceId(result.redoneCommand);
    if (affectedEntityId) {
      selectedEntityId = affectedEntityId;
      selectedSurfaceId = undefined;
    } else if (affectedSurfaceId) {
      selectedSurfaceId = affectedSurfaceId;
      selectedEntityId = undefined;
    }
    rebuildScene();
  }

  function clearSelection() {
    traceRecorder?.recordInput('hud.clear-selection');
    snapshotNotice = null;
    selectedEntityId = undefined;
    selectedSurfaceId = undefined;
    pendingAssistantCandidates = [];
    clearPreviewState();
    rebuildScene();
  }

  function saveCurrentSnapshot() {
    traceRecorder?.recordInput('hud.save-snapshot');
    const next = saveSnapshot(
      {
        currentDocument,
        lastKnownGoodDocument,
        selectedEntityId,
        previewCommand: reviewState.previewCommand,
        previewError: reviewState.previewError,
        notice: snapshotNotice
      },
      snapshotStorage,
      { source: 'manual' }
    );
    currentDocument = next.currentDocument;
    lastKnownGoodDocument = next.lastKnownGoodDocument;
    selectedEntityId = next.selectedEntityId;
    snapshotNotice = next.notice;
    rebuildScene();
  }

  function reloadCurrentSnapshot() {
    traceRecorder?.recordInput('hud.reload-snapshot', { selectedEntityId: selectedEntityId ?? null });
    const next = reloadSnapshot(
      {
        currentDocument,
        lastKnownGoodDocument,
        selectedEntityId,
        previewCommand: reviewState.previewCommand,
        previewError: reviewState.previewError,
        notice: snapshotNotice
      },
      snapshotStorage
    );
    currentDocument = next.currentDocument;
    lastKnownGoodDocument = next.lastKnownGoodDocument;
    selectedEntityId = next.selectedEntityId;
    selectedSurfaceId = undefined;
    reviewState = createReviewFlowState();
    previewParityFailure = null;
    cyclePolicySnapshot = null;
    snapshotNotice = next.notice;
    if (snapshotNotice?.severity === 'error') {
      traceRecorder?.recordZonePublish('runtime.persistence_error', { message: snapshotNotice.detail });
    }
    rebuildScene();
  }

  function recenterCamera() {
    traceRecorder?.recordInput('hud.recenter-camera', {
      selectedEntityId: selectedEntityId ?? null,
      selectedSurfaceId: selectedSurfaceId ?? null
    });
    const targetKey = selectedEntityId
      ? selectionTargetKey({ kind: 'entity', entityId: selectedEntityId })
      : selectedSurfaceId
        ? selectionTargetKey({ kind: 'surface', surfaceId: selectedSurfaceId })
        : null;
    if (!targetKey) {
      camera.position.copy(DEFAULT_CAMERA_POSITION);
      controls.target.copy(DEFAULT_CONTROL_TARGET);
      controls.update();
      return;
    }
    const object = targetObjects.get(targetKey);
    if (!object) {
      camera.position.copy(DEFAULT_CAMERA_POSITION);
      controls.target.copy(DEFAULT_CONTROL_TARGET);
      controls.update();
      return;
    }
    const pose = computeInspectionPose({
      targetObject: object,
      currentCameraPosition: camera.position,
      cameraFovDeg: camera.fov,
      minDistance: controls.minDistance,
      maxDistance: controls.maxDistance,
      floorClearanceM: 0.45
    });
    controls.target.copy(pose.target);
    camera.position.copy(pose.position);
    controls.update();
  }

  function onViewportPointerDown(event: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const intersection = raycaster.intersectObjects(selectableObjects, true)[0];
    const selection = intersection ? findSelectionTarget(intersection.object) : {};
    traceRecorder?.recordInput('viewport.pointerdown', {
      normalizedPointer: { x: pointer.x, y: pointer.y },
      selectedEntityId: selection.entityId ?? null,
      selectedSurfaceId: selection.surfaceId ?? null
    });
    selectedEntityId = selection.entityId;
    selectedSurfaceId = selection.entityId ? undefined : selection.surfaceId;
    snapshotNotice = null;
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

function createBrowserSnapshotStorage(): SnapshotStorage {
  if (typeof window === 'undefined') {
    return {
      readSnapshot: () => null,
      writeSnapshot: () => {
        throw new Error('Browser snapshot storage is unavailable in this runtime.');
      },
      writeQuarantine: () => undefined
    };
  }

  return createLocalStorageSnapshotStorage(window.localStorage);
}

function describeRecoveryAction(action: SnapshotNotice['recoveryAction']): string {
  switch (action) {
    case 'retry-save':
      return 'Retry save';
    case 'retry-load':
      return 'Retry reload';
    case 'discard-corrupt-snapshot':
      return 'Save a fresh snapshot to replace the quarantined one';
    case 'save-snapshot':
      return 'Save a snapshot first';
    default:
      return 'Retry';
  }
}

function formatAssistantStateLabel(decision: AssistantTurnDecision): string {
  switch (decision.outcomeState) {
    case 'clarified':
      return 'Clarification needed';
    case 'staged':
      return 'Preview staged';
    case 'review_required':
      return 'Review required';
    case 'applied':
      return 'Applied';
    case 'rejected':
      return 'Rejected';
    default: {
      const exhaustive: never = decision.outcomeState;
      return exhaustive;
    }
  }
}

function derivePreviewCommand(
  document: ApartmentDocument,
  policySnapshot: CatalogPolicySnapshot,
  selectedEntityId?: string,
  selectedSurfaceId?: string
): { command?: ApartmentCommand; parityFailure?: PlannerUiParityFailure } {
  const plannerCandidates = selectedEntityId
    ? deriveSelectedEntityPreviewCandidates(document, selectedEntityId)
    : selectedSurfaceId
      ? deriveSelectedSurfacePreviewCandidates(document, selectedSurfaceId)
      : deriveAddEntityPreviewCandidates(document);

  const parity = evaluatePlannerUiCatalogParity({
    document,
    requestKey: selectedEntityId
      ? 'runtime.selected-entity-preview'
      : selectedSurfaceId
        ? 'runtime.selected-surface-preview'
        : 'runtime.add-entity-preview',
    policySnapshot,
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
  selectedEntityId?: string,
  selectedSurfaceId?: string,
  policySnapshot?: CatalogPolicySnapshot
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

  if (selectedSurfaceId) {
    const selectedSurfaceExists = document.surfaces.some((surface) => surface.id === selectedSurfaceId);
    if (!selectedSurfaceExists) {
      return {
        status: 'error',
        staleContext: true,
        errorMessage: 'Selection context is stale. Re-select the intended surface and re-preview before applying.'
      };
    }
  }

  const previewResult = derivePreviewCommand(
    document,
    policySnapshot ?? defaultCatalogPolicySnapshot(document),
    selectedEntityId,
    selectedSurfaceId
  );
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

  if (selectedSurfaceId) {
    return {
      status: 'error',
      errorMessage: 'No safe deterministic preview was found for the selected surface.'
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

function deriveSelectedSurfacePreviewCandidates(document: ApartmentDocument, selectedSurfaceId: string): ApartmentCommand[] {
  return deriveSelectedSurfacePreview(document, selectedSurfaceId);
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

function deriveSelectedSurfacePreview(document: ApartmentDocument, selectedSurfaceId: string): ApartmentCommand[] {
  const surface = document.surfaces.find((item) => item.id === selectedSurfaceId);
  if (!surface) return [];
  if (surface.finishState.length === 0) return [];

  const nextColorHex = pickSurfacePreviewColor(surface.kind, surface.finishState[0].colorHex);

  return [
    {
      type: 'update_surface_material',
      surfaceId: surface.id,
      finishState: surface.finishState.map((slotState, index) =>
        index === 0
          ? {
              ...slotState,
              colorHex: nextColorHex
            }
          : { ...slotState }
      )
    }
  ];
}

function pickSurfacePreviewColor(kind: SurfaceKind, currentColorHex?: string): string {
  const [primary, alternate] = SURFACE_PREVIEW_COLOR_PALETTE[kind];
  return normalizeHexColor(currentColorHex) === primary ? alternate : primary;
}

const SURFACE_PREVIEW_COLOR_PALETTE: Record<SurfaceKind, readonly [string, string]> = {
  floor: ['#1d4ed8', '#334155'],
  wall: ['#1d4ed8', '#d9d3c6'],
  ceiling: ['#1d4ed8', '#f8fafc'],
  countertop: ['#1d4ed8', '#64748b'],
  built_in: ['#1d4ed8', '#94a3b8']
} as const;

function normalizeHexColor(colorHex: string | undefined): string | undefined {
  return colorHex ? colorHex.trim().toLowerCase() : undefined;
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

function extractAffectedEntityId(command: ApartmentCommand): string | undefined {
  switch (command.type) {
    case 'add_entity':
      return command.entity.id;
    case 'update_entity_transform':
    case 'replace_entity_asset':
    case 'update_entity_material':
    case 'remove_entity':
      return command.entityId;
    case 'update_surface_material':
      return undefined;
    case 'batch_apply': {
      const last = command.commands[command.commands.length - 1];
      return last ? extractAffectedEntityId(last) : undefined;
    }
    default: {
      const exhaustive: never = command;
      return (exhaustive as { entityId?: string }).entityId;
    }
  }
}

function extractAffectedSurfaceId(command: ApartmentCommand): string | undefined {
  if (command.type === 'update_surface_material') {
    return command.surfaceId;
  }
  return undefined;
}

function describeEntityTitle(document: ApartmentDocument, entity: ApartmentEntity): string {
  const assetName = document.assetCatalog?.find((asset) => asset.id === entity.assetId)?.name ?? entity.assetId;
  return assetName;
}

function describeSurfaceTitle(surface: ApartmentDocument['surfaces'][number]): string {
  return `${capitalizeLabel(surface.kind)} surface`;
}

function capitalizeLabel(value: string): string {
  if (!value) return value;
  return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

function describeCommand(command: ApartmentCommand, document: ApartmentDocument): string {
  switch (command.type) {
    case 'add_entity':
      return `Preview add ${describeEntityTitle(document, command.entity)}`;
    case 'replace_entity_asset':
      return 'Preview asset replacement';
    case 'update_entity_material':
      return 'Preview material change';
    case 'update_entity_transform':
      return 'Preview transform change';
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
    return `Replace ${command.entityId} with asset ${command.assetId}.`;
  }

  if (command.type === 'update_surface_material') {
    return `Update ${command.surfaceId} finish slots.`;
  }

  if (command.type === 'batch_apply') {
    return `${command.commands.length} deterministic edits staged for commit.`;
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

function findSurfaceId(object: THREE.Object3D): string | undefined {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (typeof current.userData.surfaceId === 'string') {
      return current.userData.surfaceId as string;
    }
    current = current.parent;
  }
  return undefined;
}

function findSelectionTarget(object: THREE.Object3D): { entityId?: string; surfaceId?: string } {
  const entityId = findEntityId(object);
  if (entityId) {
    return { entityId };
  }
  const surfaceId = findSurfaceId(object);
  if (surfaceId) {
    return { surfaceId };
  }
  return {};
}
