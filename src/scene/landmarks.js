// The props at each stop of the journey, from the campfire by the river to the house in the snow, and the hotspot
// anchor every stop's button follows (docs/DEVELOPMENT.md, 정거장 추가).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rr, vnoise } from '../lib/math.js';
import { stationT } from '../data/stations.js';
import { IMMERSION_DEPTH, SEA_LEVEL } from './dive.js';
import { pathXZ } from './terrain.js';
import { color, colored, facePath, hdr, tint } from './props.js';
import { createRoadyRobot } from './roady-robot.js';

const AHEAD = 0.016; // props sit a little past their stop, so they are ahead of the camera when it arrives
const STRIP_STEP = 0.0014; // spacing of tiles laid along the path
const CAMPFIRE_INTENSITY = 42;

export function createLandmarks(scene, kit, { sampleH, stationPos, placeModel, loadModel, crystals }) {
  const { propMat, glow, mesh, pointLight, lantern, instanced } = kit;
  const anchors = [],
    flames = [],
    spinners = [],
    updates = [];

  function hot(id, x, y, z) {
    const anchor = { id, pos: new THREE.Vector3(x, y, z) };
    anchors.push(anchor);
    return anchor;
  }

  // a cluster of candles around a spot beside the path; their flames are drawn as glow points
  const candleGeo = colored(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 6), 0xf2e6cc);
  function candles(t, side, dist, n, spread) {
    const base = stationPos(t, side, dist);
    const items = [];
    for (let i = 0; i < n; i++) {
      const x = base.x + rr(-spread, spread),
        z = base.z + rr(-spread, spread);
      const h = sampleH(x, z);
      items.push({ x, z, h, s: rr(0.7, 1.3) });
      flames.push({ x, y: h + 0.42 * items[i].s + 0.1, z, c: color(0xffd08a), s: 1.6 });
    }
    instanced(candleGeo, propMat, items, (o, d, c) => {
      d.scale.set(o.s, o.s, o.s);
      d.position.y += 0.2 * o.s;
      c.setRGB(1, 1, 1);
    });
  }

  // points along the path from one progress to another, one tile apart
  function pathStrip(from, to, side, dist) {
    const out = [];
    for (let t = from; t <= to; t += STRIP_STEP) out.push(stationPos(t, side, dist));
    return out;
  }

  // picture boards: a framed screenshot standing beside the path, angled toward whoever walks up
  const texLoader = new THREE.TextureLoader();
  function boardAt(t, side, dist, src, w = 4.4) {
    const p = stationPos(t, side, dist);
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = facePath(pathXZ.getTangentAt(t), side);
    scene.add(g);
    const h = (w * 9) / 16;
    const dark = new THREE.MeshBasicMaterial({ color: 0x2a2420 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.34, 0.16), dark);
    frame.position.y = h / 2 + 1.2;
    g.add(frame);
    const tex = texLoader.load(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.25, 1.25) }),
    );
    pic.position.set(0, h / 2 + 1.2, 0.09);
    g.add(pic);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.3, 5), dark);
      leg.position.set(sx * (w / 2 - 0.4), 0.65, -0.05);
      g.add(leg);
    }
    return g;
  }

  // 01 about — campfire by the river
  const t0About = stationT('about') + AHEAD + 0.007,
    campfire = stationPos(t0About, 1, 11);
  let campfireLight;
  {
    const t0 = t0About,
      s = campfire;
    const logG = colored(new THREE.CylinderGeometry(0.14, 0.16, 1.8, 5), 0x4a3426);
    for (let i = 0; i < 3; i++) {
      const l = mesh(logG, propMat, s.x, s.y + 0.15, s.z, 0);
      l.rotation.set(Math.PI / 2, 0, i * 2.1);
    }
    mesh(new THREE.ConeGeometry(0.55, 1.4, 5), hdr(2.6, 1.1, 0.35), s.x, s.y + 0.85, s.z);
    mesh(new THREE.ConeGeometry(0.28, 0.9, 5), hdr(3, 2.2, 0.9), s.x, s.y + 0.95, s.z);
    glow(0xffa050, 3, 0.5, s.x, s.y + 1.4, s.z);
    campfireLight = pointLight(0xffa858, CAMPFIRE_INTENSITY, 34, s.x, s.y + 1.6, s.z);
    const bench = colored(new THREE.BoxGeometry(2.4, 0.3, 0.5), 0x6b4a33);
    for (const [offset, distance] of [
      [-0.004, 12.5],
      [0.004, 12.5],
    ]) {
      const p = stationPos(t0 + offset, 1, distance);
      mesh(bench, propMat, p.x, p.y + 0.15, p.z, p.yaw + 0.25);
    }
    candles(t0, 1, 12, 5, 1.2);
    hot('about', s.x, s.y + 2.7, s.z);
  }
  // 02 awards — trophies on a stone table
  {
    const t0 = stationT('awards') + AHEAD + 0.007,
      s = stationPos(t0, 1, 11),
      tg = pathXZ.getTangentAt(t0);
    mesh(colored(new THREE.BoxGeometry(3.4, 0.5, 1.4), 0x6b5f58), propMat, s.x, s.y + 0.95, s.z, s.yaw + Math.PI / 2);
    mesh(colored(new THREE.BoxGeometry(2.6, 0.8, 1.0), 0x5a4f49), propMat, s.x, s.y + 0.35, s.z, s.yaw + Math.PI / 2);
    const gold = hdr(0.95, 0.74, 0.3),
      dark = new THREE.MeshStandardMaterial({ color: 0x2b2622, flatShading: true, roughness: 0.8 });
    [-1, 0, 1].forEach((k, i) => {
      const h = [0.85, 1.15, 0.95][i],
        x = s.x + tg.x * k * 1.05,
        z = s.z + tg.z * k * 1.05,
        y = s.y + 1.2;
      mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.14, 8), dark, x, y + 0.07, z);
      mesh(new THREE.CylinderGeometry(0.05, 0.08, h * 0.35, 6), gold, x, y + 0.14 + h * 0.17, z);
      mesh(new THREE.CylinderGeometry(0.27 * h, 0.1, h * 0.45, 8), gold, x, y + 0.14 + h * 0.35 + h * 0.22, z);
      glow(0xffd98a, 1.2, 0.3, x, y + 0.45 + h * 0.4, z);
    });
    candles(t0, 1, 12, 4, 1.2);
    hot('awards', s.x, s.y + 3, s.z);
  }
  // 03 skills — the signpost
  {
    const t0 = stationT('skills') + AHEAD,
      sp = stationPos(t0, -1, 8.5);
    mesh(colored(new THREE.CylinderGeometry(0.08, 0.1, 3, 5), 0x6b4a33), propMat, sp.x, sp.y + 1.5, sp.z);
    const board = colored(new THREE.BoxGeometry(1.4, 0.34, 0.08), 0xa87a50);
    mesh(board, propMat, sp.x, sp.y + 2.6, sp.z, sp.yaw + 0.3).position.x += 0.3;
    mesh(board, propMat, sp.x, sp.y + 2.1, sp.z, sp.yaw - 0.4).position.x -= 0.2;
    mesh(board, propMat, sp.x, sp.y + 1.6, sp.z, sp.yaw + 0.05);
    candles(t0, -1, 9.5, 5, 1.2);
    hot('skills', sp.x, sp.y + 3.4, sp.z);
  }
  // 04 ROADY — the wire canyon: crystals, a strip of yellow tactile paving, and the patrol robot
  {
    const t0 = stationT('roady') + AHEAD,
      s = stationPos(t0, 1, 6.5);
    pointLight(0x6fe3ff, 70, 40, s.x, s.y + 2.5, s.z);
    const s2 = stationPos(t0 + 0.03, -1, 6);
    pointLight(0xb08cff, 50, 34, s2.x, s2.y + 2.2, s2.z);
    const big = new THREE.Mesh(crystals.crystalGeo, crystals.crystalMatA);
    big.position.set(s.x, s.y - 0.2, s.z);
    big.scale.set(1.3, 1.5, 1.3);
    big.rotation.z = -0.25;
    scene.add(big);
    const big2 = new THREE.Mesh(crystals.crystalGeo, crystals.crystalMatB);
    big2.position.set(s2.x, s2.y - 0.2, s2.z);
    big2.scale.set(1.1, 1.3, 1.1);
    big2.rotation.z = 0.3;
    scene.add(big2);
    // tactile paving (점자블록): yellow tiles with four raised bars, and a 6×6 dot tile every few metres, like the strip Roady follows
    const pavingMat = new THREE.MeshStandardMaterial({
      color: 0xf0c22c,
      emissive: 0x5a3f06,
      emissiveIntensity: 0.5,
      roughness: 0.85,
      flatShading: true,
    });
    const tileBase = new THREE.BoxGeometry(0.8, 0.06, 0.8);
    tileBase.translate(0, 0.03, 0);
    const barTile = mergeGeometries([
      tileBase,
      ...[-0.26, -0.09, 0.09, 0.26].map((x) => {
        const b = new THREE.BoxGeometry(0.1, 0.04, 0.62);
        b.translate(x, 0.08, 0);
        return b;
      }),
    ]);
    const dotParts = [tileBase];
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 6; j++) {
        const d = new THREE.CylinderGeometry(0.045, 0.055, 0.04, 6);
        d.translate(-0.3 + i * 0.12, 0.08, -0.3 + j * 0.12);
        dotParts.push(d);
      }
    const dotTile = mergeGeometries(dotParts);
    const bars = [],
      dotTiles = [];
    pathStrip(t0 - 0.06, t0 + 0.06, 1, 1.9).forEach((p, k) =>
      (k % 8 === 4 ? dotTiles : bars).push({ x: p.x, z: p.z, h: p.y + 0.01, yaw: p.yaw }),
    );
    const alongPath = (o, d) => {
      d.rotation.y = o.yaw;
    };
    instanced(barTile, pavingMat, bars, alongPath);
    instanced(dotTile, pavingMat, dotTiles, alongPath);
    const logoTex = texLoader.load('img/roady-logo-clear.png'); // no backing plate, so it sits on the body like a decal
    logoTex.colorSpace = THREE.SRGBColorSpace;
    const logoMat = new THREE.MeshBasicMaterial({ map: logoTex, transparent: true });
    const robot = createRoadyRobot(scene, { t0, stationPos, logoMat, anchor: hot('roady', 0, 0, 0) });
    updates.push(robot.update);
    // a standing sign with the Roady wordmark beside the strip
    {
      const sp = stationPos(t0 + 0.008, -1, 3.6);
      const sign = new THREE.Group();
      sign.position.set(sp.x, sp.y, sp.z);
      sign.rotation.y = facePath(pathXZ.getTangentAt(t0 + 0.008), -1);
      scene.add(sign);
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6),
        new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.6 }),
      );
      post.position.y = 1.1;
      sign.add(post);
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.9, 0.06),
        new THREE.MeshBasicMaterial({ color: 0xf4f1ea }),
      );
      plate.position.set(0, 2.1, 0);
      sign.add(plate);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.68), logoMat);
      face.position.set(0, 2.1, 0.035);
      sign.add(face);
    }
    candles(t0, -1, 2.8, 4, 1.1);
    boardAt(t0 + 0.02, -1, 5.4, 'img/roady-1.jpg');
  }
  // 05 King's PaRaid — the royal carriage on a road of stone tiles, the craft cart behind it
  {
    const t0 = stationT('kings') + AHEAD + 0.006,
      side = 1,
      dist = 5.6;
    const tiles = pathStrip(t0 - 0.045, t0 + 0.02, side, dist).map((p) => ({ x: p.x, z: p.z, h: p.y + 0.06, yaw: p.yaw }));
    instanced(colored(new THREE.BoxGeometry(1.1, 0.12, 1.1), 0x9a8a78), propMat, tiles, (o, d, c) => {
      d.rotation.y = o.yaw;
      tint(c, 0.08);
    });
    const c0 = stationPos(t0, side, dist);
    // the real ones: the compact royal carriage with the seated king, the wooden wagon, the revive coffin, the upgrade market stall and the player characters
    placeModel('models/k-carriage.glb', t0 + 0.012, side, dist, { scale: 1.4 });
    placeModel('models/k-king.glb', t0 + 0.012, side, dist, { scale: 1.4, flat: false });
    placeModel('models/k-wagon.glb', t0, side, dist + 0.8, { scale: 1.5, y: 0.75, yaw: Math.PI / 2 });
    placeModel('models/k-coffin.glb', t0 - 0.012, side, dist + 0.6, { y: -0.75 });
    placeModel('models/k-stall.glb', t0 + 0.03, -1, 6.2, { scale: 3, yaw: Math.PI / 2 });
    placeModel('models/k-pickaxe.glb', t0 + 0.027, -1, 4.4, {
      yaw: 0.4,
      setup: (r) => {
        r.rotation.z = 0.6;
      },
    });
    placeModel('models/k-shovel.glb', t0 + 0.029, -1, 4.8, {
      yaw: 1.2,
      setup: (r) => {
        r.rotation.z = -0.5;
      },
    });
    placeModel('models/k-stone.glb', t0 + 0.031, -1, 4.2, { scale: 60 });
    placeModel('models/k-sand.glb', t0 + 0.033, -1, 4.6, { scale: 60 });
    placeModel('models/k-fox-sit.glb', t0 + 0.006, side, 3.2, { scale: 0.013, yaw: Math.PI * 0.7, flat: false });
    placeModel('models/k-rodent-sit.glb', t0 - 0.004, side, 3.0, { scale: 0.013, yaw: Math.PI * 0.3, flat: false });
    placeModel('models/k-rabbit-idle.glb', t0 + 0.034, -1, 3.6, { scale: 0.013, yaw: Math.PI * 1.2, flat: false });
    for (const dx of [-1.6, 1.6]) glow(0xffd39a, 2.4, 0.45, c0.x + dx, c0.y + 2.4, c0.z);
    pointLight(0xffc98a, 30, 28, c0.x, c0.y + 3.2, c0.z);
    const ch = stationPos(t0 + 0.012, side, dist);
    hot('kings', ch.x, ch.y + 3.6, ch.z);
    boardAt(t0 + 0.018, -1, 5.2, 'img/kings-1.jpg');
  }
  // 06 Noddsay — the race raft beached in the snow
  {
    const t0 = stationT('noddsay') + AHEAD,
      b = stationPos(t0 + 0.01, 1, 5.2);
    placeModel('models/n-raft.glb', t0 + 0.01, 1, 5.2, {
      yaw: 0.7,
      y: 0.25,
      setup: (r) => {
        r.rotation.z = 0.06;
      },
    });
    placeModel('models/n-santa.glb', t0 + 0.013, 1, 4.4, { yaw: Math.PI * 0.8, scale: 0.9 }); // Santa, from the map 산타의 눈 내린 밤
    placeModel('models/n-sled.glb', t0 + 0.004, 1, 3.4, { yaw: 0.3, scale: 3, flat: false });
    placeModel('models/n-snowman.glb', t0 - 0.006, -1, 3.4, { yaw: -0.4 });
    placeModel('models/n-snowman2.glb', t0 + 0.03, -1, 4, { yaw: 0.6, scale: 0.9 });
    placeModel('models/n-xmas-tree.glb', t0 + 0.02, 1, 7.5, { scale: 1.8 });
    placeModel('models/n-xmas-tree.glb', t0 - 0.012, -1, 6, { scale: 1.5, yaw: 1 });
    for (const [dt, side, dist, yaw] of [
      [0.021, 1, 6.2, 0.3],
      [0.022, 1, 8.6, 1.2],
      [0.019, 1, 8, 2.4],
    ])
      placeModel('models/n-present.glb', t0 + dt, side, dist, { scale: 1.4, yaw });
    // an item pickup floating over the course
    placeModel('models/n-arrow.glb', t0 - 0.02, -1, 2.2, {
      scale: 0.6,
      y: 1.9,
      flat: false,
      setup: (r) => {
        r.userData.y = r.position.y;
        r.userData.spin = 0.8;
        spinners.push(r);
      },
    });
    candles(t0, -1, 2.8, 5, 1.4);
    hot('noddsay', b.x, b.y + 3.4, b.z);
    boardAt(t0 + 0.018, -1, 5.4, 'img/noddsay-1.jpg');
  }
  // 07 home in the snow (just past the end of the path)
  {
    const end = pathXZ.getPointAt(1),
      tg = pathXZ.getTangentAt(1);
    const hx = end.x + tg.x * 9,
      hz = end.z + tg.z * 9,
      hy = sampleH(hx, hz) - 0.3,
      yaw = Math.atan2(tg.x, tg.z);
    const house = new THREE.Group();
    house.position.set(hx, hy, hz);
    house.rotation.y = yaw + Math.PI;
    scene.add(house); // door faces the traveller
    loadModel('models/n-house.glb', (r) => {
      r.scale.setScalar(1.9);
      house.add(r);
    }); // the winter house from the Christmas map
    const wl = new THREE.PointLight(0xffc27a, 32, 29, 2);
    wl.position.set(0, 3, 5.5);
    house.add(wl);
    const wg = kit.glowSprite(0xffc98a, 4.5, 0.22);
    wg.position.set(0, 2.2, 3.6);
    house.add(wg);
    hot('home', hx, hy + 5.2, hz);
    // snowman, fences and lantern posts along the last stretch
    placeModel('models/n-snowman2.glb', 0.985, 1, 4, { yaw: -0.6 });
    placeModel('models/n-fence.glb', 0.975, 1, 4.2, { scale: 1.3, y: -0.45 });
    placeModel('models/n-fence.glb', 0.975, -1, 4.2, { scale: 1.3, y: -0.45 });
    for (const [t, side] of [
      [0.83, 1],
      [0.9, -1],
      [0.935, 1],
      [0.97, -1],
    ]) {
      const p = stationPos(t, side, 3.2);
      mesh(colored(new THREE.CylinderGeometry(0.07, 0.09, 3, 5), 0x4a3a30), propMat, p.x, p.y + 1.5, p.z);
      lantern(0.3, [1.8, 1.3, 0.7], [0xffd8a8, 2.6, 0.35], p.x, p.y + 3.15, p.z);
    }
    candles(0.985, -1, 2.6, 5, 1.4);
  }

  // Immersed: the hotspot hangs in the water below the raft
  {
    const p = stationPos(stationT('immersed') + 0.014, 1, 0.9);
    hot('immersed', p.x, SEA_LEVEL - IMMERSION_DEPTH - 3, p.z);
  }

  function update(time, dt) {
    for (const o of spinners) {
      o.rotation.y = time * o.userData.spin;
      o.rotation.z = Math.sin(time * 0.7 + o.userData.y) * 0.1;
      o.position.y = o.userData.y + Math.sin(time * 0.9 + o.userData.y) * 0.22;
    }
    for (const fn of updates) fn(time, dt);
    campfireLight.intensity =
      CAMPFIRE_INTENSITY + Math.sin(time * 9) * 5 + Math.sin(time * 23.7) * 4 + (vnoise(time * 6, 1) - 0.5) * 10;
  }

  return { anchors, flames, campfire, update };
}
