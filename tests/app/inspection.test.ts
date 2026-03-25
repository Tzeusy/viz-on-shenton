import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { computeInspectionPose } from '../../src/app/inspection';

describe('computeInspectionPose', () => {
  it('produces stable framing based on target bounds and current view direction', () => {
    const target = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.8));
    target.position.set(2.4, 0.45, -1.3);
    target.updateMatrixWorld(true);

    const pose = computeInspectionPose({
      targetObject: target,
      currentCameraPosition: new THREE.Vector3(5.2, 4.4, 3.8),
      cameraFovDeg: 55
    });

    expect(pose.target.x).toBeCloseTo(2.4, 5);
    expect(pose.target.z).toBeCloseTo(-1.3, 5);
    expect(pose.distance).toBeGreaterThan(2);
    expect(pose.distance).toBeLessThan(12);
  });

  it('enforces collision-safe minimum camera height and distance from target', () => {
    const target = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6));
    target.position.set(0, 0.3, 0);
    target.updateMatrixWorld(true);

    const pose = computeInspectionPose({
      targetObject: target,
      currentCameraPosition: new THREE.Vector3(0.1, 0.02, 0.05),
      cameraFovDeg: 55,
      minDistance: 2.2,
      floorClearanceM: 0.45
    });

    expect(pose.position.y).toBeGreaterThanOrEqual(0.45);
    expect(pose.position.distanceTo(pose.target)).toBeGreaterThanOrEqual(2.2);
  });

  it('keeps distance within maxDistance after floor-clearance adjustment', () => {
    const target = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6));
    target.position.set(0, 0.3, 0);
    target.updateMatrixWorld(true);

    const maxDistance = 0.55;
    const pose = computeInspectionPose({
      targetObject: target,
      currentCameraPosition: new THREE.Vector3(0.01, -2.5, 0.01),
      cameraFovDeg: 55,
      minDistance: 0.2,
      maxDistance,
      floorClearanceM: 0.45
    });

    expect(pose.position.y).toBeGreaterThanOrEqual(0.45);
    expect(pose.position.distanceTo(pose.target)).toBeLessThanOrEqual(maxDistance + 1e-6);
  });
});
