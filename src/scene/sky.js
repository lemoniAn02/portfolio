// The night sky: a gradient dome with moonlit clouds, twinkling stars and the moon. Out at sea the dome turns
// into the open-ocean sky, and under water it fades into the water colour.
import * as THREE from 'three';
import { rnd, rr } from '../lib/math.js';
import { color } from './props.js';

const CLOUD_AMOUNT = 0.55; // how solid the moonlit clouds are against the night sky
const MOON_GLOW_SIZE = 170;

export function createSky(scene, kit, { isMobile, pixelRatio, waterFog, seaHorizonColor, seaMoonDirection }) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        cTop: { value: color(0x10153a) },
        cMid: { value: color(0x2a2e74) },
        cHor: { value: color(0x6b5a8e) },
        cGlow: { value: color(0xb98a86) },
        uDepth: { value: 0 },
        uWaterFog: { value: waterFog },
        uOcean: { value: 0 },
        uSeaHorizon: { value: seaHorizonColor },
        uSeaMoon: { value: seaMoonDirection },
        uTime: { value: 0 },
        uCloudLit: { value: color(0x7f88cc) },
        uCloudShade: { value: color(0x2c3170) },
        uCloudAmount: { value: CLOUD_AMOUNT },
      },
      vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz-cameraPosition; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 cTop,cMid,cHor,cGlow,uWaterFog,uSeaHorizon,uSeaMoon,uCloudLit,uCloudShade;
      uniform float uDepth,uOcean,uTime,uCloudAmount; varying vec3 vW;
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.,9.); a*=.5; } return s; }
      void main(){ vec3 d=normalize(vW); float h=d.y;
      vec3 c=mix(cHor,cMid,smoothstep(-.02,.28,h)); c=mix(c,cTop,smoothstep(.22,.85,h));
      float band=exp(-pow((h-.02)*22.,2.)); c=mix(c,cGlow,band*.35);
      float moonside=pow(max(0.,dot(d,normalize(vec3(-.35,.42,-.84)))),8.)*.18; c+=moonside;
      // moonlit cumulus: towers piled up from the horizon, plus loose puffs higher in the sky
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
      vec3 water=uWaterFog*mix(.42,1.,smoothstep(-.75,.02,h));
      float window=pow(max(0.,dot(d,normalize(vec3(.13,.32,-1.)))),5.)*smoothstep(-.48,.46,h);
      float shafts=.52+.24*cos(d.x*29.+h*10.)+.13*cos(d.x*43.-h*17.);
      water+=vec3(.007,.021,.032)*window*shafts;
      gl_FragColor=vec4(mix(c,water,uDepth),1.); }`,
    }),
  );
  scene.add(dome);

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
      uniforms: { uTime: { value: 0 }, uPR: pixelRatio },
      vertexShader: `attribute float aSize,aPhase; uniform float uTime,uPR; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; vA=.55+.45*sin(uTime*(.6+aPhase*1.5)+aPhase*40.); gl_PointSize=aSize*uPR*(.7+.3*vA); }`,
      fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.2,d)*vA; gl_FragColor=vec4(vec3(.92,.94,1.)*a,a); }`,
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
  const moonGlow = kit.glowSprite(0xdfe6ff, MOON_GLOW_SIZE, 0.4);
  moonGlow.material.fog = false;
  moonGlow.position.copy(moon.position);
  scene.add(moonGlow);

  // the sky stays centred on the camera; out at sea the moon hangs low ahead and smaller
  function update({ eye, ocean, submerged, time }) {
    dome.position.copy(eye);
    stars.position.copy(eye);
    const u = dome.material.uniforms;
    u.uDepth.value = submerged;
    u.uOcean.value = ocean;
    oceanMoonPosition.copy(eye).addScaledVector(seaMoonDirection, 980);
    moon.position.copy(valleyMoonPosition).lerp(oceanMoonPosition, ocean);
    u.uCloudAmount.value = CLOUD_AMOUNT * (1 - ocean);
    u.uTime.value = time;
    moon.scale.setScalar(1 - ocean * 0.32);
    moonGlow.position.copy(moon.position);
    moonGlow.scale.setScalar(MOON_GLOW_SIZE * (1 - ocean * 0.47));
    stars.visible = moon.visible = moonGlow.visible = submerged < 0.3;
    stars.material.uniforms.uTime.value = time;
  }

  return { update };
}
