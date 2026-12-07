// Everything scattered over the land: trees, rocks, river-bank plants, desert props from King's PaRaid,
// the snow forest from Noddsay and the wire crystals of the ROADY canyon.
// The scatter draws from the shared seeded random stream, so the order of the calls below fixes the layout.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rnd, rr, ss, vnoise } from '../lib/math.js';
import { stationT } from '../data/stations.js';
import { OCEAN_START, SEA_LEVEL } from './dive.js';
import { RIVER_LEVEL, TERRAIN_BOUNDS, biome, nearestPath } from './terrain.js';
import { colored, cone, cyl, tint } from './props.js';

const EDGE = { x: 5, z: 4 }; // keep scattered props this far inside the terrain edge

// Random spots on the land that pass fn. Each spot carries its nearest point on the path (np: t, d),
// the biome weights there (w) and the ground height (h). Ground under the sea is skipped.
export function createScatter(sampleH) {
  const { x0, z0, width, depth } = TERRAIN_BOUNDS;
  return function scatter(n, fn) {
    const out = [];
    let tries = 0;
    while (out.length < n && tries < n * 40) {
      tries++;
      const x = rr(x0 + EDGE.x, x0 + width - EDGE.x),
        z = rr(z0 - EDGE.z, z0 - depth + EDGE.z);
      const np = nearestPath(x, z);
      const o = { x, z, np, w: biome(np.t), h: sampleH(x, z) };
      const submerged = o.h < SEA_LEVEL + 0.2 && np.t > OCEAN_START;
      if (!submerged && fn(o)) out.push(o);
    }
    return out;
  };
}

// deals items into n groups in turn, one group per model
function deal(items, n) {
  const groups = Array.from({ length: n }, () => []);
  items.forEach((o, i) => groups[i % n].push(o));
  return groups;
}

// trees grow in groves (noise-gated)
const grove = (o, f, th) => vnoise(o.x * f + 11, o.z * f + 5) > th;

// trees lean a little and sink into the ground in proportion to their size
const treeSetup = (sink, v) => (o, d, c) => {
  d.rotation.set(rr(-0.05, 0.05), rr(0, 6.3), rr(-0.05, 0.05));
  const s = rr(0.7, 2.1);
  d.scale.set(s, s * rr(0.9, 1.3), s);
  d.position.y -= sink * s;
  tint(c, v);
};

// GLB props standing upright at a random heading and size, a little stretched and set into the ground
const upright =
  ({ size: [s0, s1], stretch: [h0, h1], sink, tone, lean = 0 }) =>
  (o, d, c) => {
    if (lean) d.rotation.set(rr(-lean, lean), rr(0, 6.3), rr(-lean, lean));
    else d.rotation.y = rr(0, 6.3);
    const s = rr(s0, s1);
    d.scale.set(s, s * rr(h0, h1), s);
    d.position.y -= sink;
    tint(c, tone);
  };

export function createFlora(kit, { scatter, slopeAt, scatterModel, wireMat, isMobile }) {
  const { propMat, instanced } = kit;
  const K = isMobile ? 0.55 : 1; // fewer props on phones

  const pineGeo = mergeGeometries([
    cyl(0.16, 0.26, 1.5, 5, 0.75, 0x4a3426),
    cone(1.6, 2.7, 7, 2.2, 0x2e6a4e),
    cone(1.25, 2.3, 7, 3.5, 0x357a58),
    cone(0.85, 2.0, 7, 4.7, 0x3d8a62),
  ]);
  const roundTreeGeo = (() => {
    const a = new THREE.IcosahedronGeometry(1.5, 0);
    a.translate(0, 2.7, 0);
    const b = new THREE.IcosahedronGeometry(1.05, 0);
    b.translate(0.9, 3.5, 0.4);
    return mergeGeometries([cyl(0.16, 0.24, 2, 5, 1, 0x4a3426), colored(a, 0x3f8a5c), colored(b, 0x4c9a66)]);
  })();
  const rockGeo = colored(new THREE.DodecahedronGeometry(1, 0), 0xffffff);
  const crystalGeo = (() => {
    const g = new THREE.OctahedronGeometry(1, 0);
    g.scale(0.5, 2.2, 0.5);
    g.translate(0, 1.2, 0);
    return g;
  })();
  const crystalMatA = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.7, 2.1), wireframe: true });
  const crystalMatB = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.9, 2.2), wireframe: true });

  // river valley pines
  instanced(
    pineGeo,
    propMat,
    scatter(
      230 * K,
      (o) =>
        o.w.r > 0.7 &&
        o.np.d > 13 &&
        o.np.d < 170 &&
        slopeAt(o.x, o.z) < 0.5 &&
        grove(o, 0.02, 0.52) &&
        rnd() < 0.6,
    ),
    treeSetup(0.35, 0.14),
  );
  // snow forest: the actual winter trees used in the game's Christmas map
  {
    const snowTrees = deal(
      scatter(
        300 * K,
        (o) =>
          o.w.n > 0.7 &&
          o.np.d > 7 &&
          o.np.d < 150 &&
          slopeAt(o.x, o.z) < 0.55 &&
          grove(o, 0.02, 0.5) &&
          rnd() < 0.75,
      ),
      4,
    );
    const treeSet = upright({ size: [1.1, 2.2], stretch: [0.9, 1.25], sink: 0.1, tone: 0.08, lean: 0.04 });
    scatterModel('models/n-tree-semi1.glb', snowTrees[0], treeSet);
    scatterModel('models/n-tree-white2.glb', snowTrees[1], treeSet);
    scatterModel('models/n-tree-semi2.glb', snowTrees[2], treeSet);
    scatterModel('models/n-tree-green.glb', snowTrees[3], treeSet);
  }
  instanced(
    roundTreeGeo,
    propMat,
    scatter(
      140 * K,
      (o) =>
        o.w.r > 0.7 &&
        o.np.d > 11 &&
        o.np.d < 130 &&
        slopeAt(o.x, o.z) < 0.5 &&
        grove(o, 0.025, 0.55) &&
        rnd() < 0.5,
    ),
    treeSetup(0.3, 0.12),
  );
  // rocks everywhere but the cave, coloured by the biome they sit in
  instanced(
    rockGeo,
    propMat,
    scatter(
      420 * K,
      (o) => o.w.c < 0.5 && o.np.d > 3.5 && o.np.d < 170 && !(o.w.r > 0.5 && o.np.d < 10) && rnd() < 0.6,
    ),
    (o, d, c) => {
      d.rotation.set(rr(0, 3), rr(0, 6.3), rr(0, 3));
      const s = rr(0.5, 2.6);
      d.scale.set(s * rr(0.7, 1.3), s * rr(0.5, 1), s * rr(0.7, 1.3));
      d.position.y -= s * 0.3;
      const w = o.w;
      c.setRGB(0, 0, 0);
      c.r = 0.46 * w.r + 0.33 * w.c + 0.72 * w.s + 0.78 * w.n;
      c.g = 0.47 * w.r + 0.3 * w.c + 0.58 * w.s + 0.8 * w.n;
      c.b = 0.5 * w.r + 0.45 * w.c + 0.42 * w.s + 0.9 * w.n;
      c.multiplyScalar(rr(0.85, 1.15));
    },
  );
  // river banks: bushes, reeds at the water line, rocks half in the water
  const bushGeo = colored(
    (() => {
      const g = new THREE.IcosahedronGeometry(1, 0);
      g.scale(1.3, 0.75, 1.1);
      return g;
    })(),
    0x3f7f55,
  );
  instanced(
    bushGeo,
    propMat,
    scatter(170 * K, (o) => o.w.r > 0.7 && o.np.d > 9.5 && o.np.d < 40 && rnd() < 0.6),
    (o, d, c) => {
      d.rotation.y = rr(0, 6.3);
      const s = rr(0.5, 1.2);
      d.scale.set(s, s, s);
      d.position.y -= 0.15 * s;
      tint(c, 0.15);
    },
  );
  const reedGeo = mergeGeometries(
    [0, 1, 2, 3, 4].map(() => {
      const g = new THREE.ConeGeometry(0.06, rr(1.2, 2.2), 3);
      g.translate(rr(-0.3, 0.3), 0.8, rr(-0.3, 0.3));
      return colored(g, 0x8a9a52);
    }),
  );
  instanced(
    reedGeo,
    propMat,
    scatter(150 * K, (o) => o.w.r > 0.8 && o.np.d > 8.6 && o.np.d < 11.5 && rnd() < 0.7),
    (o, d, c) => {
      d.rotation.y = rr(0, 6.3);
      const s = rr(0.8, 1.4);
      d.scale.set(s, s, s);
      d.position.y = Math.max(o.h, RIVER_LEVEL - 0.3);
      tint(c, 0.15);
    },
  );
  instanced(
    rockGeo,
    propMat,
    scatter(45 * K, (o) => o.w.r > 0.8 && o.np.d > 4 && o.np.d < 9.5 && o.np.t > 0.08 && rnd() < 0.5),
    (o, d, c) => {
      d.rotation.set(rr(0, 3), rr(0, 6.3), rr(0, 3));
      const s = rr(0.6, 1.6);
      d.scale.set(s * 1.3, s * 0.8, s);
      d.position.y = RIVER_LEVEL - 0.35 * s;
      c.setRGB(0.42, 0.44, 0.5).multiplyScalar(rr(0.85, 1.15));
    },
  );
  // desert: the King's PaRaid stage props — sandstone mesas, granite crags and their choppable trees (models/k-*.glb)
  {
    const rocks = deal(
      scatter(72 * K, (o) => o.w.s > 0.7 && o.np.d > 9 && o.np.d < 150 && rnd() < 0.6),
      4,
    );
    const mesaSet = upright({ size: [700, 1300], stretch: [0.8, 1.2], sink: 0.3, tone: 0.1 });
    const cragSet = upright({ size: [350, 650], stretch: [0.8, 1.2], sink: 0.2, tone: 0.1 });
    scatterModel('models/k-mesa-a.glb', rocks[0], mesaSet);
    scatterModel('models/k-mesa-b.glb', rocks[1], mesaSet);
    scatterModel('models/k-crag-a.glb', rocks[2], cragSet);
    scatterModel('models/k-crag-b.glb', rocks[3], cragSet);
    const trees = deal(
      scatter(
        90 * K,
        (o) =>
          o.w.s > 0.7 &&
          o.np.d > 6 &&
          o.np.d < 130 &&
          slopeAt(o.x, o.z) < 0.5 &&
          grove(o, 0.025, 0.5) &&
          rnd() < 0.6,
      ),
      2,
    );
    const treeSet = upright({ size: [120, 180], stretch: [0.9, 1.2], sink: 0.1, tone: 0.1 });
    scatterModel('models/k-pine.glb', trees[0], treeSet, { hide: /Offcut/ });
    scatterModel('models/k-oak.glb', trees[1], treeSet, { hide: /Offcut/ });
  }
  // cave: wire crystals along the path, thickest and largest around the ROADY stop
  const nearRoady = (o, reach) => 1 - ss(0, reach, Math.abs(o.np.t - stationT('roady')));
  const crystalSpot = (o) => o.w.c > 0.8 && o.np.d > 4 && o.np.d < 16 && rnd() < 0.25 + 0.75 * nearRoady(o, 0.09);
  const crystalSetup = (o, d) => {
    d.rotation.set(rr(-0.5, 0.5), rr(0, 6.3), rr(-0.5, 0.5));
    const s = rr(0.3, 0.9) * (1 + 0.7 * nearRoady(o, 0.08));
    d.scale.set(s, s * rr(0.8, 1.4), s);
    d.position.y -= 0.2;
  };
  instanced(crystalGeo, crystalMatA, scatter(70 * K, crystalSpot), crystalSetup);
  instanced(crystalGeo, crystalMatB, scatter(60 * K, crystalSpot), crystalSetup);
  // Larger wireframe formations sit in the canyon walls and frame the walkable strip.
  instanced(
    rockGeo,
    wireMat,
    scatter(150 * K, (o) => o.w.c > 0.6 && o.np.d > 3.5 && o.np.d < 70 && rnd() < 0.6),
    (o, d) => {
      d.rotation.set(rr(0, 3), rr(0, 6.3), rr(0, 3));
      const s = rr(0.8, 3.4);
      d.scale.set(s * rr(0.7, 1.3), s * rr(0.5, 1), s * rr(0.7, 1.3));
      d.position.y -= s * 0.3;
    },
  );
  instanced(
    rockGeo,
    wireMat,
    scatter(18 * K, (o) => o.w.c > 0.85 && o.np.d > 17 && o.np.d < 32),
    (o, d) => {
      const size = rr(4, 8);
      d.rotation.set(rr(-0.3, 0.3), rr(0, Math.PI * 2), rr(-0.35, 0.35));
      d.scale.set(size * 0.8, size * 1.35, size);
      d.position.y -= size * 0.35;
    },
  );

  return { crystalGeo, crystalMatA, crystalMatB };
}
