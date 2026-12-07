// Weather that follows the camera: snow over the snowfield, dust over the desert, embers above the campfire,
// and a small flock of birds circling over the river valley.
import * as THREE from 'three';
import { rnd, rr } from '../lib/math.js';
import { color } from './props.js';

const EMBERS_UNTIL = 0.3; // the campfire is out of sight past this progress

export function createWeather(scene, { isMobile, pixelRatio, campfire }) {
  // particles tiled in a box around a centre, wrapping as they drift
  function particles(n, box, vel, hex, size, alpha, sway) {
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
        uPR: pixelRatio,
        uCenter: { value: new THREE.Vector3() },
        uBox: { value: new THREE.Vector3(...box) },
        uVel: { value: new THREE.Vector3(...vel) },
        uColor: { value: color(hex) },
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
  embers.material.uniforms.uCenter.value.set(campfire.x, campfire.y + 2.6, campfire.z);

  // weather that follows the camera, shown as strongly as alpha
  function follow(points, alpha, time, eye) {
    points.visible = alpha > 0.01;
    if (!points.visible) return;
    const uniforms = points.material.uniforms;
    uniforms.uTime.value = time;
    uniforms.uCenter.value.copy(eye);
    uniforms.uAlpha.value = alpha;
  }

  // birds: flat chevrons that flap as they circle
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, 0, 0.5, 0, 0, -0.5, -1.2, 0.25, 0, 0, 0, 0.5, 1.2, 0.25, 0, 0, 0, -0.5]), 3),
  );
  birdGeo.computeVertexNormals();
  const birds = new THREE.InstancedMesh(
    birdGeo,
    new THREE.MeshBasicMaterial({ color: 0x12121f, side: THREE.DoubleSide }),
    isMobile ? 8 : 14,
  );
  birds.frustumCulled = false;
  scene.add(birds);
  const flock = Array.from({ length: birds.count }, () => ({
    x: rr(-7, 7),
    y: rr(-2, 2),
    z: rr(-7, 7),
    ph: rr(0, 6.3),
    s: rr(0.8, 1.3),
  }));
  const bird = new THREE.Object3D();

  // w: biome weights where the camera is
  function update({ progress, w, ocean, submerged, time, eye }) {
    follow(snow, w.n * 0.6 * (1 - ocean), time, eye);
    follow(dust, w.s * 0.4 * (1 - ocean), time, eye);
    embers.visible = progress < EMBERS_UNTIL;
    embers.material.uniforms.uTime.value = time;

    birds.visible = submerged < 0.3;
    const bc = time * 0.05,
      cx = -40 + Math.cos(bc) * 120,
      cz = -130 + Math.sin(bc) * 120,
      ry = Math.atan2(-Math.sin(bc), Math.cos(bc));
    flock.forEach((o, i) => {
      bird.position.set(cx + o.x, 44 + o.y + Math.sin(time * 0.9 + o.ph) * 0.8, cz + o.z);
      bird.rotation.set(0, ry, 0);
      const flap = 0.25 + 0.75 * Math.abs(Math.sin(time * 5.5 + o.ph));
      bird.scale.set(o.s, o.s * flap * 1.3, o.s);
      bird.updateMatrix();
      birds.setMatrixAt(i, bird.matrix);
    });
    birds.instanceMatrix.needsUpdate = true;
  }

  return { update };
}
