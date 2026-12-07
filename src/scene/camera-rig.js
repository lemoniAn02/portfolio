// Moves the camera along the journey: riding the path, out over the sea on the raft, down into the water,
// turning toward an open exhibit, swaying a little and leaning into the bends.
import * as THREE from 'three';
import { clamp, ss } from '../lib/math.js';
import { stationById } from '../data/stations.js';
import { IMMERSION_DEPTH, RAFT_EYE_HEIGHT, SEA_LEVEL, descentProfile, diveProfile, landingProfile, oceanProfile } from './dive.js';
import { floorY, pathXZ } from './terrain.js';

const EYE_HEIGHT = 2.6;
const LOOK_AHEAD = 0.018; // the camera looks at the path this far ahead

export function createCameraRig(camera, { sampleH, anchors, reduceMotion }) {
  // a point on the path at eye height above the floor
  function cameraPoint(progress, target) {
    pathXZ.getPointAt(progress, target);
    target.y = floorY(progress) + EYE_HEIGHT;
    return target;
  }
  const exitDirection = pathXZ.getPointAt(1).sub(pathXZ.getPointAt(0.999)).multiplyScalar(1000);
  const anchorsById = new Map(anchors.map((anchor) => [anchor.id, anchor]));

  const eye = new THREE.Vector3(),
    look = new THREE.Vector3(),
    tangent = new THREE.Vector3(),
    tangentAhead = new THREE.Vector3(),
    oceanLook = new THREE.Vector3(),
    lookAtAnchor = new THREE.Vector3();
  const mouseS = new THREE.Vector2();
  const mouseOrigin = new THREE.Vector2();
  let roll = 0,
    lookW = 0,
    focusedAnchor;

  function update({ progress, openId, time, dt, speed, mouse }) {
    const portrait = camera.aspect < 1;
    cameraPoint(progress, eye);
    const ahead = progress + LOOK_AHEAD;
    cameraPoint(Math.min(1, ahead), look);
    if (ahead > 1) look.addScaledVector(exitDirection, ahead - 1);
    look.y -= portrait ? 3.1 : 1.5;
    const dive = diveProfile(progress);
    const ocean = oceanProfile(progress);
    const seaHeight = SEA_LEVEL + RAFT_EYE_HEIGHT;
    const shore = landingProfile(progress);
    if (shore > 0) {
      const beachHeight = Math.max(seaHeight, sampleH(eye.x, eye.z) + EYE_HEIGHT);
      eye.y += (beachHeight - eye.y) * shore;
    }
    eye.y += (seaHeight - eye.y) * ocean - (RAFT_EYE_HEIGHT + IMMERSION_DEPTH) * dive;
    pathXZ.getTangentAt(progress, tangent);
    if (ocean > 0) {
      oceanLook.copy(eye).addScaledVector(tangent, 18);
      // The gaze tips down into the water during the plunge and settles below eye level at the bottom.
      const surfaceDrop = portrait ? 3.35 : 2.2;
      const drop = surfaceDrop + ((portrait ? 5 : 4) - surfaceDrop) * dive + 8 * descentProfile(progress);
      oceanLook.y = seaHeight - (RAFT_EYE_HEIGHT + IMMERSION_DEPTH) * dive - drop;
      look.lerp(oceanLook, ocean);
    }

    // turn toward the open exhibit while it is near; the one under the sea only once the camera is down there
    const requestedAnchor = anchorsById.get(openId);
    let openLook = 0;
    if (requestedAnchor && !reduceMotion) {
      const station = stationById[requestedAnchor.id];
      const distance = Math.abs(progress - station.t);
      const weight = station.underwater ? dive : 1 - ocean;
      openLook = 0.48 * weight * (1 - ss(0.018, 0.06, distance));
      if (openLook > 0) focusedAnchor = requestedAnchor;
    }
    lookW += (openLook - lookW) * (1 - Math.exp(-dt * 2.5));
    if (lookW > 0.001 && focusedAnchor) {
      lookAtAnchor.copy(focusedAnchor.pos);
      if (!stationById[focusedAnchor.id].underwater) lookAtAnchor.y -= 0.8;
      look.lerp(lookAtAnchor, lookW);
    }

    const motion = reduceMotion ? 0 : 1;
    eye.y += Math.sin(time * 0.8) * 0.1 * motion * (1 - dive);
    mouseS.lerp(mouse ?? mouseOrigin, 1 - Math.exp(-dt * 3));
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.rotateY(-mouseS.x * 0.03 * motion);
    camera.rotateX(mouseS.y * 0.02 * motion);
    // lean into the bends, more the faster the walk
    pathXZ.getTangentAt(Math.min(1, progress + 0.01), tangentAhead);
    const turn = Math.atan2(
      tangent.x * tangentAhead.z - tangent.z * tangentAhead.x,
      tangent.x * tangentAhead.x + tangent.z * tangentAhead.z,
    );
    roll += (clamp(-turn * 4, -0.06, 0.06) * clamp(speed * 18, 0, 1) - roll) * (1 - Math.exp(-dt * 2));
    camera.rotateZ((-mouseS.x * 0.008 + roll) * motion);
    return { dive, ocean };
  }

  return { cameraPoint, update };
}
