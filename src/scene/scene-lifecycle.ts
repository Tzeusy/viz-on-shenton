import * as THREE from 'three';

export interface SceneResourceSummary {
  objectCount: number;
  meshCount: number;
  geometryCount: number;
  materialCount: number;
}

export interface SceneDisposeSummary extends SceneResourceSummary {
  disposedGeometryCount: number;
  disposedMaterialCount: number;
}

export interface SceneDisconnectSummary extends SceneDisposeSummary {
  remainingChildren: number;
}

interface CollectedSceneResources {
  objectCount: number;
  meshCount: number;
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
}

function collectSceneResources(scene: THREE.Scene): CollectedSceneResources {
  let objectCount = 0;
  let meshCount = 0;
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  scene.traverse((object) => {
    objectCount += 1;
    if ((object as THREE.Mesh).isMesh) {
      meshCount += 1;
    }

    const geometry = (object as { geometry?: THREE.BufferGeometry | null }).geometry;
    if (geometry instanceof THREE.BufferGeometry) {
      geometries.add(geometry);
    }

    const material = (object as { material?: THREE.Material | THREE.Material[] | null }).material;
    if (Array.isArray(material)) {
      for (const item of material) {
        if (item instanceof THREE.Material) {
          materials.add(item);
        }
      }
    } else if (material instanceof THREE.Material) {
      materials.add(material);
    }
  });

  return { objectCount, meshCount, geometries, materials };
}

export function summarizeSceneResources(scene: THREE.Scene): SceneResourceSummary {
  const { objectCount, meshCount, geometries, materials } = collectSceneResources(scene);

  return {
    objectCount,
    meshCount,
    geometryCount: geometries.size,
    materialCount: materials.size
  };
}

export function disposeSceneResources(scene: THREE.Scene): SceneDisposeSummary {
  const { objectCount, meshCount, geometries, materials } = collectSceneResources(scene);

  for (const geometry of geometries) {
    geometry.dispose();
  }
  for (const material of materials) {
    material.dispose();
  }

  return {
    objectCount,
    meshCount,
    geometryCount: geometries.size,
    materialCount: materials.size,
    disposedGeometryCount: geometries.size,
    disposedMaterialCount: materials.size
  };
}

export function disconnectScene(scene: THREE.Scene): SceneDisconnectSummary {
  const disposed = disposeSceneResources(scene);
  scene.clear();
  return {
    ...disposed,
    remainingChildren: scene.children.length
  };
}
