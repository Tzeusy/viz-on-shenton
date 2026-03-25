import { beforeEach, describe, expect, it, vi } from 'vitest';
import apartmentFixture from '../../public/data/apartment.json';
import { validateApartmentDocument } from '../../src/domain/apartment-document';
import { PREVIEW_POLICY_DRIFT_CODE } from '../../src/app/review-flow';

const runtimeState = vi.hoisted(() => ({
  lastHudState: null as Record<string, unknown> | null,
  lastHudDocument: null as { entities?: unknown[] } | null,
  lastRendererDomElement: null as
    | {
        dispatchPointerDown: (event: { clientX: number; clientY: number }) => void;
      }
    | null
}));

vi.mock('three', () => {
  class Object3D {
    userData: Record<string, unknown> = {};
    parent: Object3D | null = null;
    name = '';
  }

  class Scene extends Object3D {}

  class Vector2 {
    constructor(public x = 0, public y = 0) {}
  }

  class Vector3 {
    constructor(public x = 0, public y = 0, public z = 0) {}

    copy(other: Vector3): this {
      this.x = other.x;
      this.y = other.y;
      this.z = other.z;
      return this;
    }
  }

  class PerspectiveCamera {
    position = new Vector3();
    aspect = 1;

    updateProjectionMatrix(): void {}
  }

  class Raycaster {
    setFromCamera(): void {}

    intersectObjects(objects: Object3D[]): Array<{ object: Object3D }> {
      return objects[0] ? [{ object: objects[0] }] : [];
    }
  }

  class WebGLRenderer {
    domElement: {
      addEventListener: (event: string, handler: (event: { clientX: number; clientY: number }) => void) => void;
      removeEventListener: (event: string) => void;
      getBoundingClientRect: () => { left: number; top: number; width: number; height: number };
      dispatchPointerDown: (event: { clientX: number; clientY: number }) => void;
    };
    shadowMap = { enabled: false };

    constructor() {
      const listeners = new Map<string, (event: { clientX: number; clientY: number }) => void>();
      this.domElement = {
        addEventListener(event, handler) {
          listeners.set(event, handler);
        },
        removeEventListener(event) {
          listeners.delete(event);
        },
        getBoundingClientRect() {
          return { left: 0, top: 0, width: 200, height: 120 };
        },
        dispatchPointerDown(event) {
          listeners.get('pointerdown')?.(event);
        }
      };
      runtimeState.lastRendererDomElement = this.domElement;
    }

    setPixelRatio(): void {}

    setSize(): void {}

    render(): void {}

    dispose(): void {}
  }

  return {
    Object3D,
    Scene,
    Vector2,
    Vector3,
    PerspectiveCamera,
    Raycaster,
    WebGLRenderer
  };
});

vi.mock('three/examples/jsm/controls/OrbitControls.js', () => {
  class OrbitControls {
    target = { copy() {} };
    enableDamping = false;
    maxPolarAngle = 0;
    minDistance = 0;
    maxDistance = 0;

    update(): void {}

    dispose(): void {}
  }

  return { OrbitControls };
});

vi.mock('../../src/scene/build-scene', async () => {
  const THREE = await import('three');

  return {
    buildApartmentScene(document: { surfaces: Array<{ id: string; kind: string; anchorSpaceId?: string }> }, options = {}) {
      const typedOptions = options as { selectedEntityId?: string; selectedSurfaceId?: string };
      const floorSurface = document.surfaces.find((surface) => surface.kind === 'floor') ?? null;
      const floorProxy = new THREE.Object3D();
      floorProxy.userData = floorSurface ? { surfaceId: floorSurface.id } : {};
      floorProxy.name = 'surface:floor';
      const selectedSurface = typedOptions.selectedSurfaceId
        ? document.surfaces.find((surface) => surface.id === typedOptions.selectedSurfaceId) ?? null
        : null;

      return {
        scene: new THREE.Scene(),
        derived: {},
        entityObjects: new Map<string, unknown>(),
        selectableObjects: floorSurface ? [floorProxy] : [],
        previewObjects: [],
        selectionContext: {
          selectedEntityId: typedOptions.selectedEntityId ?? null,
          selectedSurfaceId: selectedSurface?.id ?? null,
          selectedSurfaceKind: (selectedSurface?.kind as string | null) ?? null,
          selectedAnchorSpaceId: selectedSurface?.anchorSpaceId ?? null,
          selectedAssetId: null,
          selectedTargetIdentity: null
        }
      };
    }
  };
});

vi.mock('../../src/ui/hud', () => ({
  renderHud(_container: unknown, document: { entities?: unknown[] }, state: Record<string, unknown>) {
    runtimeState.lastHudDocument = document;
    runtimeState.lastHudState = state;
  }
}));

vi.mock('../../src/scene/scene-lifecycle', () => ({
  disconnectScene() {
    return {
      objectCount: 0,
      geometryCount: 0,
      materialCount: 0,
      textureCount: 0,
      releasedObjects: 0,
      skippedObjects: 0
    };
  }
}));

class FakeElement {
  className = '';
  clientWidth = 320;
  clientHeight = 200;
  children: unknown[] = [];

  replaceChildren(...children: unknown[]): void {
    this.children = children;
  }

  appendChild(child: unknown): void {
    this.children.push(child);
  }
}

class FakeActionButton {
  private onClick: (() => void) | null = null;

  addEventListener(event: string, handler: () => void): void {
    if (event === 'click') {
      this.onClick = handler;
    }
  }

  click(): void {
    this.onClick?.();
  }
}

class FakeTextInput {
  value = '';
  private onKeydown: ((event: { key: string; preventDefault: () => void }) => void) | null = null;
  private onInput: (() => void) | null = null;
  private onChange: (() => void) | null = null;

  addEventListener(event: string, handler: (() => void) | ((event: { key: string; preventDefault: () => void }) => void)): void {
    if (event === 'keydown') {
      this.onKeydown = handler as (event: { key: string; preventDefault: () => void }) => void;
      return;
    }
    if (event === 'input') {
      this.onInput = handler as () => void;
      return;
    }
    if (event === 'change') {
      this.onChange = handler as () => void;
    }
  }

  keydownEnter(): void {
    this.onKeydown?.({ key: 'Enter', preventDefault() {} });
  }

  type(value: string): void {
    this.value = value;
    this.onInput?.();
    this.onChange?.();
  }
}

class FakeHudContainer {
  private readonly buttons = new Map<string, FakeActionButton>();
  private readonly assistantInput = new FakeTextInput();

  constructor(actions: string[]) {
    for (const action of actions) {
      this.buttons.set(action, new FakeActionButton());
    }
  }

  querySelector(selector: string): FakeActionButton | null {
    if (selector === '[data-assistant-input]') {
      return this.assistantInput as unknown as FakeActionButton;
    }
    const match = selector.match(/\[data-action="([^"]+)"\]/);
    if (!match) return null;
    return this.buttons.get(match[1]) ?? null;
  }

  click(action: string): void {
    this.buttons.get(action)?.click();
  }

  setAssistantInput(value: string): void {
    this.assistantInput.type(value);
  }
}

beforeEach(() => {
  runtimeState.lastHudState = null;
  runtimeState.lastHudDocument = null;
  runtimeState.lastRendererDomElement = null;

  const fakeWindow = {
    devicePixelRatio: 1,
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame() {
      return 1;
    },
    cancelAnimationFrame() {}
  };

  const fakeDocument = {
    createElement() {
      return new FakeElement();
    }
  };

  Object.assign(globalThis, {
    window: fakeWindow,
    document: fakeDocument
  });
});

describe('createViewerApp surface targeting', () => {
  it('stages preview for a selected surface target and emits HUD/trace context', async () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const root = new FakeElement();
    const hud = new FakeHudContainer([
      'preview-edit',
      'apply-edit',
      'undo-last',
      'redo-last',
      'assistant-send',
      'clear-selection',
      'recenter-camera'
    ]);
    const inputs: Array<{ type: string; payload: Record<string, unknown> | undefined }> = [];
    const publishes: Array<{ zone: string; payload: Record<string, unknown> }> = [];

    const traceRecorder = {
      recordInput(type: string, payload?: Record<string, unknown>) {
        inputs.push({ type, payload });
      },
      recordZonePublish(zone: string, payload: Record<string, unknown>) {
        publishes.push({ zone, payload });
      },
      recordTiming() {},
      recordMutation() {}
    };

    const { createViewerApp } = await import('../../src/app/create-viewer-app');
    const app = createViewerApp(root as unknown as HTMLElement, hud as unknown as HTMLElement, apartment, {
      traceRecorder: traceRecorder as never
    });

    runtimeState.lastRendererDomElement?.dispatchPointerDown({ clientX: 36, clientY: 22 });
    hud.click('preview-edit');

    const floorSurfaceId = apartment.surfaces.find((surface) => surface.kind === 'floor')?.id;
    const pointerInput = inputs.find((entry) => entry.type === 'viewport.pointerdown');
    const previewInput = inputs.find((entry) => entry.type === 'hud.preview-edit');
    const previewError = publishes.find((entry) => entry.zone === 'runtime.preview_error');
    const selectionContext = publishes
      .filter((entry) => entry.zone === 'runtime.selection_context')
      .at(-1)?.payload as { selectedSurfaceId?: string } | undefined;

    expect(floorSurfaceId).toBeDefined();
    expect(pointerInput?.payload?.selectedSurfaceId).toBe(floorSurfaceId);
    expect(previewInput?.payload?.selectedSurfaceId).toBe(floorSurfaceId);
    expect(previewError).toBeUndefined();
    expect(selectionContext?.selectedSurfaceId).toBe(floorSurfaceId);
    expect(runtimeState.lastHudState?.previewTitle).toBe('Preview surface finish change');
    expect(runtimeState.lastHudState?.previewDetail).toBe(`Update ${floorSurfaceId} finish slots.`);
    expect(runtimeState.lastHudState?.selectedEntityName).toBe('Floor surface');

    app.dispose();
  });

  it('routes assistant alternatives through staged review and approval apply', async () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const root = new FakeElement();
    const hud = new FakeHudContainer([
      'assistant-send',
      'preview-edit',
      'apply-edit',
      'undo-last',
      'redo-last',
      'clear-selection',
      'recenter-camera'
    ]);

    const { createViewerApp } = await import('../../src/app/create-viewer-app');
    const app = createViewerApp(root as unknown as HTMLElement, hud as unknown as HTMLElement, apartment);

    hud.setAssistantInput('put a sofa here');
    hud.click('assistant-send');
    expect(runtimeState.lastHudState?.assistantTitle).toBe('Review required');
    expect(String(runtimeState.lastHudState?.assistantDetail)).toContain('Option 1');

    hud.setAssistantInput('option 1');
    hud.click('assistant-send');
    expect(String(runtimeState.lastHudState?.previewTitle)).toContain('Preview add');

    hud.setAssistantInput('approve it');
    hud.click('assistant-send');
    expect(runtimeState.lastHudState?.assistantTitle).toBe('Applied');
    expect(runtimeState.lastHudDocument?.entities?.length).toBe(1);

    app.dispose();
  });

  it('preserves in-progress assistant draft across HUD rebuilds', async () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const root = new FakeElement();
    const hud = new FakeHudContainer([
      'assistant-send',
      'preview-edit',
      'apply-edit',
      'undo-last',
      'redo-last',
      'clear-selection',
      'recenter-camera'
    ]);

    const { createViewerApp } = await import('../../src/app/create-viewer-app');
    const app = createViewerApp(root as unknown as HTMLElement, hud as unknown as HTMLElement, apartment);

    hud.setAssistantInput('make that sofa');
    hud.click('clear-selection');

    expect(runtimeState.lastHudState?.assistantDraft).toBe('make that sofa');

    app.dispose();
  });

  it('commits apply when the request-cycle policy snapshot revision remains stable', async () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const root = new FakeElement();
    const hud = new FakeHudContainer([
      'preview-edit',
      'apply-edit',
      'undo-last',
      'redo-last',
      'clear-selection',
      'recenter-camera'
    ]);
    const mutations: Array<Record<string, unknown>> = [];
    const publishes: Array<{ zone: string; payload: Record<string, unknown> }> = [];
    let policySnapshot = {
      revisionId: 'catalog-r1',
      approvedAssetIds: (apartment.assetCatalog ?? []).map((asset) => asset.id),
      retiredAssetIds: []
    };

    const traceRecorder = {
      recordInput() {},
      recordZonePublish(zone: string, payload: Record<string, unknown>) {
        publishes.push({ zone, payload });
      },
      recordTiming() {},
      recordMutation(command: Record<string, unknown>) {
        mutations.push(command);
      }
    };

    const { createViewerApp } = await import('../../src/app/create-viewer-app');
    const app = createViewerApp(root as unknown as HTMLElement, hud as unknown as HTMLElement, apartment, {
      traceRecorder: traceRecorder as never,
      catalogPolicySnapshotProvider: () => policySnapshot
    });

    hud.click('preview-edit');
    hud.click('apply-edit');

    expect(mutations).toHaveLength(1);
    expect(publishes.find((entry) => entry.zone === 'runtime.policy_revision_drift')).toBeUndefined();

    app.dispose();
  });

  it('blocks apply with machine-readable non-commit policy-drift reason when revision changes mid-cycle', async () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const root = new FakeElement();
    const hud = new FakeHudContainer([
      'preview-edit',
      'apply-edit',
      'undo-last',
      'redo-last',
      'clear-selection',
      'recenter-camera'
    ]);
    const mutations: Array<Record<string, unknown>> = [];
    const publishes: Array<{ zone: string; payload: Record<string, unknown> }> = [];
    let policySnapshot = {
      revisionId: 'catalog-r1',
      approvedAssetIds: (apartment.assetCatalog ?? []).map((asset) => asset.id),
      retiredAssetIds: []
    };

    const traceRecorder = {
      recordInput() {},
      recordZonePublish(zone: string, payload: Record<string, unknown>) {
        publishes.push({ zone, payload });
      },
      recordTiming() {},
      recordMutation(command: Record<string, unknown>) {
        mutations.push(command);
      }
    };

    const { createViewerApp } = await import('../../src/app/create-viewer-app');
    const app = createViewerApp(root as unknown as HTMLElement, hud as unknown as HTMLElement, apartment, {
      traceRecorder: traceRecorder as never,
      catalogPolicySnapshotProvider: () => policySnapshot
    });

    hud.click('preview-edit');
    policySnapshot = {
      ...policySnapshot,
      revisionId: 'catalog-r2'
    };
    hud.click('apply-edit');

    const driftPublish = publishes.find((entry) => entry.zone === 'runtime.policy_revision_drift');

    expect(mutations).toHaveLength(0);
    expect(driftPublish?.payload).toMatchObject({
      reasonCode: PREVIEW_POLICY_DRIFT_CODE,
      stagedPolicyRevisionId: 'catalog-r1',
      activePolicyRevisionId: 'catalog-r2',
      nonCommit: true
    });
    expect(runtimeState.lastHudState?.previewTitle).toBe('Preview blocked');
    expect(String(runtimeState.lastHudState?.previewDetail)).toContain(
      'No changes were committed because active catalog policy changed during this request cycle.'
    );

    app.dispose();
  });

  it('re-renders rejection state when assistant approval apply fails', async () => {
    const apartment = validateApartmentDocument(apartmentFixture);
    const root = new FakeElement();
    const hud = new FakeHudContainer([
      'assistant-send',
      'preview-edit',
      'apply-edit',
      'undo-last',
      'redo-last',
      'clear-selection',
      'recenter-camera'
    ]);
    let policySnapshot = {
      revisionId: 'catalog-r1',
      approvedAssetIds: (apartment.assetCatalog ?? []).map((asset) => asset.id),
      retiredAssetIds: []
    };

    const { createViewerApp } = await import('../../src/app/create-viewer-app');
    const app = createViewerApp(root as unknown as HTMLElement, hud as unknown as HTMLElement, apartment, {
      catalogPolicySnapshotProvider: () => policySnapshot
    });

    hud.click('preview-edit');
    policySnapshot = {
      ...policySnapshot,
      revisionId: 'catalog-r2'
    };
    hud.setAssistantInput('approve it');
    hud.click('assistant-send');

    expect(runtimeState.lastHudState?.assistantTitle).toBe('Rejected');
    expect(String(runtimeState.lastHudState?.assistantDetail).toLowerCase()).toContain('active catalog policy changed');

    app.dispose();
  });
});
