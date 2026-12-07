// Where a point of the 3D scene falls on the window, in CSS pixels from the top left.
// z is the projected depth: above 1 the point is behind the camera, and between -1 and 1 it is in view.
// The UI loads before three.js, so the scratch vector is cloned from the first point instead of imported.
let scratch;
export function toScreen(point, camera, out = {}) {
  scratch ??= point.clone();
  scratch.copy(point).project(camera);
  out.x = ((scratch.x + 1) * innerWidth) / 2;
  out.y = ((1 - scratch.y) * innerHeight) / 2;
  out.z = scratch.z;
  return out;
}
