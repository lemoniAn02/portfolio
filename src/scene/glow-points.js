// Glowing points that drift a little and part around the pointer: flowers on the ground, fireflies in the air,
// and the candle flames beside each stop.
import * as THREE from 'three';
import { rnd, rr } from '../lib/math.js';
import { color } from './props.js';

// flower colours per biome: river, cave, sand, snow
const PALETTE = {
  r: [0xff9ec6, 0x9ff3d2, 0xc9a8ff, 0xfff1a8],
  c: [0x7df2ff, 0xb18cff, 0x8fd0ff],
  s: [0xffd27a, 0xff9a7a, 0xffe9b8],
  n: [0xbfe3ff, 0xfff6e8, 0xd9c8ff],
};
const OFF_SCREEN = new THREE.Vector2(9, 9); // where the pointer counts as when it is not over the page

export function createGlowPoints(scene, { scatter, isMobile, reduceMotion, pixelRatio }) {
  const uniforms = {
    uTime: { value: 0 },
    uPR: pixelRatio,
    uMouse: { value: OFF_SCREEN.clone() },
    uAspect: { value: innerWidth / innerHeight },
    uPush: { value: reduceMotion ? 0.3 : 1 },
    uDisperse: { value: 0 },
    uFogD: { value: 0 },
    uAir: { value: 1 },
  };
  function pointsMaterial(petal, drift, sizeMul) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: Object.assign(
        { uPetal: { value: petal }, uDrift: { value: drift }, uSizeMul: { value: sizeMul } },
        uniforms,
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
  // items: { x, y, z, c: colour, s: size }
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

  const pick = (a) => color(a[Math.floor(rnd() * a.length)]);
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
    return { x: o.x, y: o.h + 0.25, z: o.z, c: pick(PALETTE[key]), s: rr(0.7, 1.5) };
  });
  makePoints(flowers, pointsMaterial(1, 0, 1));
  const fireflies = scatter(isMobile ? 260 : 600, (o) => o.np.d < 30 && rnd() < 0.7).map((o) => ({
    x: o.x,
    y: o.h + rr(1, 5),
    z: o.z,
    c: color(o.w.c > 0.5 ? 0x9fe9ff : 0xffe6a0),
    s: rr(0.5, 0.9),
  }));
  makePoints(fireflies, pointsMaterial(0, 1, 0.7));

  return {
    uniforms,
    addFlames: (flames) => makePoints(flames, pointsMaterial(0, 0, 1)),
    update({ time, mouse, disperse, fogDensity, submerged }) {
      uniforms.uTime.value = time;
      uniforms.uMouse.value.copy(mouse ?? OFF_SCREEN);
      uniforms.uDisperse.value = disperse;
      uniforms.uFogD.value = fogDensity;
      uniforms.uAir.value = 1 - submerged;
    },
  };
}
