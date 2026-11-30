import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const DEFAULT_VIEW = new THREE.Vector3(.20, .09, 1);
export function visibleBounds(root: THREE.Object3D): THREE.Box3 {
  root.updateWorldMatrix(true, true);
  const result = new THREE.Box3();
  root.traverseVisible(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const geometry = object.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (geometry.boundingBox) result.union(geometry.boundingBox.clone().applyMatrix4(object.matrixWorld));
  });
  return result;
}
export function cameraPose(camera: THREE.PerspectiveCamera, box: THREE.Box3, direction: THREE.Vector3, padding = 1.24, minRadius = 0) {
  if (box.isEmpty()) return null;
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, minRadius, .00001);
  const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
  const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
  const distance = radius / Math.sin(Math.min(vertical, horizontal)) * padding;
  return { target: sphere.center, position: sphere.center.clone().addScaledVector(direction.clone().normalize(), distance) };
}
export function configureCamera(camera: THREE.PerspectiveCamera, controls: OrbitControls, box: THREE.Box3) {
  const radius = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, .00001);
  camera.near = Math.max(radius / 1000, .000001);
  camera.far = radius * 150;
  camera.updateProjectionMatrix();
  controls.minDistance = radius * .2;
  controls.maxDistance = radius * 20;
}
