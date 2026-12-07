// The river at the start of the journey: a rippling surface with a faint net of moonlight on it,
// and the race raft from Noddsay drifting by the bank.
import * as THREE from 'three';
import { RIVER_LEVEL } from './terrain.js';

const RAFT_FLOAT = RIVER_LEVEL + 0.32;
const RIVER_END = 0.4; // progress past which the river is out of sight and stops moving

export function createRiver(scene, { placeModel }) {
  const uTime = { value: 0 };
  const g = new THREE.PlaneGeometry(300, 380, 52, 66);
  g.rotateX(-Math.PI / 2);
  g.translate(0, RIVER_LEVEL, -90);
  const water = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      color: 0x1f5a66,
      roughness: 0.38,
      metalness: 0.1,
      flatShading: true,
      transparent: true,
      opacity: 0.74,
    }),
  );
  // A faint net of moonlight on the surface, the pattern a clear, shallow stream throws.
  water.material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vStream;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStream=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime; varying vec3 vStream;
        float lightNet(vec2 p,float t){ p=mod(p*6.2832,6.2832)-250.; vec2 i=p; float c=1.;
          for(int n=0;n<4;n++){ float tt=t*(1.-3.5/float(n+1)); i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x));
            c+=1./length(vec2(p.x/(sin(i.x+tt)*200.),p.y/(cos(i.y+tt)*200.))); }
          c=1.17-pow(c/4.,1.4); return pow(abs(c),8.); }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float net=lightNet(vStream.xz*.085,uTime*.3)+.6*lightNet(vStream.xz*.19+3.,uTime*.4);
        totalEmissiveRadiance+=vec3(.75,1.,.92)*net*.062; diffuseColor.a=min(1.,diffuseColor.a+net*.045);`,
      );
  };
  scene.add(water);
  const rest = g.attributes.position.array.slice();

  let raft = null;
  placeModel('models/n-raft.glb', 0.05, 1, 3.2, {
    yaw: 0.25,
    setup: (r) => {
      r.position.y = RAFT_FLOAT;
      raft = r;
    },
  });

  function update(progress, time) {
    uTime.value = time;
    if (progress >= RIVER_END) return;
    const a = g.attributes.position.array;
    for (let i = 0; i < a.length; i += 3)
      a[i + 1] = rest[i + 1] + Math.sin(a[i] * 0.32 + time * 1.1) * 0.1 + Math.sin(a[i + 2] * 0.41 + time * 0.8) * 0.08;
    g.attributes.position.needsUpdate = true;
    if (raft) {
      raft.position.y = RAFT_FLOAT + Math.sin(time * 1.1) * 0.08;
      raft.rotation.z = Math.sin(time * 0.9) * 0.04;
    }
  }

  return { update };
}
