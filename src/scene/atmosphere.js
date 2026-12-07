// Light and fog that follow the biome the camera is in, then the open sea and the water below it.
import * as THREE from 'three';
import { BIOMES, addWeighted } from './terrain.js';
import { color } from './props.js';

// fog colour and density per biome: river, cave, sand, snow
const FOG = {
  r: [color(0x35386a), 0.0066],
  c: [color(0x141226), 0.0105],
  s: [color(0x5a4458), 0.0058],
  n: [color(0x33405f), 0.0076],
};
const SKY_LIGHT = { r: color(0x8a92d6), c: color(0x6a62b0), s: color(0xd0a888), n: color(0x9aa8e0) };
const GROUND_LIGHT = 0x1e1a2c;
const WATER_LIGHT = color(0x8db7bd);
const UNDERWATER_FOG = 0.035; // extra fog density at the bottom of the dive
const MOON_INTENSITY = 0.9;

export function createAtmosphere(scene, { seaHorizonColor, waterFog }) {
  scene.fog = new THREE.FogExp2(FOG.r[0].getHex(), FOG.r[1]);
  const hemi = new THREE.HemisphereLight(SKY_LIGHT.r.getHex(), GROUND_LIGHT, 1);
  const moonLight = new THREE.DirectionalLight(0xc9d6ff, MOON_INTENSITY);
  moonLight.position.set(-160, 220, -420);
  scene.add(hemi, moonLight);

  const blend = new THREE.Color();
  // w: biome weights where the camera is
  function update({ w, ocean, submerged }) {
    blend.setRGB(0, 0, 0);
    let density = 0;
    for (const k of BIOMES) {
      addWeighted(blend, FOG[k][0], w[k]);
      density += FOG[k][1] * w[k];
    }
    scene.fog.color.copy(blend).lerp(seaHorizonColor, ocean).lerp(waterFog, submerged);
    scene.fog.density = density + submerged * UNDERWATER_FOG;

    hemi.intensity = 1.05 - 0.75 * w.c + 0.15 * w.s - 0.3 * w.n;
    moonLight.intensity = (MOON_INTENSITY - 0.8 * w.c) * (1 - 0.72 * submerged);
    hemi.color.setRGB(0, 0, 0);
    for (const k of BIOMES) addWeighted(hemi.color, SKY_LIGHT[k], w[k]);
    hemi.color.lerp(WATER_LIGHT, submerged);
  }

  return { update };
}
