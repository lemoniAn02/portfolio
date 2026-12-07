// A few far-off fireworks over the valley while the journey waits at its start.
import * as THREE from 'three';
import { rnd, rr, ss } from '../lib/math.js';

const SHELLS = 5,
  TAIL = 4;
const COLORS = [
  [0xffb37a, 0xffe3a8],
  [0xff8fb8, 0xffd0e4],
  [0x9fe8d6, 0xe6fff6],
  [0xb9a4ff, 0xffc4ec],
  [0xffd27a, 0xff9a6a],
  [0x8fc8ff, 0xe4f1ff],
];
// They belong to the opening view: gone once the walk begins.
const FADE_FROM = 0.03,
  FADE_TO = 0.09;

export function createFireworks(scene, kit, { isMobile, reduceMotion, pixelRatio }) {
  const STARS = isMobile ? 60 : 96;
  const perShell = STARS * TAIL + TAIL;
  const n = SHELLS * perShell,
    dir = new Float32Array(n * 3),
    info = new Float32Array(n * 4); // shell, tail lag, random, 1 for the rising rocket
  let k = 0;
  for (let shell = 0; shell < SHELLS; shell++) {
    for (let star = 0; star <= STARS; star++) {
      const rocket = star === STARS;
      const y = rr(-1, 1),
        th = rr(0, 6.283),
        r = Math.sqrt(1 - y * y),
        speed = rr(0.82, 1),
        random = rnd();
      for (let lag = 0; lag < TAIL; lag++, k++) {
        dir.set([Math.cos(th) * r * speed, y * speed, Math.sin(th) * r * speed], k * 3);
        info.set([shell, lag / TAIL, random, rocket ? 1 : 0], k * 4);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(dir, 3));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  const shells = Array.from({ length: SHELLS }, () => ({
    origin: new THREE.Vector3(),
    look: new THREE.Vector4(1, 1, 1, 0), // colour, radius
    look2: new THREE.Vector4(1, 1, 1, 0), // second colour, droop
    clock: new THREE.Vector3(-99, 1, 1), // launch time, rise, life
  }));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPR: pixelRatio,
      uFade: { value: 0 },
      uOrigin: { value: shells.map((shell) => shell.origin) },
      uLook: { value: shells.map((shell) => shell.look) },
      uLook2: { value: shells.map((shell) => shell.look2) },
      uClock: { value: shells.map((shell) => shell.clock) },
    },
    vertexShader: `attribute vec4 aInfo; uniform float uTime,uPR,uFade; uniform vec3 uOrigin[${SHELLS}],uClock[${SHELLS}];
    uniform vec4 uLook[${SHELLS}],uLook2[${SHELLS}]; varying vec4 vColor;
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
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  scene.add(points);
  const flashes = shells.map(() => {
    const flash = kit.glowSprite(0xffffff, 1, 0);
    flash.material.fog = false;
    scene.add(flash);
    return flash;
  });

  let next = 1.4,
    cursor = 0;
  const tone = new THREE.Color();
  function launch(time) {
    const index = cursor++ % SHELLS,
      shell = shells[index],
      flash = flashes[index];
    const [a, b] = COLORS[Math.floor(rnd() * COLORS.length)];
    shell.origin.set(rr(-200, 200), rr(70, 125), rr(-500, -390));
    tone.set(a);
    shell.look.set(tone.r, tone.g, tone.b, rr(34, 60));
    tone.set(rnd() < 0.5 ? a : b);
    shell.look2.set(tone.r, tone.g, tone.b, rr(8, 26));
    shell.clock.set(time, rr(0.9, 1.3), rr(2.2, 3.2));
    flash.material.color.set(a);
    flash.position.copy(shell.origin);
    next = time + (rnd() < 0.3 ? rr(0.25, 0.6) : rr(1.3, 3.2));
  }

  function update(progress, time) {
    const fade = reduceMotion ? 0 : 1 - ss(FADE_FROM, FADE_TO, progress);
    points.visible = fade > 0.01;
    if (!points.visible) {
      for (const flash of flashes) flash.visible = false;
      return;
    }
    if (time > next) launch(time);
    material.uniforms.uTime.value = time;
    material.uniforms.uFade.value = fade;
    shells.forEach((shell, index) => {
      const u = (time - shell.clock.x - shell.clock.y) / shell.clock.z,
        flash = flashes[index];
      flash.visible = u > 0 && u < 1;
      if (!flash.visible) return;
      flash.material.opacity = 0.16 * Math.exp(-u * 5) * fade;
      flash.scale.setScalar(shell.look.w * (1.5 + u * 1.2));
    });
  }

  return { update };
}
