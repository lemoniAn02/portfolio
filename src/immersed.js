import * as THREE from 'three';
import { IMMERSION_DEPTH, RAFT_DEPARTURE, RAFT_LANDING, SEA_LEVEL } from './dive.js';
import { clamp } from './math.js';
import { stationById } from './stations.js';
import { createWhale } from './whale.js';

export function createImmersedSea(
  center,
  { isMobile, reduceMotion, seaCoast, seaHorizon, seaMoonDirection, seaHorizonColor },
) {
  const fog = new THREE.Color(0x133344);
  const geometry = new THREE.PlaneGeometry(3600, seaCoast - seaHorizon);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(center.x, SEA_LEVEL, (seaCoast + seaHorizon) / 2);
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
        uSurface: { value: new THREE.Color(0x112c41) },
        uLight: { value: new THREE.Color(0xa6cedb) },
        uMoon: { value: seaMoonDirection },
        uHorizon: { value: seaHorizonColor },
        uOcean: { value: 0 },
        uMist: { value: new THREE.Color() },
        uMistDensity: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float uTime, uMistDensity, uOcean;
        uniform vec2 uCenter;
        uniform vec3 uDeep, uSurface, uLight, uMist, uMoon, uHorizon;
        varying vec3 vWorld;
        void main() {
          vec2 p = vWorld.xz - uCenter;
          float swell = dot(p, vec2(.12,.38)) - uTime*.86 + .55*sin(p.x*.11 + p.y*.06);
          float crossSwell = dot(p, vec2(-.43,.21)) + uTime*.65 + .53*cos(p.y*.15);
          float ripples = dot(p, vec2(.98,.79)) + uTime*1.03 + .85*sin(crossSwell*.6);
          float fine = dot(p, vec2(2.3,-1.45)) - uTime*1.42 + sin(swell*.5+ripples*.44);
          vec3 view = cameraPosition - vWorld;
          float distanceToSurface = length(view);
          vec3 look = view / max(distanceToSurface,.001);
          float detail = 1. - smoothstep(48.,115.,distanceToSurface);
          if (gl_FrontFacing) {
            vec2 slope = vec2(.12,.38)*cos(swell)*.18 + vec2(-.43,.21)*cos(crossSwell)*.14;
            slope += (vec2(.98,.79)*cos(ripples)*.052 + vec2(2.3,-1.45)*cos(fine)*.019)*detail;
            vec3 normal = normalize(vec3(-slope.x,1.,-slope.y));
            float fresnel = pow(1. - max(0.,dot(normal,look)),4.);
            vec3 color = mix(uSurface*(.85+.22*sin(swell)),uHorizon*.72,.12+.74*fresnel);
            vec3 halfAngle = normalize(uMoon + look);
            float spec = max(0.,dot(normal,halfAngle));
            float reflection = (pow(spec,38.)*.16 + pow(spec,150.)*.42)*smoothstep(.1,1.,uOcean);
            float mist = distanceToSurface * min(uMistDensity,.004);
            vec3 horizon = mix(uMist, uHorizon, uOcean);
            color = mix(color + uLight*reflection,horizon,1. - exp(-mist*mist));
            gl_FragColor = vec4(color,.96+.038*fresnel);
            return;
          }
          float waves = .50*sin(swell)+.34*sin(crossSwell)+.16*sin(ripples);
          float ripple = smoothstep(-.92,.94,waves);
          vec2 lightOffset = (p - vec2(3., -12.)) * vec2(.044,.028);
          float litWater = exp(-dot(lightOffset,lightOffset));
          float light = (.075 + .17*ripple + .20*litWater)*(.57 + .43*abs(look.y));
          vec3 color = mix(uDeep,uLight,light);
          gl_FragColor = vec4(mix(color,uDeep,smoothstep(10.,86.,distanceToSurface)),1.);
        }`,
    }),
  );

  // Motes fill a box that wraps around the camera, so the water is evenly dusted all the way down
  // and the drift past the camera shows how fast it is sinking.
  const moteBox = new THREE.Vector3(52, 40, 52);
  const moteCount = isMobile ? 280 : 600;
  const positions = new Float32Array(moteCount * 3);
  const phases = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    // A fixed sequence keeps the water consistent on each visit.
    positions[i * 3] = fract(i * 0.618) * moteBox.x;
    positions[i * 3 + 1] = fract(i * 0.754) * moteBox.y;
    positions[i * 3 + 2] = fract(i * 0.491) * moteBox.z;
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
      uniforms: {
        uTime: { value: 0 },
        uDepth: { value: 0 },
        uPixelRatio: { value: 1 },
        uBox: { value: moteBox },
        uEye: { value: new THREE.Vector3() },
        uSurface: { value: SEA_LEVEL },
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime, uDepth, uPixelRatio, uSurface;
        uniform vec3 uBox, uEye;
        varying float vAlpha;
        void main() {
          vec3 p = mod(position - uEye + uBox * .5, uBox) - uBox * .5 + uEye;
          p.x += sin(aPhase * 19. + uTime * .34) * .34;
          p.y += sin(aPhase * 25. + uTime * .2) * .25;
          vec4 view = viewMatrix * vec4(p, 1.);
          float depth = max(.5, -view.z);
          vAlpha = uDepth * (.25 + aPhase * .26) * smoothstep(1., 3., depth) * (1. - smoothstep(8., 26., depth));
          vAlpha *= smoothstep(.3, 1.2, uSurface - p.y);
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
  motes.frustumCulled = false;
  const group = new THREE.Group();
  group.add(surface, motes);
  group.visible = false;

  return {
    group,
    fog,
    update({ nearby, depth, ocean, time, pixelRatio, atmosphere, eye }) {
      group.visible = nearby;
      if (!nearby) return;
      motes.visible = depth > 0;
      surface.material.uniforms.uTime.value = reduceMotion ? 0 : time;
      surface.material.uniforms.uOcean.value = ocean;
      surface.material.uniforms.uMist.value.copy(atmosphere.color);
      surface.material.uniforms.uMistDensity.value = atmosphere.density;
      motes.material.uniforms.uTime.value = surface.material.uniforms.uTime.value;
      motes.material.uniforms.uDepth.value = depth;
      motes.material.uniforms.uEye.value.copy(eye);
      motes.material.uniforms.uPixelRatio.value = pixelRatio;
    },
  };
}

function fract(value) {
  return value - Math.floor(value);
}

export function createSeaLife(path, loadModel, { isMobile, reduceMotion }) {
  const group = new THREE.Group();
  const whale = createWhale(loadModel);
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

  const whaleStop = stationById.immersed.t;
  const whaleCenter = path.getPointAt(whaleStop);
  const forward = path.getTangentAt(whaleStop);
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  const heading = new THREE.Vector3();
  const raftTangent = new THREE.Vector3();
  let enteredAt = null;
  group.visible = false;

  return {
    group,
    update(progress, time, speed, exhibitOpen) {
      group.visible = progress > 0.64 && progress < 0.93;
      if (!group.visible) {
        enteredAt = null;
        return;
      }

      const route = clamp(progress, RAFT_DEPARTURE, RAFT_LANDING);
      path.getPointAt(route, raft.position);
      path.getTangentAt(route, raftTangent);
      raft.position.addScaledVector(raftTangent, 4.7);
      const motion = reduceMotion ? 0 : time;
      raft.position.y = SEA_LEVEL + 0.25 + 0.08 * Math.sin(motion * 1.15);
      raft.rotation.set(
        Math.sin(motion * 1.1) * 0.025,
        Math.atan2(raftTangent.x, raftTangent.z),
        Math.sin(motion * 0.9) * 0.04,
      );
      const sailing = route > RAFT_DEPARTURE && route < RAFT_LANDING;
      wake.material.opacity = sailing ? Math.min(speed * 3.8, 0.46) : 0;

      // The whale is already there on the way down, so it comes into view below the camera.
      const watching = progress > stationById.immersed.t - 0.03 && progress < RAFT_LANDING;
      if (!watching) enteredAt = null;
      else if (enteredAt === null || exhibitOpen) enteredAt = time;
      whale.body.visible = watching;
      if (!watching) return;

      const age = reduceMotion ? 1.25 : time - enteredAt + 1.25;
      const sweep = age * 0.135;
      whale.body.position
        .copy(whaleCenter)
        .addScaledVector(right, (isMobile ? 5.7 : 7) - 26 * Math.sin(sweep))
        .addScaledVector(forward, (isMobile ? 37 : 24) + 9 * (1 - Math.cos(sweep)) - 14 * Math.sin(sweep));
      whale.body.position.y = SEA_LEVEL - IMMERSION_DEPTH - 3.6 + 0.63 * Math.sin(0.7 + age * 0.25);
      heading
        .copy(right)
        .multiplyScalar(-26 * Math.cos(sweep))
        .addScaledVector(forward, 9 * Math.sin(sweep) - 14 * Math.cos(sweep));
      whale.body.rotation.y = Math.atan2(heading.x, heading.z);
      whale.animate(age);
    },
  };
}
