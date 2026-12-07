// Gates on the border between biomes: a wire ring into the cave, sandstone posts into the desert,
// the procession's gate and torches above the sea, and a wooden arch onto the snow shore.
import * as THREE from 'three';
import { rr } from '../lib/math.js';
import { floorY, pathXZ } from './terrain.js';
import { colored } from './props.js';

const RIVER_TO_CAVE = 0.3,
  CAVE_TO_DESERT = 0.545,
  SEA_GATE = 0.696, // just before OCEAN_START in dive.js, where the path meets the sea
  SEA_TORCHES = [0.691, 0.702],
  SNOW_SHORE = 0.848;

export function createGates(scene, kit, { sampleH, stationPos, placeModel }) {
  const { propMat, mesh, lantern } = kit;

  // river → cave: a wire ring over the path
  {
    const t = RIVER_TO_CAVE,
      p = pathXZ.getPointAt(t),
      tg = pathXZ.getTangentAt(t);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(7, 0.3, 5, 20),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.6, 2.0), wireframe: true }),
    );
    ring.position.set(p.x, floorY(t) + 2.2, p.z);
    ring.rotation.y = Math.atan2(tg.x, tg.z);
    scene.add(ring);
  }
  // cave → desert: two sandstone posts with a light on each
  {
    const post = colored(new THREE.BoxGeometry(1.3, 6, 1.3), 0xc8a06c);
    for (const side of [1, -1]) {
      const q = stationPos(CAVE_TO_DESERT, side, 4.6);
      mesh(post, propMat, q.x, q.y + 2.6, q.z, rr(0, 0.4));
      lantern(0.3, [2.2, 1.6, 0.8], [0xffd39a, 4, 0.5], q.x, q.y + 6, q.z);
    }
  }
  // The procession's sandstone gate overlooks the sea where the ocean stretch begins.
  placeModel('models/k-gate.glb', SEA_GATE, 1, 9, { scale: 4, yaw: Math.PI / 2 });
  for (const t of SEA_TORCHES)
    placeModel('models/k-torch.glb', t, 1, 5.4, {
      scale: 2.5,
      setup: (r) => {
        const gl = kit.glowSprite(0xffb070, 3.5, 0.5);
        gl.position.set(0, 1.2, 0);
        r.add(gl);
      },
    });
  // the landing on the snow shore: a wooden arch with two lights hanging from it
  {
    const t = SNOW_SHORE;
    const wood = colored(new THREE.CylinderGeometry(0.16, 0.2, 5.2, 6), 0x5a4634);
    for (const side of [1, -1]) {
      const q = stationPos(t, side, 3.8);
      mesh(wood, propMat, q.x, q.y + 2.4, q.z);
    }
    const p = pathXZ.getPointAt(t),
      tg = pathXZ.getTangentAt(t),
      top = sampleH(p.x, p.z);
    mesh(colored(new THREE.BoxGeometry(8.4, 0.32, 0.32), 0x5a4634), propMat, p.x, top + 4.9, p.z, Math.atan2(tg.x, tg.z));
    for (const off of [-2, 2])
      lantern(0.28, [2.2, 1.6, 0.9], [0xffd8a8, 4.5, 0.55], p.x - tg.z * off, top + 4.2, p.z + tg.x * off);
  }
}
