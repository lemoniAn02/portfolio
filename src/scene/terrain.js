import * as THREE from 'three';
import { clamp, fbm, hash2, lerp, ss, vnoise } from '../lib/math.js';
import { OCEAN_EXTENSION, SEA_LEVEL, landingProfile, oceanDistance, oceanProfile } from './dive.js';
import { color as C } from './props.js';

// the ground mesh covers this rectangle: x from x0 across width, z from z0 back by depth
export const TERRAIN_BOUNDS = { x0: -210, z0: 100, width: 420, depth: 900 + OCEAN_EXTENSION };
const mixC = (a, b, t, out) => out.copy(a).lerp(b, t);

const valleyPath = new THREE.CatmullRomCurve3(
  [
    [0, 0, 0],
    [8, 0, -70],
    [-24, 0, -150],
    [12, 0, -230],
    [-16, 0, -310],
    [20, 0, -390],
    [-12, 0, -470],
    [14, 0, -550],
    [-4, 0, -630],
    [-10, 0, -705],
  ].map((p) => new THREE.Vector3(...p)),
  false,
  'centripetal',
  0.5,
);
const tangentStart = new THREE.Vector3();
export const pathXZ = {
  getPointAt(t, target = new THREE.Vector3()) {
    valleyPath.getPointAt(t, target);
    target.z -= oceanDistance(t);
    return target;
  },
  getTangentAt(t, target = new THREE.Vector3()) {
    this.getPointAt(Math.max(0, t - 0.0005), tangentStart);
    return this.getPointAt(Math.min(1, t + 0.0005), target)
      .sub(tangentStart)
      .normalize();
  },
};
const PN = 900,
  pathS = Array.from({ length: PN + 1 }, (_, i) => pathXZ.getPointAt(i / PN));
export function nearestPath(x, z) {
  let bi = 0,
    bd = 1e18;
  for (let i = 0; i <= PN; i += 12) {
    const p = pathS[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bd) {
      bd = d;
      bi = i;
    }
  }
  const lo = Math.max(0, bi - 12),
    hi = Math.min(PN, bi + 12);
  for (let i = lo; i <= hi; i++) {
    const p = pathS[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bd) {
      bd = d;
      bi = i;
    }
  }
  return { d: Math.sqrt(bd), t: bi / PN };
}
// The river's surface. Land beside the channel stays above it.
export const RIVER_LEVEL = -0.7;
// floor height along the journey: river 0 → cave 5 → desert 2 → snow 9
export const floorY = (p) => 5 * ss(0.27, 0.35, p) - 3 * ss(0.5, 0.56, p) + 7 * ss(0.74, 0.86, p);
export function biome(p) {
  const c1 = ss(0.26, 0.32, p),
    c2 = ss(0.5, 0.56, p),
    c3 = ss(0.72, 0.78, p);
  return { r: 1 - c1, c: c1 - c2, s: c2 - c3, n: c3 };
}
export const BIOMES = ['r', 'c', 's', 'n']; // river, cave, sand (desert), snow
// adds colour c, weighted by w, onto out
export function addWeighted(out, c, w) {
  out.r += c.r * w;
  out.g += c.g * w;
  out.b += c.b * w;
  return out;
}

function terrainH(x, z, np) {
  const p = np.t,
    d = np.d,
    w = biome(p),
    fy = floorY(p);
  const n1 = fbm(x * 0.015, z * 0.015, 4),
    n2 = fbm(x * 0.06 + 7, z * 0.06 + 3, 3);
  const wallStart = 6 * w.r + 4 * w.c + 10 * w.s + 8 * w.n,
    wallEnd = 90 * w.r + 34 * w.c + 130 * w.s + 95 * w.n,
    wallH = 26 * w.r + 54 * w.c + 16 * w.s + 30 * w.n;
  const wall = ss(wallStart, wallEnd, d),
    wall2 = wall * wall;
  let h = fy + wall2 * wallH + (n1 - 0.5) * 2 * (1.4 + 12 * wall) + (n2 - 0.5) * (0.6 + 3 * wall);
  h += w.s * (Math.sin(x * 0.07 + z * 0.045) * 0.5 + 0.5) * 3.2 * (0.3 + wall); // dunes
  h -= w.r * (1 - ss(0, 9, d)) * 3.0; // river channel
  const flat = 1 - ss(2, 8, d);
  h = lerp(h, fy - w.r * 3.0, flat * 0.85); // keep the walkway level
  // Lift low ground beside the channel so the river keeps one clear bank instead of spilling over the grass.
  h = lerp(h, Math.max(h, RIVER_LEVEL + 0.5 + (n2 - 0.5) * 0.5), w.r * ss(6.5, 10, d));
  const seabed = SEA_LEVEL - 30 + (n1 - 0.5) * 7 + (n2 - 0.5) * 2;
  h = lerp(h, seabed, oceanProfile(p));
  const shore = landingProfile(p) * (1 - ss(6, 24, d));
  const landingHeight = lerp(SEA_LEVEL - 2.1, fy - 0.25, ss(0.825, 0.867, p));
  h = lerp(h, landingHeight, shore);
  // Keep open water on either side of the snowy landing.
  const shoreFlanks = ss(0.831, 0.847, p) * (1 - ss(0.883, 0.928, p)) * ss(29, 93, d);
  const islandEdge = ss(0.827, 0.847, p) * ss(132, 205, Math.abs(x));
  h = lerp(h, SEA_LEVEL - 5, Math.max(shoreFlanks, islandEdge));
  return h;
}
const TC = {
  grassA: C(0x2f6b58),
  grassB: C(0x4f9068),
  bank: C(0x5f6a4e),
  bed: C(0x3b4f6a),
  rockA: C(0x3e3a56),
  rockB: C(0x5c5680),
  rockHi: C(0x716e98),
  sandA: C(0xb8925e),
  sandB: C(0xd8b67e),
  trail: C(0x8d7a5a),
  snowA: C(0x8fa3c4),
  snowB: C(0xb9c7dc),
  snowPath: C(0x7f93b4),
  poolA: C(0x18303b),
  poolB: C(0x355b64),
};
const _c1 = new THREE.Color(),
  _c2 = new THREE.Color(),
  _out = new THREE.Color();
function terrainColor(x, z, h, np, out) {
  const p = np.t,
    d = np.d,
    w = biome(p),
    rel = h - floorY(p),
    n = vnoise(x * 0.09, z * 0.09),
    n3 = vnoise(x * 0.4 + 3, z * 0.4);
  out.setRGB(0, 0, 0);
  if (w.r > 0) {
    mixC(TC.grassA, TC.grassB, n, _c1);
    if (rel < -0.6) mixC(TC.bank, TC.bed, ss(-1.2, -2.6, rel), _c1);
    addWeighted(out, _c1, w.r);
  }
  if (w.c > 0) {
    mixC(TC.rockA, TC.rockB, n, _c1);
    _c1.lerp(TC.rockHi, ss(14, 40, rel) * 0.6);
    addWeighted(out, _c1, w.c);
  }
  if (w.s > 0) {
    mixC(TC.sandA, TC.sandB, n, _c1);
    _c1.lerp(TC.trail, (1 - ss(1.5, 4, d)) * 0.6);
    addWeighted(out, _c1, w.s);
  }
  if (w.n > 0) {
    mixC(TC.snowA, TC.snowB, n, _c1);
    _c1.lerp(TC.snowPath, (1 - ss(1.5, 4, d)) * 0.7);
    addWeighted(out, _c1, w.n);
  }
  const ocean = ss(0.03, 0.55, oceanProfile(p));
  if (ocean > 0 && h < SEA_LEVEL + 0.4) {
    const wet = 1 - ss(SEA_LEVEL - 0.2, SEA_LEVEL + 0.4, h);
    out.lerp(mixC(TC.poolA, TC.poolB, n, _c1), ocean * wet);
  }
  const shade = 0.9 + 0.2 * n3;
  out.multiplyScalar(shade);
  return out;
}

export function createTerrain(scene, isMobile) {
  const usesFallingDiagonal = (i, j) => hash2(i * 7 + 1, j * 3 + 5) > 0.5;
  const { x0: TX0, z0: TZ0, width: TW, depth: TD } = TERRAIN_BOUNDS,
    NX = isMobile ? 96 : 150,
    NZ = isMobile ? 285 : 425,
    DX = TW / NX,
    DZ = TD / NZ;
  const Hgrid = new Float32Array((NX + 1) * (NZ + 1));
  function sampleH(x, z) {
    const fi = clamp((x - TX0) / DX, 0, NX - 1e-4);
    const fj = clamp((TZ0 - z) / DZ, 0, NZ - 1e-4);
    const i = Math.floor(fi),
      j = Math.floor(fj);
    const u = fi - i,
      v = fj - j;
    const index = j * (NX + 1) + i;
    const a = Hgrid[index],
      b = Hgrid[index + 1];
    const c = Hgrid[index + NX + 1],
      d = Hgrid[index + NX + 2];
    // Sample the same triangle that was drawn so props stay on the visible surface.
    if (usesFallingDiagonal(i, j)) {
      return v <= u ? a + u * (b - a) + v * (d - b) : a + u * (d - c) + v * (c - a);
    }
    return u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d);
  }
  function slopeAt(x, z) {
    return (
      Math.hypot(sampleH(x + 1.5, z) - sampleH(x - 1.5, z), sampleH(x, z + 1.5) - sampleH(x, z - 1.5)) / 3
    );
  }
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const wireMaterial = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 });
  {
    for (let j = 0; j <= NZ; j++)
      for (let i = 0; i <= NX; i++) {
        const x = TX0 + i * DX,
          z = TZ0 - j * DZ,
          np = nearestPath(x, z);
        Hgrid[j * (NX + 1) + i] = terrainH(x, z, np);
      }
    const tri = NX * NZ * 2,
      pos = new Float32Array(tri * 9),
      col = new Float32Array(tri * 9);
    let k = 0;
    // the cave is drawn as a blueprint: faces go near-black and their edges become glowing lines
    const wireP = [],
      wireC = [],
      seen = new Set(),
      DARK = C(0x0a0a14),
      WLO = C(0x55c8ff),
      WHI = C(0x9b8cff);
    const put = (a, b, c) => {
      // a,b,c = [x,h,z]; make the normal point up
      const ux = b[0] - a[0],
        uz = b[2] - a[2],
        vx = c[0] - a[0],
        vz = c[2] - a[2];
      const ny = uz * vx - ux * vz;
      if (ny < 0) {
        const t = b;
        b = c;
        c = t;
      }
      const cx = (a[0] + b[0] + c[0]) / 3,
        cz = (a[2] + b[2] + c[2]) / 3,
        ch = (a[1] + b[1] + c[1]) / 3;
      const np = nearestPath(cx, cz);
      terrainColor(cx, cz, ch, np, _out);
      const wc = biome(np.t).c;
      if (wc > 0.03) {
        _out.lerp(DARK, wc * 0.94);
        const fy = floorY(np.t);
        for (const [p, q] of [
          [a, b],
          [b, c],
          [c, a],
        ]) {
          const key =
            p[0] < q[0] || (p[0] === q[0] && p[2] < q[2])
              ? p[0] + ',' + p[2] + '|' + q[0] + ',' + q[2]
              : q[0] + ',' + q[2] + '|' + p[0] + ',' + p[2];
          if (seen.has(key)) continue;
          seen.add(key);
          for (const v of [p, q]) {
            wireP.push(v[0], v[1] + 0.04, v[2]);
            _c2
              .copy(WLO)
              .lerp(WHI, ss(2, 30, v[1] - fy))
              .multiplyScalar(wc * 1.2);
            wireC.push(_c2.r, _c2.g, _c2.b);
          }
        }
      }
      for (const v of [a, b, c]) {
        pos[k] = v[0];
        pos[k + 1] = v[1];
        pos[k + 2] = v[2];
        col[k] = _out.r;
        col[k + 1] = _out.g;
        col[k + 2] = _out.b;
        k += 3;
      }
    };
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const x0 = TX0 + i * DX,
          x1 = x0 + DX,
          za = TZ0 - j * DZ,
          zb = za - DZ,
          g = (jj, ii) => Hgrid[jj * (NX + 1) + ii];
        const A = [x0, g(j, i), za],
          B = [x1, g(j, i + 1), za],
          Cc = [x0, g(j + 1, i), zb],
          D = [x1, g(j + 1, i + 1), zb];
        if (usesFallingDiagonal(i, j)) {
          put(A, B, D);
          put(A, D, Cc);
        } else {
          put(A, B, Cc);
          put(B, D, Cc);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, groundMat));
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wireP, 3));
    wg.setAttribute('color', new THREE.Float32BufferAttribute(wireC, 3));
    scene.add(new THREE.LineSegments(wg, wireMaterial));
  }

  function stationPos(t, side, dist) {
    const p = pathXZ.getPointAt(t),
      tg = pathXZ.getTangentAt(t);
    const nx = -tg.z,
      nz = tg.x;
    const x = p.x + nx * side * dist,
      z = p.z + nz * side * dist;
    return { x, z, y: sampleH(x, z), yaw: Math.atan2(tg.x, tg.z) };
  }

  return { sampleH, slopeAt, stationPos, wireMaterial };
}
