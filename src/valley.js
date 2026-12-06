import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  OCEAN_EXTENSION,
  SEA_LEVEL,
  descentProfile,
  diveProfile,
  landingProfile,
  oceanProfile,
  IMMERSION_DEPTH,
  RAFT_EYE_HEIGHT,
} from './dive.js';
import { createImmersedSea, createSeaLife } from './immersed.js';
import { createModelLoader } from './models.js';
import { clamp, lerp, rnd, rr, ss, vnoise } from './math.js';
import { stationById } from './stations.js';
import { biome, createTerrain, floorY, nearestPath, pathXZ } from './terrain.js';

const ST = (id) => stationById[id].t;
const CAM_H = 2.6;
const RIVER_LEVEL = -0.7;
const AH = 0.016; // Keep exhibits ahead of their stops in the camera's view.
const C = (hex) => new THREE.Color(hex);
const MOBILE_PIXEL_LIMIT = 2_400_000;
const DESKTOP_PIXEL_LIMIT = 4_000_000;
const BLOOM_SCALE = 0.75;

// Mood study, chosen with ?mood=1 or ?mood=2 in the address. Without it the valley looks as it always has.
//  1: the journey starts at night as before, then day breaks into a clear summer noon and ends in dusk and night again
//  2: it stays night, with clearer water, moonlit clouds and a net of moonlight on the stream
const MOOD = new URLSearchParams(location.search).get('mood');
const DAYBREAK = MOOD === '1';
const CLEAR_NIGHT = MOOD === '2';
const MYSTIC_SEA = MOOD !== null; // any mood: the sea turns clear and faintly luminous, above and below the surface

export function createValley(container, { isMobile, reduceMotion }) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', {
    powerPreference: 'high-performance',
    antialias: false,
    stencil: true,
  });
  if (!context) return null;

  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: false });
  const pixelLimit = isMobile ? MOBILE_PIXEL_LIMIT : DESKTOP_PIXEL_LIMIT;
  const maxPixelRatio = isMobile ? 1.3 : 1.6;
  const renderPixelRatio = () =>
    Math.min(devicePixelRatio || 1, maxPixelRatio, Math.sqrt(pixelLimit / (innerWidth * innerHeight)));
  let PR = renderPixelRatio();
  renderer.setPixelRatio(PR);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x35386a, 0.009);
  const camera = new THREE.PerspectiveCamera(isMobile ? 66 : 56, innerWidth / innerHeight, 0.1, 2200);
  const hemi = new THREE.HemisphereLight(0x8a92d6, 0x1e1a2c, 1);
  const moonLight = new THREE.DirectionalLight(0xc9d6ff, 0.9);
  moonLight.position.set(-160, 220, -420);
  scene.add(hemi, moonLight, moonLight.target);

  const { sampleH, slopeAt, stationPos, wireMaterial } = createTerrain(scene, isMobile);
  const models = createModelLoader(scene, stationPos);
  const { loadModel, placeModel, scatterModel } = models;

  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x7d93d6,
    wireframe: true,
    transparent: true,
    opacity: 0.8,
  });

  /* water (river valley only) */
  const waterUniforms = { uTime: { value: 0 }, uLight: { value: 0 } };
  const water = (() => {
    const g = new THREE.PlaneGeometry(300, 380, 52, 66);
    g.rotateX(-Math.PI / 2);
    g.translate(0, RIVER_LEVEL, -90);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color: 0x1d3550,
        roughness: 0.55,
        metalness: 0.1,
        flatShading: true,
        transparent: true,
        opacity: 0.92,
      }),
    );
    // A net of light on the surface, the pattern a clear, shallow stream throws. Off unless a mood turns it on.
    m.material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = waterUniforms.uTime;
      shader.uniforms.uLight = waterUniforms.uLight;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStream;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStream=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime,uLight; varying vec3 vStream;
          float lightNet(vec2 p,float t){ p=mod(p*6.2832,6.2832)-250.; vec2 i=p; float c=1.;
            for(int n=0;n<4;n++){ float tt=t*(1.-3.5/float(n+1)); i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x));
              c+=1./length(vec2(p.x/(sin(i.x+tt)*200.),p.y/(cos(i.y+tt)*200.))); }
            c=1.17-pow(c/4.,1.4); return pow(abs(c),8.); }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          if(uLight>.001){ float net=lightNet(vStream.xz*.085,uTime*.45)+.6*lightNet(vStream.xz*.19+3.,uTime*.6);
            totalEmissiveRadiance+=vec3(.75,1.,.92)*net*uLight*.5; diffuseColor.a=min(1.,diffuseColor.a+net*uLight*.35); }`,
        );
    };
    scene.add(m);
    return m;
  })();
  const waterNight = { color: C(0x1d3550), roughness: 0.55, opacity: 0.92 };
  const waterDay = { color: C(0x2aa3ad), roughness: 0.14, opacity: 0.46 };
  const waterClearNight = { color: C(0x1f5a66), roughness: 0.3, opacity: 0.74 };
  const waterBase = water.geometry.attributes.position.array.slice();
  const seaCenter = pathXZ.getPointAt(ST('immersed'));
  const seaCoast = pathXZ.getPointAt(0.688).z;
  const seaHorizon = pathXZ.getPointAt(1).z - 640;
  const seaMoonDirection = new THREE.Vector3(0.12, 0.15, -1).normalize();
  const seaHorizonColor = C(0x435d78);
  const immersedWater = createImmersedSea(seaCenter, {
    isMobile,
    reduceMotion,
    seaCoast,
    seaHorizon,
    seaMoonDirection,
    seaHorizonColor,
    mystic: MYSTIC_SEA,
  });
  const seaLife = createSeaLife(pathXZ, loadModel, { isMobile, reduceMotion });
  scene.add(immersedWater.group, seaLife.group);

  /* camera curve (rides the floor) */
  function cameraPoint(progress, target) {
    pathXZ.getPointAt(progress, target);
    target.y = floorY(progress) + CAM_H;
    return target;
  }
  const exitDirection = pathXZ.getPointAt(1).sub(pathXZ.getPointAt(0.999)).multiplyScalar(1000);
  /* sky, stars, moon */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        cTop: { value: C(0x10153a) },
        cMid: { value: C(0x2a2e74) },
        cHor: { value: C(0x6b5a8e) },
        cGlow: { value: C(0xb98a86) },
        uDepth: { value: 0 },
        uWaterFog: { value: immersedWater.fog },
        uOcean: { value: 0 },
        uSeaHorizon: { value: seaHorizonColor },
        uSeaMoon: { value: seaMoonDirection },
        uTime: { value: 0 },
        uNight: { value: 1 },
        uSun: { value: new THREE.Vector3(0, 1, 0) },
        uSunColor: { value: C(0xffffff) },
        uSunAmount: { value: 0 },
        uCloudLit: { value: C(0xffffff) },
        uCloudShade: { value: C(0x86aee2) },
        uCloudAmount: { value: 0 },
        uMystic: { value: MYSTIC_SEA ? 1 : 0 },
      },
      vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 cTop,cMid,cHor,cGlow,uWaterFog,uSeaHorizon,uSeaMoon,uSun,uSunColor,uCloudLit,uCloudShade;
      uniform float uDepth,uOcean,uTime,uNight,uSunAmount,uCloudAmount,uMystic; varying vec3 vW;
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.,9.); a*=.5; } return s; }
      void main(){ vec3 d=normalize(vW); float h=d.y;
      vec3 c=mix(cHor,cMid,smoothstep(-.02,.28,h)); c=mix(c,cTop,smoothstep(.22,.85,h));
      float band=exp(-pow((h-.02)*22.,2.)); c=mix(c,cGlow,band*.35);
      float moonside=pow(max(0.,dot(d,normalize(vec3(-.35,.42,-.84)))),8.)*.18; c+=moonside*uNight;
      if(uSunAmount>.001){ float sd=max(0.,dot(d,uSun)); c+=uSunColor*uSunAmount*(pow(sd,9.)*.22+pow(sd,90.)*.5+smoothstep(.9992,.9997,sd)*6.); }
      // cumulus: towers piled up from the horizon, plus loose puffs higher in the sky
      if(uCloudAmount>.01 && h>-.04){ float az=atan(d.x,-d.z); vec2 uv=vec2(az*4.2,h*9.); float drift=uTime*.006;
        float n=fbm(uv*1.25+vec2(drift,0.))*.62+fbm(uv*3.9+vec2(drift*1.7,3.))*.38;
        float mass=smoothstep(.26,.66,fbm(vec2(az*1.7+4.,2.7)));
        float crest=(.05+.34*mass)*(.35+1.3*n);
        float tower=smoothstep(crest,crest-.012,h);
        float billow=fbm(uv*2.6+vec2(drift*1.3,11.));
        float lit=smoothstep(.4,.5,billow*.8+(h/max(crest,.01))*.36);
        vec3 cc=mix(uCloudShade,uCloudLit,lit); cc=mix(cHor,cc,smoothstep(-.03,.07,h));
        c=mix(c,cc,tower*uCloudAmount);
        vec2 pv=vec2(az*3.1+9.,h*13.+2.); float pn=fbm(pv+vec2(drift*2.,0.));
        float puff=smoothstep(.64,.68,pn)*smoothstep(.2,.3,h)*(1.-smoothstep(.5,.72,h));
        float plit=smoothstep(-.01,.03,pn-fbm(pv+vec2(drift*2.,-.16)));
        c=mix(c,mix(uCloudShade,uCloudLit,.35+.65*plit),puff*uCloudAmount*.92); }
      vec3 seaSky=mix(uSeaHorizon,vec3(.009,.019,.047),smoothstep(0.,.63,h));
      seaSky+=vec3(.070,.093,.129)*pow(max(0.,dot(d,uSeaMoon)),36.)*smoothstep(-.03,.12,h);
      c=mix(c,seaSky,uOcean);
      vec3 water=uWaterFog*mix(.64,1.13,smoothstep(-.65,.4,h));
      water=mix(water,uWaterFog*mix(.42,1.,smoothstep(-.75,.02,h)),uMystic);
      float window=pow(max(0.,dot(d,normalize(vec3(.13,.32,-1.)))),5.)*smoothstep(-.48,.46,h);
      float shafts=.52+.24*cos(d.x*29.+h*10.)+.13*cos(d.x*43.-h*17.);
      water+=vec3(.007,.021,.032)*window*shafts;
      gl_FragColor=vec4(mix(c,water,uDepth),1.); }`,
    }),
  );
  scene.add(sky);
  const stars = (() => {
    const n = isMobile ? 900 : 1800,
      p = new Float32Array(n * 3),
      s = new Float32Array(n),
      ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const th = rr(0, Math.PI * 2),
        y = rr(0.03, 1),
        r = Math.sqrt(1 - y * y);
      p[i * 3] = Math.cos(th) * r * 1100;
      p[i * 3 + 1] = y * 1100;
      p[i * 3 + 2] = Math.sin(th) * r * 1100;
      s[i] = rr(1.2, 3.2);
      ph[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(s, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPR: { value: PR }, uNight: { value: 1 } },
      vertexShader: `attribute float aSize,aPhase; uniform float uTime,uPR; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; vA=.55+.45*sin(uTime*(.6+aPhase*1.5)+aPhase*40.); gl_PointSize=aSize*uPR*(.7+.3*vA); }`,
      fragmentShader: `uniform float uNight; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.2,d)*vA*uNight; gl_FragColor=vec4(vec3(.92,.94,1.)*a,a); }`,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  })();
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(26, 14, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.6, 1.35), fog: false }),
  );
  moon.position.set(-430, 520, -1030);
  const valleyMoonPosition = moon.position.clone();
  const oceanMoonPosition = new THREE.Vector3();
  scene.add(moon);

  /* glow sprite texture */
  function glowTex(inner = 'rgba(255,255,255,1)') {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(0.3, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const GLOW = glowTex();
  function glowSprite(color, size, opacity = 0.9) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: GLOW,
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
  const moonGlow = glowSprite(0xdfe6ff, 170, 0.4);
  moonGlow.material.fog = false;
  moonGlow.position.copy(moon.position);
  scene.add(moonGlow);

  /* ───────────────────────── low-poly props (instanced) ───────────────────────── */
  function colored(geom, hex) {
    if (geom.index) geom = geom.toNonIndexed();
    const c = C(hex),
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
  const propMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    metalness: 0,
  });
  function cone(r, h, s, y, hex) {
    const g = new THREE.ConeGeometry(r, h, s);
    g.translate(0, y, 0);
    return colored(g, hex);
  }
  function cyl(rt, rb, h, s, y, hex) {
    const g = new THREE.CylinderGeometry(rt, rb, h, s);
    g.translate(0, y, 0);
    return colored(g, hex);
  }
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
  const candleGeo = colored(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 6), 0xf2e6cc);

  function scatter(n, fn) {
    const out = [];
    let tries = 0;
    while (out.length < n && tries < n * 40) {
      tries++;
      const x = rr(-205, 205),
        z = rr(96, -796 - OCEAN_EXTENSION);
      const np = nearestPath(x, z);
      const o = { x, z, np, w: biome(np.t), h: sampleH(x, z) };
      const submerged = o.h < SEA_LEVEL + 0.2 && np.t > 0.699;
      if (!submerged && fn(o)) out.push(o);
    }
    return out;
  }
  const dummy = new THREE.Object3D(),
    icol = new THREE.Color();
  function instanced(geom, mat, items, setup) {
    if (!items.length) return null;
    const m = new THREE.InstancedMesh(geom, mat, items.length);
    items.forEach((o, i) => {
      dummy.position.set(o.x, o.h, o.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      icol.setRGB(1, 1, 1);
      setup(o, dummy, icol);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, icol);
    });
    m.frustumCulled = false;
    scene.add(m);
    return m;
  }
  const K = isMobile ? 0.55 : 1;
  const tint = (c, v) => c.setRGB(1, 1, 1).multiplyScalar(rr(1 - v, 1 + v));
  // trees grow in groves (noise-gated), lean a little, and sink into the ground
  const grove = (o, f, th) => vnoise(o.x * f + 11, o.z * f + 5) > th;
  const treeSetup = (sink, v) => (o, d, c) => {
    d.rotation.set(rr(-0.05, 0.05), rr(0, 6.3), rr(-0.05, 0.05));
    const s = rr(0.7, 2.1);
    d.scale.set(s, s * rr(0.9, 1.3), s);
    d.position.y -= sink * s;
    tint(c, v);
  };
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
  {
    // snow forest: the actual winter trees used in the game's Christmas map
    const snowItems = scatter(
      300 * K,
      (o) =>
        o.w.n > 0.7 &&
        o.np.d > 7 &&
        o.np.d < 150 &&
        slopeAt(o.x, o.z) < 0.55 &&
        grove(o, 0.02, 0.5) &&
        rnd() < 0.75,
    );
    const groups = [[], [], [], []];
    snowItems.forEach((o, i) => groups[i % 4].push(o));
    const treeSet = (o, d, c) => {
      d.rotation.set(rr(-0.04, 0.04), rr(0, 6.3), rr(-0.04, 0.04));
      const s = rr(1.1, 2.2);
      d.scale.set(s, s * rr(0.9, 1.25), s);
      d.position.y -= 0.1;
      tint(c, 0.08);
    };
    scatterModel('models/n-tree-semi1.glb', groups[0], treeSet);
    scatterModel('models/n-tree-white2.glb', groups[1], treeSet);
    scatterModel('models/n-tree-semi2.glb', groups[2], treeSet);
    scatterModel('models/n-tree-green.glb', groups[3], treeSet);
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
    const rocks = scatter(72 * K, (o) => o.w.s > 0.7 && o.np.d > 9 && o.np.d < 150 && rnd() < 0.6);
    const g = [[], [], [], []];
    rocks.forEach((o, i) => g[i % 4].push(o));
    const mesaSet = (o, d, c) => {
      d.rotation.y = rr(0, 6.3);
      const s = rr(700, 1300);
      d.scale.set(s, s * rr(0.8, 1.2), s);
      d.position.y -= 0.3;
      tint(c, 0.1);
    };
    const cragSet = (o, d, c) => {
      d.rotation.y = rr(0, 6.3);
      const s = rr(350, 650);
      d.scale.set(s, s * rr(0.8, 1.2), s);
      d.position.y -= 0.2;
      tint(c, 0.1);
    };
    scatterModel('models/k-mesa-a.glb', g[0], mesaSet);
    scatterModel('models/k-mesa-b.glb', g[1], mesaSet);
    scatterModel('models/k-crag-a.glb', g[2], cragSet);
    scatterModel('models/k-crag-b.glb', g[3], cragSet);
    const trees = scatter(
      90 * K,
      (o) =>
        o.w.s > 0.7 &&
        o.np.d > 6 &&
        o.np.d < 130 &&
        slopeAt(o.x, o.z) < 0.5 &&
        grove(o, 0.025, 0.5) &&
        rnd() < 0.6,
    );
    const tg = [[], []];
    trees.forEach((o, i) => tg[i % 2].push(o));
    const treeSetK = (o, d, c) => {
      d.rotation.y = rr(0, 6.3);
      const s = rr(120, 180);
      d.scale.set(s, s * rr(0.9, 1.2), s);
      d.position.y -= 0.1;
      tint(c, 0.1);
    };
    scatterModel('models/k-pine.glb', tg[0], treeSetK, { hide: /Offcut/ });
    scatterModel('models/k-oak.glb', tg[1], treeSetK, { hide: /Offcut/ });
  }
  const crystalMatA = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.7, 2.1), wireframe: true });
  const crystalMatB = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.9, 2.2), wireframe: true });
  const crystalSetup = (o, d, c) => {
    d.rotation.set(rr(-0.5, 0.5), rr(0, 6.3), rr(-0.5, 0.5));
    const s = rr(0.3, 0.9) * (1 + 0.7 * (1 - ss(0.0, 0.08, Math.abs(o.np.t - stationById.roady.t))));
    d.scale.set(s, s * rr(0.8, 1.4), s);
    d.position.y -= 0.2;
  };
  instanced(
    crystalGeo,
    crystalMatA,
    scatter(
      70 * K,
      (o) =>
        o.w.c > 0.8 &&
        o.np.d > 4 &&
        o.np.d < 16 &&
        rnd() < 0.25 + 0.75 * (1 - ss(0, 0.09, Math.abs(o.np.t - stationById.roady.t))),
    ),
    crystalSetup,
  );
  instanced(
    crystalGeo,
    crystalMatB,
    scatter(
      60 * K,
      (o) =>
        o.w.c > 0.8 &&
        o.np.d > 4 &&
        o.np.d < 16 &&
        rnd() < 0.25 + 0.75 * (1 - ss(0, 0.09, Math.abs(o.np.t - stationById.roady.t))),
    ),
    crystalSetup,
  );
  // Larger wireframe formations sit in the canyon walls and frame the walkable strip.
  instanced(
    rockGeo,
    wireMat,
    scatter(150 * K, (o) => o.w.c > 0.6 && o.np.d > 3.5 && o.np.d < 70 && rnd() < 0.6),
    (o, d, c) => {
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
    (o, instance) => {
      const size = rr(4, 8);
      instance.rotation.set(rr(-0.3, 0.3), rr(0, Math.PI * 2), rr(-0.35, 0.35));
      instance.scale.set(size * 0.8, size * 1.35, size);
      instance.position.y -= size * 0.35;
    },
  );

  /* ───────────────────────── glowing points: flowers, fireflies, candle flames ───────────────────────── */
  const pointUniforms = {
    uTime: { value: 0 },
    uPR: { value: PR },
    uMouse: { value: new THREE.Vector2(9, 9) },
    uAspect: { value: innerWidth / innerHeight },
    uPush: { value: reduceMotion ? 0.3 : 1 },
    uDisperse: { value: 0 },
    uFogD: { value: 0.009 },
    uAir: { value: 1 },
  };
  function pointsMaterial(petal, drift, sizeMul) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: Object.assign(
        { uPetal: { value: petal }, uDrift: { value: drift }, uSizeMul: { value: sizeMul } },
        pointUniforms,
      ),
      vertexShader: `attribute vec3 color; attribute float aSize,aPhase,aRand; uniform float uTime,uPR,uAspect,uPush,uDisperse,uFogD,uDrift,uSizeMul;
      uniform vec2 uMouse; varying vec3 vColor; varying float vGlow,vFog,vNear;
      void main(){ vec3 p=position; p.x+=sin(uTime*.8+aPhase*6.28)*.08; p.z+=cos(uTime*.7+aPhase*6.28)*.06;
        p+=uDrift*vec3(sin(uTime*.33+aPhase*6.28)*1.6, sin(uTime*.5+aPhase*12.6)*.9, cos(uTime*.29+aPhase*6.28)*1.6);
        p+=uDisperse*(vec3(sin(aPhase*44.),1.,cos(aPhase*31.))*(2.+5.*aRand)+vec3(0.,sin(uTime*1.3+aPhase*20.)*.6,0.));
        vec4 mv=modelViewMatrix*vec4(p,1.); float dist=max(.5,-mv.z);
        vNear=1.-smoothstep(5.,55.,dist);
        float s=aSize*uSizeMul*(.3+.7*vNear)*(1.+uDisperse*.7);
        vec4 clip=projectionMatrix*mv; vec2 ndc=clip.xy/clip.w;
        vec2 dm=(ndc-uMouse)*vec2(uAspect,1.); float md=length(dm);
        float push=(1.-smoothstep(0.,.42,md))*uPush*step(0.,clip.w);
        ndc+=normalize(dm+vec2(1e-4))*push*.13/vec2(uAspect,1.);
        clip.xy=ndc*clip.w; gl_Position=clip; vGlow=push;
        vFog=1.-exp(-dist*uFogD*1.35);
        gl_PointSize=clamp(s*uPR*(260./dist),1.5,70.);
        vColor=color; }`,
      fragmentShader: `uniform float uPetal,uAir; varying vec3 vColor; varying float vGlow,vFog,vNear;
      void main(){ vec2 uv=gl_PointCoord-.5; float r=length(uv)*2.; float ang=atan(uv.y,uv.x);
        float petal=.62+.16*cos(5.*ang); float shape=smoothstep(petal,petal-.35,r);
        float halo=exp(-r*r*3.2)*.6; float core=exp(-r*r*16.)*.9;
        float a=mix(halo+core*.4, shape*.85+core, vNear*uPetal);
        a*=(1.-vFog)*uAir; if(a<.003) discard;
        vec3 col=vColor*(1.+vGlow*1.6)+vec3(.3)*core;
        gl_FragColor=vec4(col*a,a); }`,
    });
  }
  function makePoints(items, mat) {
    const n = items.length,
      p = new Float32Array(n * 3),
      c = new Float32Array(n * 3),
      s = new Float32Array(n),
      ph = new Float32Array(n),
      rd = new Float32Array(n);
    items.forEach((o, i) => {
      p[i * 3] = o.x;
      p[i * 3 + 1] = o.y;
      p[i * 3 + 2] = o.z;
      c[i * 3] = o.c.r;
      c[i * 3 + 1] = o.c.g;
      c[i * 3 + 2] = o.c.b;
      s[i] = o.s;
      ph[i] = rnd();
      rd[i] = rnd();
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(s, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    g.setAttribute('aRand', new THREE.BufferAttribute(rd, 1));
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  }
  const PAL = {
    r: [0xff9ec6, 0x9ff3d2, 0xc9a8ff, 0xfff1a8],
    c: [0x7df2ff, 0xb18cff, 0x8fd0ff],
    s: [0xffd27a, 0xff9a7a, 0xffe9b8],
    n: [0xbfe3ff, 0xfff6e8, 0xd9c8ff],
  };
  const pick = (a) => C(a[Math.floor(rnd() * a.length)]);
  const flowers = scatter(isMobile ? 2800 : 6500, (o) => {
    const w = o.w,
      d = o.np.d;
    if (w.r > 0.5) return d > 9.5 && d < 48 && rnd() < 0.8;
    if (w.c > 0.5) return d > 2.5 && d < 13 && rnd() < 0.5;
    if (w.s > 0.5) return d > 3 && d < 40 && rnd() < 0.35;
    return d > 3 && d < 38 && rnd() < 0.55;
  }).map((o) => {
    const w = o.w;
    const key = w.r > 0.5 ? 'r' : w.c > 0.5 ? 'c' : w.s > 0.5 ? 's' : 'n';
    return { x: o.x, y: o.h + 0.25, z: o.z, c: pick(PAL[key]), s: rr(0.7, 1.5) };
  });
  makePoints(flowers, pointsMaterial(1, 0, 1));
  const fireflies = scatter(isMobile ? 260 : 600, (o) => o.np.d < 30 && rnd() < 0.7).map((o) => ({
    x: o.x,
    y: o.h + rr(1, 5),
    z: o.z,
    c: C(o.w.c > 0.5 ? 0x9fe9ff : 0xffe6a0),
    s: rr(0.5, 0.9),
  }));
  makePoints(fireflies, pointsMaterial(0, 1, 0.7));

  /* ───────────────────────── stations ───────────────────────── */
  let campfireLight, firePos;
  function pointLight(color, intensity, distance, x, y, z) {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y, z);
    scene.add(light);
    return light;
  }
  const flames = [];
  function candles(t, side, dist, n, spread) {
    const base = stationPos(t, side, dist);
    const items = [];
    for (let i = 0; i < n; i++) {
      const x = base.x + rr(-spread, spread),
        z = base.z + rr(-spread, spread);
      const h = sampleH(x, z);
      items.push({ x, z, h, s: rr(0.7, 1.3) });
      flames.push({ x, y: h + 0.42 * items[i].s + 0.1, z, c: C(0xffd08a), s: 1.6 });
    }
    instanced(candleGeo, propMat, items, (o, d, c) => {
      d.scale.set(o.s, o.s, o.s);
      d.position.y += 0.2 * o.s;
      c.setRGB(1, 1, 1);
    });
  }
  const hdr = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
  const mesh = (g, m, x, y, z, ry = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    scene.add(o);
    return o;
  };

  // boat on the river (the start)
  const spinners = [],
    robots = [],
    HOTS = [];
  function hot(id, x, y, z) {
    const anchor = { id, pos: new THREE.Vector3(x, y, z) };
    HOTS.push(anchor);
    return anchor;
  }
  /* picture boards: a framed screenshot standing beside the path, angled toward whoever walks up */
  const texLoader = new THREE.TextureLoader();
  function boardAt(t, side, dist, src, w = 4.4) {
    const p = stationPos(t, side, dist),
      tg = pathXZ.getTangentAt(t);
    const ox = -tg.z * side,
      oz = tg.x * side;
    const dx = -ox - tg.x * 0.7,
      dz = -oz - tg.z * 0.7;
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = Math.atan2(dx, dz);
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

  /* the river boat at the start */
  {
    placeModel('models/n-raft.glb', 0.05, 1, 3.2, {
      yaw: 0.25,
      setup: (r) => {
        r.position.y = RIVER_LEVEL + 0.32;
        water.userData.boat = r;
      },
    }); // the race raft from the game, drifting at the start
    placeModel('models/n-croc.glb', 0.075, -1, 5, {
      scale: 6,
      yaw: Math.PI * 0.6,
      flat: false,
      setup: (r) => {
        r.position.y = RIVER_LEVEL - 0.12;
      },
    });
  } // the river map's crocodile, lurking by the bank
  // 01 about — campfire by the river
  {
    const t0 = ST('about') + AH + 0.007,
      s = stationPos(t0, 1, 11);
    const logG = colored(new THREE.CylinderGeometry(0.14, 0.16, 1.8, 5), 0x4a3426);
    for (let i = 0; i < 3; i++) {
      const l = mesh(logG, propMat, s.x, s.y + 0.15, s.z, 0);
      l.rotation.set(Math.PI / 2, 0, i * 2.1);
    }
    mesh(new THREE.ConeGeometry(0.55, 1.4, 5), hdr(2.6, 1.1, 0.35), s.x, s.y + 0.85, s.z);
    mesh(new THREE.ConeGeometry(0.28, 0.9, 5), hdr(3, 2.2, 0.9), s.x, s.y + 0.95, s.z);
    const fl = glowSprite(0xffa050, 3, 0.5);
    fl.position.set(s.x, s.y + 1.4, s.z);
    scene.add(fl);
    campfireLight = pointLight(0xffa858, 42, 34, s.x, s.y + 1.6, s.z);
    firePos = s;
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
    const t0 = ST('awards') + AH + 0.007,
      s = stationPos(t0, 1, 11),
      tg = pathXZ.getTangentAt(t0);
    mesh(
      colored(new THREE.BoxGeometry(3.4, 0.5, 1.4), 0x6b5f58),
      propMat,
      s.x,
      s.y + 0.95,
      s.z,
      s.yaw + Math.PI / 2,
    );
    mesh(
      colored(new THREE.BoxGeometry(2.6, 0.8, 1.0), 0x5a4f49),
      propMat,
      s.x,
      s.y + 0.35,
      s.z,
      s.yaw + Math.PI / 2,
    );
    const gold = hdr(0.95, 0.74, 0.3),
      dark = new THREE.MeshStandardMaterial({ color: 0x2b2622, flatShading: true, roughness: 0.8 });
    [-1, 0, 1].forEach((k, i) => {
      const h = [0.85, 1.15, 0.95][i],
        x = s.x + tg.x * k * 1.05,
        z = s.z + tg.z * k * 1.05,
        y = s.y + 1.2;
      mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.14, 8), dark, x, y + 0.07, z);
      mesh(new THREE.CylinderGeometry(0.05, 0.08, h * 0.35, 6), gold, x, y + 0.14 + h * 0.17, z);
      mesh(
        new THREE.CylinderGeometry(0.27 * h, 0.1, h * 0.45, 8),
        gold,
        x,
        y + 0.14 + h * 0.35 + h * 0.22,
        z,
      );
      const gl = glowSprite(0xffd98a, 1.2, 0.3);
      gl.position.set(x, y + 0.45 + h * 0.4, z);
      scene.add(gl);
    });
    candles(t0, 1, 12, 4, 1.2);
    hot('awards', s.x, s.y + 3, s.z);
  }
  // 03 skills — the signpost
  {
    const t0 = ST('skills') + AH,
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
    const t0 = ST('roady') + AH,
      s = stationPos(t0, 1, 6.5);
    pointLight(0x6fe3ff, 70, 40, s.x, s.y + 2.5, s.z);
    const s2 = stationPos(t0 + 0.03, -1, 6);
    pointLight(0xb08cff, 50, 34, s2.x, s2.y + 2.2, s2.z);
    const big = new THREE.Mesh(crystalGeo, crystalMatA);
    big.position.set(s.x, s.y - 0.2, s.z);
    big.scale.set(1.3, 1.5, 1.3);
    big.rotation.z = -0.25;
    scene.add(big);
    const big2 = new THREE.Mesh(crystalGeo, crystalMatB);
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
    let k = 0;
    for (let t = t0 - 0.06; t <= t0 + 0.06; t += 0.0014, k++) {
      const p = stationPos(t, 1, 1.9);
      (k % 8 === 4 ? dotTiles : bars).push({ x: p.x, z: p.z, h: p.y + 0.01, yaw: p.yaw });
    }
    instanced(barTile, pavingMat, bars, (o, d, c) => {
      d.rotation.y = o.yaw;
    });
    instanced(dotTile, pavingMat, dotTiles, (o, d, c) => {
      d.rotation.y = o.yaw;
    });
    // Roady itself: white two-tier body, black sensor band with blue LED-matrix eyes, lidar puck, jointed arm with the webcam, blue rims
    const robot = new THREE.Group();
    robot.scale.setScalar(1.6);
    scene.add(robot);
    robot.userData.t0 = t0;
    robots.push(robot);
    const rb = (g, m, x, y, z) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      robot.add(o);
      return o;
    };
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f1ec, emissive: 0x50525c, roughness: 0.7 }),
      black = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.6 }),
      blueRim = new THREE.MeshStandardMaterial({
        color: 0x2a6cff,
        roughness: 0.4,
        emissive: 0x1030a0,
        emissiveIntensity: 0.6,
      });
    rb(new THREE.BoxGeometry(1.0, 0.34, 1.2), white, 0, 0.42, 0);
    rb(new THREE.BoxGeometry(1.0, 0.2, 1.2), black, 0, 0.7, 0);
    rb(new THREE.BoxGeometry(1.08, 0.12, 1.28), white, 0, 0.86, 0);
    for (const x of [-0.28, 0.28])
      rb(new THREE.BoxGeometry(0.2, 0.13, 0.02), hdr(0.35, 0.6, 3.0), x, 0.7, 0.61);
    rb(new THREE.BoxGeometry(0.22, 0.09, 0.02), hdr(0.2, 0.35, 1.6), 0, 0.69, 0.61);
    const smileTex = (() => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const x = c.getContext('2d');
      x.strokeStyle = '#15161c';
      x.lineWidth = 7;
      x.lineCap = 'round';
      x.beginPath();
      x.arc(64, 18, 30, Math.PI * 0.2, Math.PI * 0.8);
      x.stroke();
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    rb(
      new THREE.PlaneGeometry(0.3, 0.15),
      new THREE.MeshBasicMaterial({ map: smileTex, transparent: true }),
      -0.22,
      0.42,
      0.605,
    );
    rb(new THREE.BoxGeometry(0.3, 0.14, 0.08), black, 0.2, 0.36, 0.62);
    rb(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8), black, 0.2, 0.36, 0.68).rotation.x = Math.PI / 2;
    rb(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 16), black, 0.15, 0.97, -0.1);
    rb(
      new THREE.CylinderGeometry(0.16, 0.16, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: 0x333640 }),
      0.15,
      1.03,
      -0.1,
    );
    for (let i = 0; i < 6; i++)
      rb(new THREE.CylinderGeometry(0.045, 0.045, 0.17, 8), white, -0.2, 1.0 + i * 0.17, 0.05);
    rb(new THREE.BoxGeometry(0.18, 0.1, 0.06), black, -0.2, 2.08, 0.08);
    rb(
      new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8),
      new THREE.MeshStandardMaterial({ color: 0x111111 }),
      -0.2,
      2.08,
      0.12,
    ).rotation.x = Math.PI / 2;
    const logoTex = texLoader.load('img/roady-logo.png');
    logoTex.colorSpace = THREE.SRGBColorSpace;
    const logoMat = new THREE.MeshBasicMaterial({ map: logoTex, transparent: true });
    rb(new THREE.PlaneGeometry(0.5, 0.2), logoMat, -0.505, 0.42, 0).rotation.y = -Math.PI / 2;
    rb(new THREE.PlaneGeometry(0.5, 0.2), logoMat, 0.505, 0.42, 0).rotation.y = Math.PI / 2;
    const tyre = new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14);
    tyre.rotateZ(Math.PI / 2);
    const rimG = new THREE.CylinderGeometry(0.13, 0.13, 0.13, 10);
    rimG.rotateZ(Math.PI / 2);
    robot.userData.wheels = [];
    for (const [x, z] of [
      [-0.5, 0.42],
      [0.5, 0.42],
      [-0.5, -0.42],
      [0.5, -0.42],
    ]) {
      const w = rb(tyre, black, x, 0.2, z);
      w.add(new THREE.Mesh(rimG, blueRim));
      robot.userData.wheels.push(w);
    }
    robot.userData.anchor = hot('roady', 0, 0, 0);
    // a standing sign with the Roady wordmark beside the strip
    {
      const sp = stationPos(t0 + 0.008, -1, 3.6),
        tg = pathXZ.getTangentAt(t0 + 0.008);
      const sign = new THREE.Group();
      sign.position.set(sp.x, sp.y, sp.z);
      sign.rotation.y = Math.atan2(-tg.z - 0.7 * tg.x, tg.x - 0.7 * tg.z);
      scene.add(sign); // face the path, angled toward whoever walks up
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.2, 6), black);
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
    const t0 = ST('kings') + AH + 0.006,
      side = 1,
      dist = 5.6;
    const tiles = [];
    for (let t = t0 - 0.045; t <= t0 + 0.02; t += 0.0014) {
      const p = stationPos(t, side, dist);
      tiles.push({ x: p.x, z: p.z, h: p.y + 0.06, yaw: p.yaw });
    }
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
    placeModel('models/k-fox-sit.glb', t0 + 0.006, side, 3.2, {
      scale: 0.013,
      yaw: Math.PI * 0.7,
      flat: false,
    });
    placeModel('models/k-rodent-sit.glb', t0 - 0.004, side, 3.0, {
      scale: 0.013,
      yaw: Math.PI * 0.3,
      flat: false,
    });
    placeModel('models/k-rabbit-idle.glb', t0 + 0.034, -1, 3.6, {
      scale: 0.013,
      yaw: Math.PI * 1.2,
      flat: false,
    });
    for (const dx of [-1.6, 1.6]) {
      const gl = glowSprite(0xffd39a, 2.4, 0.45);
      gl.position.set(c0.x + dx, c0.y + 2.4, c0.z);
      scene.add(gl);
    }
    pointLight(0xffc98a, 30, 28, c0.x, c0.y + 3.2, c0.z);
    {
      const ch = stationPos(t0 + 0.012, side, dist);
      hot('kings', ch.x, ch.y + 3.6, ch.z);
    }
    boardAt(t0 + 0.018, -1, 5.2, 'img/kings-1.jpg');
  }
  // 06 Noddsay — the rowing boat beached in the snow
  {
    const t0 = ST('noddsay') + AH,
      b = stationPos(t0 + 0.01, 1, 5.2);
    placeModel('models/n-raft.glb', t0 + 0.01, 1, 5.2, {
      yaw: 0.7,
      y: 0.25,
      setup: (r) => {
        r.rotation.z = 0.06;
      },
    }); // the race raft, beached in the snow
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
    placeModel('models/n-arrow.glb', t0 - 0.02, -1, 2.2, {
      scale: 0.6,
      y: 1.9,
      flat: false,
      setup: (r) => {
        r.userData.y = r.position.y;
        r.userData.spin = 0.8;
        spinners.push(r);
      },
    }); // an item pickup floating over the course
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
    const wg = glowSprite(0xffc98a, 4.5, 0.22);
    wg.position.set(0, 2.2, 3.6);
    house.add(wg);
    hot('home', hx, hy + 5.2, hz);
    // snowman, fences and lantern posts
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
      mesh(new THREE.OctahedronGeometry(0.3, 0), hdr(1.8, 1.3, 0.7), p.x, p.y + 3.15, p.z);
      const gl = glowSprite(0xffd8a8, 2.6, 0.35);
      gl.position.set(p.x, p.y + 3.15, p.z);
      scene.add(gl);
    }
    candles(0.985, -1, 2.6, 5, 1.4);
  }
  makePoints(flames, pointsMaterial(0, 0, 1));

  /* ───────────────────────── weather: particles tiled around a centre (snow, dust, embers) ───────────────────────── */
  function particles(n, box, vel, color, size, alpha, sway) {
    const a = new Float32Array(n * 3),
      ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      a[i * 3] = rnd();
      a[i * 3 + 1] = rnd();
      a[i * 3 + 2] = rnd();
      ph[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aPos', new THREE.BufferAttribute(a, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPR: pointUniforms.uPR,
        uCenter: { value: new THREE.Vector3() },
        uBox: { value: new THREE.Vector3(...box) },
        uVel: { value: new THREE.Vector3(...vel) },
        uColor: { value: C(color) },
        uSize: { value: size },
        uAlpha: { value: alpha },
        uSway: { value: sway },
      },
      vertexShader: `attribute vec3 aPos; attribute float aPhase; uniform float uTime,uPR,uSize,uSway; uniform vec3 uCenter,uBox,uVel; varying float vA;
        void main(){ vec3 f=fract(aPos+uVel*uTime/uBox-uCenter/uBox); vec3 p=uCenter+(f-.5)*uBox; p.x+=sin(uTime*1.3+aPhase*40.)*uSway; p.z+=cos(uTime*1.1+aPhase*30.)*uSway;
          vec4 mv=modelViewMatrix*vec4(p,1.); float dist=max(.5,-mv.z); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(uSize*uPR*(120./dist),1.,36.);
          vA=smoothstep(0.,.12,f.y)*smoothstep(1.,.88,f.y)*(.6+.4*sin(uTime*3.+aPhase*50.))*(1.-smoothstep(10.,60.,dist)); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.3,d)*vA*uAlpha; if(a<.004) discard; gl_FragColor=vec4(uColor*a,a); }`,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    scene.add(pts);
    return pts;
  }
  const snow = particles(isMobile ? 700 : 1500, [70, 30, 70], [0.6, -2.2, 0.3], 0xeaf2ff, 1.1, 0, 0.4);
  const dust = particles(isMobile ? 200 : 420, [60, 10, 60], [4, 0.3, 1], 0xd9b98a, 0.9, 0, 0.2);
  const embers = particles(50, [1.6, 5, 1.6], [0, 1.6, 0], 0xffa040, 1.2, 0.9, 0.25);
  embers.material.uniforms.uCenter.value.set(firePos.x, firePos.y + 2.6, firePos.z);

  /* birds: a small flock circling over the river valley */
  const birdGeo = (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([0, 0, 0.5, 0, 0, -0.5, -1.2, 0.25, 0, 0, 0, 0.5, 1.2, 0.25, 0, 0, 0, -0.5]),
        3,
      ),
    );
    g.computeVertexNormals();
    return g;
  })();
  const birds = new THREE.InstancedMesh(
    birdGeo,
    new THREE.MeshBasicMaterial({ color: 0x12121f, side: THREE.DoubleSide }),
    isMobile ? 8 : 14,
  );
  birds.frustumCulled = false;
  scene.add(birds);
  const birdOff = Array.from({ length: birds.count }, () => ({
    x: rr(-7, 7),
    y: rr(-2, 2),
    z: rr(-7, 7),
    ph: rr(0, 6.3),
    s: rr(0.8, 1.3),
  }));

  /* fireworks: a few far-off bursts over the valley while the journey waits at its start */
  const FIREWORK_SHELLS = 5,
    FIREWORK_STARS = isMobile ? 60 : 96,
    FIREWORK_TAIL = 4;
  const fireworks = (() => {
    const perShell = FIREWORK_STARS * FIREWORK_TAIL + FIREWORK_TAIL;
    const n = FIREWORK_SHELLS * perShell,
      dir = new Float32Array(n * 3),
      info = new Float32Array(n * 4); // shell, tail lag, random, 1 for the rising rocket
    let k = 0;
    for (let shell = 0; shell < FIREWORK_SHELLS; shell++) {
      for (let star = 0; star <= FIREWORK_STARS; star++) {
        const rocket = star === FIREWORK_STARS;
        const y = rr(-1, 1),
          th = rr(0, 6.283),
          r = Math.sqrt(1 - y * y),
          speed = rr(0.82, 1),
          random = rnd();
        for (let lag = 0; lag < FIREWORK_TAIL; lag++, k++) {
          dir.set([Math.cos(th) * r * speed, y * speed, Math.sin(th) * r * speed], k * 3);
          info.set([shell, lag / FIREWORK_TAIL, random, rocket ? 1 : 0], k * 4);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
    const shells = Array.from({ length: FIREWORK_SHELLS }, () => ({
      origin: new THREE.Vector3(),
      look: new THREE.Vector4(1, 1, 1, 0), // colour, radius
      look2: new THREE.Vector4(1, 1, 1, 0), // second colour, droop
      clock: new THREE.Vector3(-99, 1, 1), // launch time, rise, life
    }));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPR: { value: PR },
        uFade: { value: 0 },
        uOrigin: { value: shells.map((shell) => shell.origin) },
        uLook: { value: shells.map((shell) => shell.look) },
        uLook2: { value: shells.map((shell) => shell.look2) },
        uClock: { value: shells.map((shell) => shell.clock) },
      },
      vertexShader: `attribute vec4 aInfo; uniform float uTime,uPR,uFade; uniform vec3 uOrigin[${FIREWORK_SHELLS}],uClock[${FIREWORK_SHELLS}];
      uniform vec4 uLook[${FIREWORK_SHELLS}],uLook2[${FIREWORK_SHELLS}]; varying vec4 vColor;
      void main(){ int i=int(aInfo.x+.5); vec3 clock=uClock[i]; float t=uTime-clock.x-aInfo.y*.16; vec3 p=uOrigin[i]; float a=0.,size=0.; vec3 col=uLook[i].rgb;
        if(aInfo.w>.5){ // the rocket climbing to where it bursts
          float u=clamp(t/clock.y,0.,1.); p.y-=(1.-u)*(1.-u)*90.; p.x+=sin(u*9.+aInfo.z*6.)*1.2*(1.-u);
          a=step(0.,t)*step(t,clock.y)*(1.-aInfo.y)*.7; size=4.6; col=vec3(1.,.86,.62);
        } else { float u=(t-clock.y)/clock.z;
          if(u>0. && u<1.){ float out_=1.-exp(-u*4.4); p+=position*uLook[i].a*out_; p.y-=uLook2[i].a*u*u;
            float twinkle=mix(1.,.55+.45*sin(uTime*(14.+aInfo.z*22.)+aInfo.z*40.),smoothstep(.35,.8,u));
            a=pow(1.-u,1.25)*twinkle*(1.-aInfo.y*.7); size=mix(9.,4.,u)*(1.-aInfo.y*.45);
            col=mix(uLook[i].rgb,uLook2[i].rgb,step(.5,aInfo.z)); col=mix(vec3(1.),col,smoothstep(0.,.12,u)); } }
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*uPR*clamp(430./max(60.,-mv.z),.8,3.);
        vColor=vec4(col,a*uFade); }`,
      fragmentShader: `varying vec4 vColor; void main(){ if(vColor.a<.004) discard; float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,d); a*=a*vColor.a; gl_FragColor=vec4(vColor.rgb*a*2.6,a); }`,
    });
    const points = new THREE.Points(g, m);
    points.frustumCulled = false;
    scene.add(points);
    const flashes = shells.map(() => {
      const flash = glowSprite(0xffffff, 1, 0);
      flash.material.fog = false;
      scene.add(flash);
      return flash;
    });
    return { points, shells, flashes, next: 1.4, cursor: 0 };
  })();
  const FIREWORK_COLORS = [
    [0xffb37a, 0xffe3a8],
    [0xff8fb8, 0xffd0e4],
    [0x9fe8d6, 0xe6fff6],
    [0xb9a4ff, 0xffc4ec],
    [0xffd27a, 0xff9a6a],
    [0x8fc8ff, 0xe4f1ff],
  ];
  function updateFireworks(progress, time, daylight) {
    // They belong to the night at the start: gone once the walk begins, and never against a daytime sky.
    const fade = reduceMotion ? 0 : (1 - ss(0.03, 0.09, progress)) * (1 - daylight);
    fireworks.points.visible = fade > 0.01;
    if (!fireworks.points.visible) {
      for (const flash of fireworks.flashes) flash.visible = false;
      return;
    }
    if (time > fireworks.next) {
      const index = fireworks.cursor++ % FIREWORK_SHELLS,
        shell = fireworks.shells[index],
        flash = fireworks.flashes[index];
      const [a, b] = FIREWORK_COLORS[Math.floor(rnd() * FIREWORK_COLORS.length)];
      shell.origin.set(rr(-200, 200), rr(70, 125), rr(-500, -390));
      icol.set(a);
      shell.look.set(icol.r, icol.g, icol.b, rr(34, 60));
      icol.set(rnd() < 0.5 ? a : b);
      shell.look2.set(icol.r, icol.g, icol.b, rr(8, 26));
      shell.clock.set(time, rr(0.9, 1.3), rr(2.2, 3.2));
      flash.material.color.set(a);
      flash.position.copy(shell.origin);
      fireworks.next = time + (rnd() < 0.3 ? rr(0.25, 0.6) : rr(1.3, 3.2));
    }
    fireworks.points.material.uniforms.uTime.value = time;
    fireworks.points.material.uniforms.uFade.value = fade;
    fireworks.shells.forEach((shell, index) => {
      const u = (time - shell.clock.x - shell.clock.y) / shell.clock.z,
        flash = fireworks.flashes[index];
      flash.visible = u > 0 && u < 1;
      if (!flash.visible) return;
      flash.material.opacity = 0.16 * Math.exp(-u * 5) * fade;
      flash.scale.setScalar(shell.look.w * (1.5 + u * 1.2));
    });
  }

  /* shooting stars: a streak sprite that crosses the sky now and then */
  const streakTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 32;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.8, 'rgba(255,255,255,.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 32);
    const v = x.createLinearGradient(0, 0, 0, 32);
    v.addColorStop(0, 'rgba(0,0,0,1)');
    v.addColorStop(0.5, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out';
    x.fillStyle = v;
    x.fillRect(0, 0, 256, 32);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const shoot = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: streakTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  shoot.scale.set(46, 2.2, 1);
  scene.add(shoot);
  let shootT = -1,
    nextShoot = 5;
  const shootFrom = new THREE.Vector3(),
    shootDir = new THREE.Vector3(),
    _s1 = new THREE.Vector3(),
    _s2 = new THREE.Vector3();

  /* gates mark the border of each biome */
  {
    let t = 0.3,
      p = pathXZ.getPointAt(t),
      tg = pathXZ.getTangentAt(t); // river → cave: a wire ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(7, 0.3, 5, 20),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.6, 2.0), wireframe: true }),
    );
    ring.position.set(p.x, floorY(t) + 2.2, p.z);
    ring.rotation.y = Math.atan2(tg.x, tg.z);
    scene.add(ring);
    t = 0.545;
    const post = colored(new THREE.BoxGeometry(1.3, 6, 1.3), 0xc8a06c); // cave → desert: two sandstone posts
    for (const side of [1, -1]) {
      const q = stationPos(t, side, 4.6);
      mesh(post, propMat, q.x, q.y + 2.6, q.z, rr(0, 0.4));
      mesh(new THREE.OctahedronGeometry(0.3, 0), hdr(2.2, 1.6, 0.8), q.x, q.y + 6, q.z);
      const gl = glowSprite(0xffd39a, 4, 0.5);
      gl.position.set(q.x, q.y + 6, q.z);
      scene.add(gl);
    }
    // The procession's sandstone gate overlooks the sea and the landing marks the snow shore.
    placeModel('models/k-gate.glb', 0.696, 1, 9, { scale: 4, yaw: Math.PI / 2 });
    for (const [t, side] of [
      [0.691, 1],
      [0.702, 1],
    ])
      placeModel('models/k-torch.glb', t, side, 5.4, {
        scale: 2.5,
        setup: (r) => {
          const gl = glowSprite(0xffb070, 3.5, 0.5);
          gl.position.set(0, 1.2, 0);
          r.add(gl);
        },
      });
    t = 0.848;
    const wood = colored(new THREE.CylinderGeometry(0.16, 0.2, 5.2, 6), 0x5a4634);
    for (const side of [1, -1]) {
      const q = stationPos(t, side, 3.8);
      mesh(wood, propMat, q.x, q.y + 2.4, q.z);
    }
    p = pathXZ.getPointAt(t);
    tg = pathXZ.getTangentAt(t);
    mesh(
      colored(new THREE.BoxGeometry(8.4, 0.32, 0.32), 0x5a4634),
      propMat,
      p.x,
      sampleH(p.x, p.z) + 4.9,
      p.z,
      Math.atan2(tg.x, tg.z),
    );
    for (const off of [-2, 2]) {
      const nx = -tg.z * off,
        nz = tg.x * off;
      const x = p.x + nx,
        z = p.z + nz,
        y = sampleH(p.x, p.z) + 4.2;
      mesh(new THREE.OctahedronGeometry(0.28, 0), hdr(2.2, 1.6, 0.9), x, y, z);
      const gl = glowSprite(0xffd8a8, 4.5, 0.55);
      gl.position.set(x, y, z);
      scene.add(gl);
    }
  }

  /* guide wisp: a small light that leads the way */
  const wisp = new THREE.Group();
  const wispCore = glowSprite(0xcdefff, 0.4, 0.65);
  wisp.add(wispCore);
  const wispLight = new THREE.PointLight(0xa6e4ff, 2.4, 12, 2);
  wisp.add(wispLight);
  scene.add(wisp);

  const diveAnchor = stationPos(ST('immersed') + 0.014, 1, 0.9);
  hot('immersed', diveAnchor.x, SEA_LEVEL - IMMERSION_DEPTH - 3, diveAnchor.z);

  /* ───────────────────────── post ───────────────────────── */
  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(innerWidth, innerHeight, {
      type: THREE.HalfFloatType,
      samples: 2,
    }),
  );
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(innerWidth / 2, innerHeight / 2),
    isMobile ? 0.28 : 0.34,
    0.5,
    0.9,
  );
  composer.addPass(bloom);
  const finalPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0 }, uAberr: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVig,uAberr; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 c=vUv-.5; float d=length(c)*1.4142; vec2 off=c*(.002+uAberr*.01)*d;
        float r=texture2D(tDiffuse,vUv+off).r, g=texture2D(tDiffuse,vUv).g, b=texture2D(tDiffuse,vUv-off).b; vec3 col=vec3(r,g,b);
        float vig=1.-smoothstep(.5,1.35-.4*uVig,d); col*=mix(.42,1.,vig);
        col+=(hash(gl_FragCoord.xy+fract(uTime)*7.)-.5)*.006;
        gl_FragColor=vec4(col,1.); }`,
  });
  composer.addPass(finalPass);
  composer.addPass(new OutputPass());
  resize();

  // d is daylight: it takes over from the river valley's night once the journey is under way (DAYBREAK only).
  const BIOMES = ['d', 'r', 'c', 's', 'n'];
  const NIGHT_SKY = { top: C(0x10153a), mid: C(0x2a2e74), hor: C(0x6b5a8e), glow: C(0xb98a86) };
  const MOONLIGHT = { color: C(0xc9d6ff), glare: 0, dir: new THREE.Vector3(-160, 220, -420).normalize() };
  const SKY = {
    d: { top: C(0x0b3fae), mid: C(0x2f86e6), hor: C(0xaee0f8), glow: C(0xffffff) },
    r: NIGHT_SKY,
    c: NIGHT_SKY,
    s: DAYBREAK ? { top: C(0x26317e), mid: C(0x8a67aa), hor: C(0xffa873), glow: C(0xffd9a0) } : NIGHT_SKY,
    n: NIGHT_SKY,
  };
  const moonCloud = { lit: C(0x7f88cc), shade: C(0x2c3170), amount: CLEAR_NIGHT ? 0.55 : 0 };
  const CLOUD = {
    d: { lit: C(0xffffff), shade: C(0x86aee2), amount: 1 },
    r: moonCloud,
    c: moonCloud,
    s: DAYBREAK ? { lit: C(0xf2a07c), shade: C(0x6a4f90), amount: 0.72 } : moonCloud,
    n: moonCloud,
  };
  const SUN = {
    d: { color: C(0xfff1d6), light: 3, glare: 1, dir: new THREE.Vector3(-0.42, 0.78, -0.46).normalize() },
    r: { ...MOONLIGHT, light: 0.9 },
    c: { ...MOONLIGHT, light: 0.1 },
    s: DAYBREAK
      ? { color: C(0xffa970), light: 1.7, glare: 0.9, dir: new THREE.Vector3(-0.22, 0.1, -0.97).normalize() }
      : { ...MOONLIGHT, light: 0.9 },
    n: { ...MOONLIGHT, light: 0.9 },
  };
  const FOG = {
    d: [C(0x8cc4ee), 0.0021],
    r: [C(0x35386a), 0.0066],
    c: [C(0x141226), 0.0105],
    s: DAYBREAK ? [C(0xd99a84), 0.0056] : [C(0x5a4458), 0.0058],
    n: [C(0x33405f), 0.0076],
  };
  const HEMI = {
    d: C(0xcfe6ff),
    r: C(0x8a92d6),
    c: C(0x6a62b0),
    s: DAYBREAK ? C(0xe2a98c) : C(0xd0a888),
    n: C(0x9aa8e0),
  };
  const HEMI_LEVEL = { d: 0.95, r: 1.05, c: 0.3, s: 1.2, n: 0.75 };
  const NIGHT_GROUND = C(0x1e1a2c);
  const GROUND = {
    d: C(0x5f8a4a),
    r: NIGHT_GROUND,
    c: NIGHT_GROUND,
    s: DAYBREAK ? C(0x5a3a34) : NIGHT_GROUND,
    n: NIGHT_GROUND,
  };
  const blend = (out, w, table, key) => {
    out.setRGB(0, 0, 0);
    for (const k of BIOMES) {
      const c = key ? table[k][key] : table[k];
      out.r += c.r * w[k];
      out.g += c.g * w[k];
      out.b += c.b * w[k];
    }
    return out;
  };
  const sunDirection = new THREE.Vector3();
  const waterLight = C(0x8db7bd);
  const _p = new THREE.Vector3(),
    _l = new THREE.Vector3(),
    _fog = new THREE.Color();
  const lookAtAnchor = new THREE.Vector3();
  const oceanLook = new THREE.Vector3();
  const anchorsById = new Map(HOTS.map((anchor) => [anchor.id, anchor]));
  const mouseS = new THREE.Vector2();
  const mouseOrigin = new THREE.Vector2();
  const mouseOffscreen = new THREE.Vector2(9, 9);
  let roll = 0,
    lookW = 0,
    focusedAnchor;

  function render({ progress, openId, time, dt, speed, speedS, disperse, mouse }) {
    const portrait = camera.aspect < 1;
    cameraPoint(progress, _p);
    const ahead = progress + 0.018;
    cameraPoint(Math.min(1, ahead), _l);
    if (ahead > 1) _l.addScaledVector(exitDirection, ahead - 1);
    _l.y -= portrait ? 3.1 : 1.5;
    const dive = diveProfile(progress);
    const ocean = oceanProfile(progress);
    const seaHeight = SEA_LEVEL + RAFT_EYE_HEIGHT;
    const shore = landingProfile(progress);
    if (shore > 0) {
      const beachHeight = Math.max(seaHeight, sampleH(_p.x, _p.z) + CAM_H);
      _p.y += (beachHeight - _p.y) * shore;
    }
    _p.y += (seaHeight - _p.y) * ocean - (RAFT_EYE_HEIGHT + IMMERSION_DEPTH) * dive;
    pathXZ.getTangentAt(progress, _s1);
    if (ocean > 0) {
      oceanLook.copy(_p).addScaledVector(_s1, 18);
      // The gaze tips down into the water during the plunge and settles below eye level at the bottom.
      const surfaceDrop = portrait ? 3.35 : 2.2;
      const drop = surfaceDrop + ((portrait ? 5 : 4) - surfaceDrop) * dive + 8 * descentProfile(progress);
      oceanLook.y = seaHeight - (RAFT_EYE_HEIGHT + IMMERSION_DEPTH) * dive - drop;
      _l.lerp(oceanLook, ocean);
    }

    const requestedAnchor = anchorsById.get(openId);
    let openLook = 0;
    if (requestedAnchor && !reduceMotion) {
      const { id } = requestedAnchor;
      const distance = Math.abs(progress - ST(id));
      const weight = id === 'immersed' ? dive : 1 - ocean;
      openLook = 0.48 * weight * (1 - ss(0.018, 0.06, distance));
      if (openLook > 0) focusedAnchor = requestedAnchor;
    }
    lookW += (openLook - lookW) * (1 - Math.exp(-dt * 2.5));
    if (lookW > 0.001 && focusedAnchor) {
      lookAtAnchor.copy(focusedAnchor.pos);
      if (focusedAnchor.id !== 'immersed') lookAtAnchor.y -= 0.8;
      _l.lerp(lookAtAnchor, lookW);
    }

    const motion = reduceMotion ? 0 : 1;
    _p.y += Math.sin(time * 0.8) * 0.1 * motion * (1 - dive);
    mouseS.lerp(mouse ?? mouseOrigin, 1 - Math.exp(-dt * 3));
    camera.position.copy(_p);
    camera.lookAt(_l);
    camera.rotateY(-mouseS.x * 0.03 * motion);
    camera.rotateX(mouseS.y * 0.02 * motion);
    pathXZ.getTangentAt(Math.min(1, progress + 0.01), _s2);
    const turn = Math.atan2(_s1.x * _s2.z - _s1.z * _s2.x, _s1.x * _s2.x + _s1.z * _s2.z);
    roll += (clamp(-turn * 4, -0.06, 0.06) * clamp(speed * 18, 0, 1) - roll) * (1 - Math.exp(-dt * 2));
    camera.rotateZ((-mouseS.x * 0.008 + roll) * motion);
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    const submerged = dive > 0 ? ss(-0.1, 1.15, SEA_LEVEL - camera.position.y) : 0;
    sky.material.uniforms.uDepth.value = submerged;
    sky.material.uniforms.uOcean.value = ocean;
    oceanMoonPosition.copy(camera.position).addScaledVector(seaMoonDirection, 980);
    moon.position.copy(valleyMoonPosition).lerp(oceanMoonPosition, ocean);
    const w = biome(progress);
    // Day breaks a little way down the path, so the opening view keeps its night.
    w.d = DAYBREAK ? w.r * ss(0.03, 0.1, progress) : 0;
    w.r -= w.d;
    const night = Math.max(1 - w.d - (DAYBREAK ? 0.7 * w.s : 0), ocean);
    const skyUniforms = sky.material.uniforms;
    blend(skyUniforms.cTop.value, w, SKY, 'top');
    blend(skyUniforms.cMid.value, w, SKY, 'mid');
    blend(skyUniforms.cHor.value, w, SKY, 'hor');
    blend(skyUniforms.cGlow.value, w, SKY, 'glow');
    blend(skyUniforms.uCloudLit.value, w, CLOUD, 'lit');
    blend(skyUniforms.uCloudShade.value, w, CLOUD, 'shade');
    blend(moonLight.color, w, SUN, 'color');
    sunDirection.set(0, 0, 0);
    let cloudAmount = 0,
      sunLight = 0,
      sunGlare = 0,
      hemiLevel = 0;
    for (const k of BIOMES) {
      sunDirection.addScaledVector(SUN[k].dir, w[k]);
      cloudAmount += CLOUD[k].amount * w[k];
      sunLight += SUN[k].light * w[k];
      sunGlare += SUN[k].glare * w[k];
      hemiLevel += HEMI_LEVEL[k] * w[k];
    }
    sunDirection.normalize();
    moonLight.position.copy(sunDirection).multiplyScalar(500);
    skyUniforms.uSun.value.copy(sunDirection);
    skyUniforms.uSunColor.value.copy(moonLight.color);
    skyUniforms.uSunAmount.value = sunGlare * (1 - ocean);
    skyUniforms.uCloudAmount.value = cloudAmount * (1 - ocean);
    skyUniforms.uNight.value = night;
    skyUniforms.uTime.value = time;
    stars.material.uniforms.uNight.value = night;
    const waterLook = CLEAR_NIGHT ? waterClearNight : waterNight;
    water.material.color.copy(waterLook.color).lerp(waterDay.color, w.d);
    water.material.roughness = lerp(waterLook.roughness, waterDay.roughness, w.d);
    water.material.opacity = lerp(waterLook.opacity, waterDay.opacity, w.d);
    waterUniforms.uTime.value = time;
    waterUniforms.uLight.value = CLEAR_NIGHT ? 0.2 : w.d;
    moon.scale.setScalar((1 - ocean * 0.32) * (1 - w.d));
    moonGlow.position.copy(moon.position);
    moonGlow.scale.setScalar(170 * (1 - ocean * 0.47) * (1 - w.d));
    stars.visible = moon.visible = moonGlow.visible = birds.visible = submerged < 0.3;
    shoot.visible = submerged < 0.3;
    for (const anchor of HOTS) {
      anchor.visibility = anchor.id === 'immersed' ? submerged : 1 - ocean;
    }
    wireMaterial.opacity = 0.27 + 0.63 * ss(0.15, 0.32, progress);
    // atmosphere follows the biome
    _fog.setRGB(0, 0, 0);
    let fd = 0;
    for (const k of BIOMES) {
      _fog.r += FOG[k][0].r * w[k];
      _fog.g += FOG[k][0].g * w[k];
      _fog.b += FOG[k][0].b * w[k];
      fd += FOG[k][1] * w[k];
    }
    scene.fog.color.copy(_fog).lerp(seaHorizonColor, ocean).lerp(immersedWater.fog, submerged);
    scene.fog.density = fd + submerged * 0.035;
    immersedWater.update({
      nearby: progress > 0.55,
      depth: submerged,
      ocean,
      time,
      pixelRatio: PR,
      atmosphere: scene.fog,
      eye: camera.position,
    });
    seaLife.update(progress, time, speed, openId === 'immersed');
    pointUniforms.uFogD.value = scene.fog.density;
    pointUniforms.uAir.value = 1 - submerged;
    hemi.intensity = hemiLevel;
    moonLight.intensity = sunLight * (1 - 0.72 * submerged);
    blend(hemi.color, w, HEMI);
    blend(hemi.groundColor, w, GROUND);
    hemi.color.lerp(waterLight, submerged);
    // props
    for (const o of spinners) {
      o.rotation.y = time * o.userData.spin;
      o.rotation.z = Math.sin(time * 0.7 + o.userData.y) * 0.1;
      o.position.y = o.userData.y + Math.sin(time * 0.9 + o.userData.y) * 0.22;
    }
    for (const r of robots) {
      const k = Math.sin(time * 0.2) * 0.5 + 0.5,
        c = Math.cos(time * 0.2),
        fwd = c > 0;
      const p = stationPos(r.userData.t0 - 0.006 + 0.03 * k, 1, 1.9);
      r.position.set(p.x, p.y + 0.02, p.z);
      r.rotation.y = p.yaw + (fwd ? 0 : Math.PI);
      for (const w of r.userData.wheels) w.rotation.x += Math.abs(c) * dt * 6;
      r.userData.anchor.pos.set(p.x, p.y + 3.6, p.z);
    }
    campfireLight.intensity =
      42 + Math.sin(time * 9) * 5 + Math.sin(time * 23.7) * 4 + (vnoise(time * 6, 1) - 0.5) * 10;
    wisp.position.copy(cameraPoint(Math.min(1, progress + 0.016), _s1));
    wisp.position.y += -1.1 + Math.sin(time * 1.4) * 0.25;
    wisp.position.x += 1.2 + Math.sin(time * 0.6) * 1.1;
    wispCore.material.opacity = (0.6 + 0.3 * Math.sin(time * 5)) * (1 - ocean);
    wispLight.intensity = 2.4 * (1 - ocean);
    if (progress < 0.4) {
      const a = water.geometry.attributes.position.array;
      for (let i = 0; i < a.length; i += 3)
        a[i + 1] =
          waterBase[i + 1] +
          Math.sin(a[i] * 0.32 + time * 1.1) * 0.1 +
          Math.sin(a[i + 2] * 0.41 + time * 0.8) * 0.08;
      water.geometry.attributes.position.needsUpdate = true;
      const b = water.userData.boat;
      if (b) {
        b.position.y = RIVER_LEVEL + 0.32 + Math.sin(time * 1.1) * 0.08;
        b.rotation.z = Math.sin(time * 0.9) * 0.04;
      }
    }
    pointUniforms.uTime.value = time;
    pointUniforms.uMouse.value.copy(mouse ?? mouseOffscreen);
    pointUniforms.uDisperse.value = disperse;
    stars.material.uniforms.uTime.value = time;
    // weather follows the camera and the biome
    updateWeather(snow, w.n * 0.6 * (1 - ocean), time);
    updateWeather(dust, w.s * 0.4 * (1 - ocean), time);
    embers.visible = progress < 0.3;
    embers.material.uniforms.uTime.value = time;
    // birds
    {
      const bc = time * 0.05,
        cx = -40 + Math.cos(bc) * 120,
        cz = -130 + Math.sin(bc) * 120,
        ry = Math.atan2(-Math.sin(bc), Math.cos(bc));
      birdOff.forEach((o, i) => {
        dummy.position.set(cx + o.x, 44 + o.y + Math.sin(time * 0.9 + o.ph) * 0.8, cz + o.z);
        dummy.rotation.set(0, ry, 0);
        const flap = 0.25 + 0.75 * Math.abs(Math.sin(time * 5.5 + o.ph));
        dummy.scale.set(o.s, o.s * flap * 1.3, o.s);
        dummy.updateMatrix();
        birds.setMatrixAt(i, dummy.matrix);
      });
      birds.instanceMatrix.needsUpdate = true;
    }
    updateFireworks(progress, time, w.d);
    // shooting star
    if (shootT < 0) {
      if (time > nextShoot) {
        shootT = 0;
        const az = rr(0, 6.3),
          el = rr(0.3, 0.75);
        shootFrom
          .set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
          .multiplyScalar(720)
          .add(camera.position);
        shootDir.set(rr(-1, 1), rr(-0.6, -0.2), rr(-1, 1)).normalize().multiplyScalar(170);
      }
    } else {
      shootT += dt / 1.1;
      if (shootT >= 1) {
        shootT = -1;
        nextShoot = time + rr(6, 14);
        shoot.material.opacity = 0;
      } else {
        shoot.position.copy(shootFrom).addScaledVector(shootDir, shootT);
        shoot.material.opacity = Math.sin(shootT * Math.PI) * 0.9;
        _s1.copy(shoot.position).project(camera);
        _s2.copy(shoot.position).addScaledVector(shootDir, 0.05).project(camera);
        shoot.material.rotation = Math.atan2(_s2.y - _s1.y, (_s2.x - _s1.x) * camera.aspect) + Math.PI;
      }
    }
    finalPass.uniforms.uTime.value = time;
    finalPass.uniforms.uVig.value = speedS * (1 - submerged * 0.65);
    finalPass.uniforms.uAberr.value = (speedS * 0.6 + disperse * 0.4) * (1 - submerged * 0.7);
    composer.render();
    return submerged;
  }

  function updateWeather(particles, alpha, time) {
    particles.visible = alpha > 0.01;
    if (!particles.visible) return;
    const uniforms = particles.material.uniforms;
    uniforms.uTime.value = time;
    uniforms.uCenter.value.copy(camera.position);
    uniforms.uAlpha.value = alpha;
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    PR = renderPixelRatio();
    renderer.setPixelRatio(PR);
    renderer.setSize(innerWidth, innerHeight);
    composer.setPixelRatio(PR);
    composer.setSize(innerWidth, innerHeight);
    // Keep the scene sharp and blur the bloom at a smaller resolution.
    bloom.setSize(innerWidth * PR * BLOOM_SCALE, innerHeight * PR * BLOOM_SCALE);
    pointUniforms.uPR.value = PR;
    pointUniforms.uAspect.value = camera.aspect;
    stars.material.uniforms.uPR.value = PR;
    fireworks.points.material.uniforms.uPR.value = PR;
  }

  return {
    camera,
    anchors: HOTS,
    render,
    resize,
    get assetsReady() {
      return models.ready;
    },
  };
}
