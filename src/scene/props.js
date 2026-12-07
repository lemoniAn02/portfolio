// Building blocks for the low-poly props: vertex-coloured geometry, the shared prop material,
// glow sprites, instanced scatter and small mesh helpers.
import * as THREE from 'three';
import { rr } from '../lib/math.js';

export const color = (hex) => new THREE.Color(hex);

export function colored(geom, hex) {
  if (geom.index) geom = geom.toNonIndexed();
  const c = color(hex),
    n = geom.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geom;
}

export function cone(r, h, s, y, hex) {
  const g = new THREE.ConeGeometry(r, h, s);
  g.translate(0, y, 0);
  return colored(g, hex);
}

export function cyl(rt, rb, h, s, y, hex) {
  const g = new THREE.CylinderGeometry(rt, rb, h, s);
  g.translate(0, y, 0);
  return colored(g, hex);
}

// a material that glows past white under the bloom pass
export const hdr = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });

// a random brightness around white, for instance colours
export const tint = (c, v) => c.setRGB(1, 1, 1).multiplyScalar(rr(1 - v, 1 + v));

// a canvas drawn once and used as a texture
export function canvasTexture(width, height, draw) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// yaw that turns something beside the path to face it, angled toward whoever walks up
export function facePath(tangent, side) {
  const ox = -tangent.z * side,
    oz = tangent.x * side;
  return Math.atan2(-ox - tangent.x * 0.7, -oz - tangent.z * 0.7);
}

export function createPropKit(scene) {
  const propMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    metalness: 0,
  });

  const glowMap = canvasTexture(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  });
  function glowSprite(color, size, opacity = 0.9) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowMap,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    s.scale.set(size, size, 1);
    return s;
  }
  // a glow sprite placed in the scene
  function glow(color, size, opacity, x, y, z) {
    const s = glowSprite(color, size, opacity);
    s.position.set(x, y, z);
    scene.add(s);
    return s;
  }

  function mesh(g, m, x, y, z, ry = 0, parent = scene) {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    parent.add(o);
    return o;
  }

  function pointLight(color, intensity, distance, x, y, z) {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y, z);
    scene.add(light);
    return light;
  }

  // a glowing octahedron with its halo, for lanterns and gate lights
  function lantern(size, [r, g, b], halo, x, y, z) {
    mesh(new THREE.OctahedronGeometry(size, 0), hdr(r, g, b), x, y, z);
    return glow(...halo, x, y, z);
  }

  // one InstancedMesh for many items: setup(item, transform, colour) places each one
  const dummy = new THREE.Object3D(),
    tone = new THREE.Color();
  function instanced(geom, mat, items, setup) {
    if (!items.length) return null;
    const m = new THREE.InstancedMesh(geom, mat, items.length);
    items.forEach((o, i) => {
      dummy.position.set(o.x, o.h, o.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      tone.setRGB(1, 1, 1);
      setup(o, dummy, tone);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, tone);
    });
    m.frustumCulled = false;
    scene.add(m);
    return m;
  }

  return { propMat, glowSprite, glow, mesh, pointLight, lantern, instanced };
}
