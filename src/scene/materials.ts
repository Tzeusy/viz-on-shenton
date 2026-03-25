import * as THREE from 'three';
import type { ApartmentDocument, SurfaceKind } from '../domain/apartment-document';

export function createBaseMaterials(document: ApartmentDocument) {
  return {
    shell: new THREE.MeshStandardMaterial({
      color: resolveSurfaceColor(document, 'wall', 0xe1d6c4),
      roughness: 0.92,
      metalness: 0.02
    }),
    ceiling: new THREE.MeshStandardMaterial({
      color: resolveSurfaceColor(document, 'ceiling', 0xe1d6c4),
      roughness: 0.92,
      metalness: 0.02
    }),
    floor: new THREE.MeshStandardMaterial({
      color: resolveSurfaceColor(document, 'floor', 0xb89f86),
      roughness: 0.9,
      metalness: 0.02
    }),
    roomLine: new THREE.LineBasicMaterial({ color: 0x3f4b52 }),
    waypoint: new THREE.MeshStandardMaterial({ color: 0x6a8d73 })
  };
}

function resolveSurfaceColor(document: ApartmentDocument, kind: SurfaceKind, fallback: number): number {
  const materialId = document.materialCatalog?.surfaceDefaults?.[kind];
  if (!materialId) return fallback;
  const material = document.materialCatalog?.entries.find((entry) => entry.id === materialId);
  if (!material?.previewColorHex) return fallback;
  return hexToNumber(material.previewColorHex, fallback);
}

function hexToNumber(hex: string, fallback: number): number {
  const normalized = hex.startsWith('#') ? hex.slice(1) : hex;
  const value = Number.parseInt(normalized, 16);
  return Number.isFinite(value) ? value : fallback;
}
