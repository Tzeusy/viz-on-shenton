import * as THREE from 'three';

export function createBaseMaterials() {
  return {
    shell: new THREE.MeshStandardMaterial({
      color: 0xe1d6c4,
      roughness: 0.92,
      metalness: 0.02
    }),
    floor: new THREE.MeshStandardMaterial({
      color: 0xb89f86,
      roughness: 0.9,
      metalness: 0.02
    }),
    roomLine: new THREE.LineBasicMaterial({ color: 0x3f4b52 }),
    waypoint: new THREE.MeshStandardMaterial({ color: 0x6a8d73 })
  };
}
