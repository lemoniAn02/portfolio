import * as THREE from 'three';
import { RAFT_DEPARTURE, RAFT_LANDING, SEA_LEVEL } from './dive.js';
import { clamp } from './math.js';
import { stationById } from './stations.js';
import { createWhale } from './whale.js';

export function createImmersedSea(center, { isMobile, reduceMotion }) {
  const fog = new THREE.Color(0x173b45);
  const geometry = new THREE.PlaneGeometry(176, 146, 66, 56);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(center.x, SEA_LEVEL, center.z);
  const surface = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      forceSinglePass: true,
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector2(center.x, center.z) },
        uDeep: { value: fog },
        uLight: { value: new THREE.Color(0x7ba7ad) },
        uMist: { value: new THREE.Color() },
        uMistDensity: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorld;
        void main() {
          vec3 wave = position;
          wave.y += .067 * sin(position.x * .6 + position.z * .47 - uTime * .86);
          wave.y += .037 * sin(position.z * .92 + uTime * .55);
          vWorld = (modelMatrix * vec4(wave, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(wave, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime, uMistDensity;
        uniform vec2 uCenter;
        uniform vec3 uDeep, uLight, uMist;
        varying vec3 vWorld;
        void main() {
          vec2 p = vWorld.xz - uCenter;
          float a = sin(dot(p, vec2(.43, .86)) - uTime * .62 + .63 * sin(p.x * .6 + p.y * .24));
          float b = sin(dot(p, vec2(-.61, 1.18)) + uTime * .47 + .73 * sin(p.y * .47));
          float ripple = smoothstep(-.95, .98, .68 * a + .32 * b);
          vec3 view = vWorld - cameraPosition;
          float distanceToSurface = length(view);
          float facing = abs(normalize(view).y);
          vec2 lightOffset = (p - vec2(2., -7.)) * vec2(.07, .035);
          float poolOfLight = exp(-dot(lightOffset, lightOffset));
          float light = (.16 + .29 * ripple + .16 * poolOfLight) * (.65 + .35 * facing);
          vec3 color = mix(uDeep, uLight, light);
          if (gl_FrontFacing) {
            float mist = distanceToSurface * uMistDensity;
            float glint = pow(ripple, 4.) * (.09 + .22 * (1. - facing));
            color = mix(color * (.54 + .22 * (1. - facing)) + uLight * glint, uMist, 1. - exp(-mist * mist));
          } else {
            color = mix(color, uDeep, smoothstep(8., 37., distanceToSurface));
          }
          gl_FragColor = vec4(color, gl_FrontFacing ? .86 + .13 * (1. - facing) : 1.);
        }`,
    }),
  );

  const moteCount = isMobile ? 32 : 66;
  const positions = new Float32Array(moteCount * 3);
  const phases = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    // A fixed sequence keeps the pool consistent without changing scenery elsewhere.
    positions[i * 3] = center.x + (fract(i * 0.618) - 0.5) * 29;
    positions[i * 3 + 1] = SEA_LEVEL - 0.35 - fract(i * 0.754) * 6.5;
    positions[i * 3 + 2] = center.z + (fract(i * 0.491) - 0.5) * 48;
    phases[i] = fract(i * 0.414);
  }
  const moteGeometry = new THREE.BufferGeometry();
  moteGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  moteGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  const motes = new THREE.Points(
    moteGeometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uDepth: { value: 0 }, uPixelRatio: { value: 1 } },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime, uDepth, uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(aPhase * 19. + uTime * .34) * .34;
          p.y += sin(aPhase * 25. + uTime * .2) * .25;
          vec4 view = modelViewMatrix * vec4(p, 1.);
          float depth = max(.5, -view.z);
          vAlpha = uDepth * (.25 + aPhase * .26) * smoothstep(1., 3., depth) * (1. - smoothstep(8., 26., depth));
          gl_PointSize = clamp((18. + aPhase * 14.) / depth, 1.0, 5.0) * uPixelRatio;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float circle = 1. - smoothstep(.13, .5, length(gl_PointCoord - .5));
          gl_FragColor = vec4(.36, .61, .62, circle * vAlpha);
        }`,
    }),
  );
  const group = new THREE.Group();
  group.add(surface, motes);
  group.visible = false;

  return {
    group,
    fog,
    update({ nearby, depth, time, pixelRatio, atmosphere }) {
      group.visible = nearby;
      if (!nearby) return;
      motes.visible = depth > 0;
      surface.material.uniforms.uTime.value = reduceMotion ? 0 : time;
      surface.material.uniforms.uMist.value.copy(atmosphere.color);
      surface.material.uniforms.uMistDensity.value = atmosphere.density;
      motes.material.uniforms.uTime.value = surface.material.uniforms.uTime.value;
      motes.material.uniforms.uDepth.value = depth;
      motes.material.uniforms.uPixelRatio.value = pixelRatio;
    },
  };
}

function fract(value) {
  return value - Math.floor(value);
}

export function createSeaLife(path, loadModel, { isMobile, reduceMotion }) {
  const group = new THREE.Group();
  const whale = createWhale();
  whale.body.scale.setScalar(1.12);
  group.add(whale.body);

  const raft = new THREE.Group();
  loadModel('models/n-raft.glb', (model) => {
    model.scale.setScalar(1.72);
    raft.add(model);
  });
  group.add(raft);

  const wakeVertices = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = -2.1 - i * 0.58;
      const x = side * (0.85 + i * 0.32);
      wakeVertices.push(x, -0.14, z, x + side * 0.29, -0.14, z - 0.49);
    }
  }
  const wakeGeometry = new THREE.BufferGeometry();
  wakeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(wakeVertices, 3));
  const wake = new THREE.LineSegments(
    wakeGeometry,
    new THREE.LineBasicMaterial({ color: 0x94d0cf, transparent: true, depthWrite: false, opacity: 0 }),
  );
  raft.add(wake);

  const whaleStop = stationById.immersed.t + (isMobile ? 0.034 : 0.025);
  const whaleCenter = path.getPointAt(whaleStop);
  const forward = path.getTangentAt(whaleStop);
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  const heading = new THREE.Vector3();
  const raftTangent = new THREE.Vector3();
  let enteredAt = null;
  group.visible = false;

  return {
    group,
    update(progress, time, speed) {
      group.visible = progress > 0.64 && progress < 0.93;
      if (!group.visible) {
        enteredAt = null;
        return;
      }

      const route = clamp(progress + 0.007, RAFT_DEPARTURE, RAFT_LANDING);
      path.getPointAt(route, raft.position);
      path.getTangentAt(route, raftTangent);
      const motion = reduceMotion ? 0 : time;
      raft.position.y = SEA_LEVEL + 0.25 + 0.08 * Math.sin(motion * 1.15);
      raft.rotation.set(
        Math.sin(motion * 1.1) * 0.025,
        Math.atan2(raftTangent.x, raftTangent.z),
        Math.sin(motion * 0.9) * 0.04,
      );
      const sailing = route > RAFT_DEPARTURE && route < RAFT_LANDING;
      wake.material.opacity = sailing ? Math.min(speed * 3.8, 0.46) : 0;

      const watching = progress > stationById.immersed.t - 0.031 && progress < RAFT_LANDING;
      if (!watching) enteredAt = null;
      else if (enteredAt === null) enteredAt = time;
      whale.body.visible = watching;
      if (!watching) return;

      const age = reduceMotion ? 1.25 : time - enteredAt;
      const sweep = age * 0.143;
      whale.body.position
        .copy(whaleCenter)
        .addScaledVector(right, 6 - 25 * Math.sin(sweep))
        .addScaledVector(forward, 11 * (1 - Math.cos(sweep)));
      whale.body.position.y = SEA_LEVEL - 2.5 + 0.58 * Math.sin(0.7 + age * 0.25);
      heading
        .copy(right)
        .multiplyScalar(-25 * Math.cos(sweep))
        .addScaledVector(forward, 11 * Math.sin(sweep));
      whale.body.rotation.y = Math.atan2(heading.x, heading.z);
      whale.animate(age);
    },
  };
}
