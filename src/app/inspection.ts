import * as THREE from 'three';

export interface ComputeInspectionPoseOptions {
  targetObject: THREE.Object3D;
  currentCameraPosition: THREE.Vector3;
  cameraFovDeg: number;
  minDistance?: number;
  maxDistance?: number;
  floorClearanceM?: number;
  framingPadding?: number;
}

export interface InspectionPose {
  target: THREE.Vector3;
  position: THREE.Vector3;
  distance: number;
}

const DEFAULT_DIRECTION = Object.freeze({ x: 0.68, y: 0.56, z: 0.47 });

export function computeInspectionPose(options: ComputeInspectionPoseOptions): InspectionPose {
  const minDistance = options.minDistance ?? 2;
  const maxDistance = options.maxDistance ?? 18;
  const floorClearanceM = options.floorClearanceM ?? 0.4;
  const framingPadding = options.framingPadding ?? 1.35;
  const bounds = new THREE.Box3().setFromObject(options.targetObject);
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const radius = Number.isFinite(sphere.radius) && sphere.radius > 0 ? sphere.radius : 0.5;
  const target = sphere.center.clone();
  const fitDistance = fitDistanceForFov(radius, options.cameraFovDeg);
  const distance = THREE.MathUtils.clamp(fitDistance * framingPadding, minDistance, maxDistance);

  const direction = options.currentCameraPosition.clone().sub(target);
  if (direction.lengthSq() < 1e-6 || !Number.isFinite(direction.lengthSq())) {
    direction.set(DEFAULT_DIRECTION.x, DEFAULT_DIRECTION.y, DEFAULT_DIRECTION.z);
    direction.normalize();
  } else {
    direction.normalize();
  }

  const position = target.clone().add(direction.multiplyScalar(distance));
  if (position.y < floorClearanceM) {
    position.y = floorClearanceM;
  }

  const actualDistance = position.distanceTo(target);
  if (actualDistance < minDistance) {
    const correction = position.clone().sub(target).normalize();
    if (correction.lengthSq() < 1e-6 || !Number.isFinite(correction.lengthSq())) {
      correction.set(DEFAULT_DIRECTION.x, DEFAULT_DIRECTION.y, DEFAULT_DIRECTION.z);
      correction.normalize();
    }
    position.copy(target).add(correction.multiplyScalar(minDistance));
    if (position.y < floorClearanceM) {
      position.y = floorClearanceM;
    }
  }

  const maxDistanceAfterAdjustments = position.distanceTo(target);
  if (maxDistanceAfterAdjustments > maxDistance) {
    const offset = position.clone().sub(target);
    if (offset.lengthSq() < 1e-6 || !Number.isFinite(offset.lengthSq())) {
      offset.set(DEFAULT_DIRECTION.x, DEFAULT_DIRECTION.y, DEFAULT_DIRECTION.z);
      offset.normalize();
    } else {
      offset.normalize();
    }
    position.copy(target).add(offset.multiplyScalar(maxDistance));
    if (position.y < floorClearanceM) {
      position.y = floorClearanceM;
    }
  }

  return {
    target,
    position,
    distance: position.distanceTo(target)
  };
}

function fitDistanceForFov(radius: number, cameraFovDeg: number) {
  const fovRad = THREE.MathUtils.degToRad(Math.max(20, Math.min(100, cameraFovDeg)));
  return radius / Math.tan(fovRad / 2);
}
