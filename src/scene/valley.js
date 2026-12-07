// The 3D journey: builds the scene from its parts and renders a frame for a given progress along the path.
// The parts that scatter props draw from one seeded random stream (lib/math.js rnd), so the order they are
// built in below fixes where everything lands. Add new random parts at the end to keep the layout.
import * as THREE from 'three';
import { ss } from '../lib/math.js';
import { stationById, stationT } from '../data/stations.js';
import { SEA_LEVEL } from './dive.js';
import { createImmersedSea, createSeaLife } from './immersed.js';
import { createModelLoader } from './models.js';
import { biome, createTerrain, pathXZ } from './terrain.js';
import { createRenderer, createPostProcessing } from './renderer.js';
import { createAtmosphere } from './atmosphere.js';
import { createRiver } from './river.js';
import { color, createPropKit } from './props.js';
import { createSky } from './sky.js';
import { createFlora, createScatter } from './flora.js';
import { createGlowPoints } from './glow-points.js';
import { createLandmarks } from './landmarks.js';
import { createWeather } from './weather.js';
import { createFireworks } from './fireworks.js';
import { createShootingStar } from './shooting-star.js';
import { createGates } from './gates.js';
import { createCameraRig } from './camera-rig.js';

const SEA_COAST = 0.688; // where the land meets the sea along the path
const SEA_NEARBY = 0.55; // past this the sea is close enough to draw
const WIRE_FADE = [0.15, 0.32]; // the canyon's wire lines come in on the way to the cave
const PATH_LIGHT_INTENSITY = 2.4;

const isUnderwater = (id) => Boolean(stationById[id]?.underwater);

// Returns null where WebGL 2 is not available.
export function createValley(container, { isMobile, reduceMotion }) {
  const view = createRenderer(container, { isMobile });
  if (!view) return null;
  const { renderer, pixelRatio } = view;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(isMobile ? 66 : 56, innerWidth / innerHeight, 0.1, 2200);
  const seaMoonDirection = new THREE.Vector3(0.12, 0.15, -1).normalize();
  const seaHorizonColor = color(0x435d78);

  const { sampleH, slopeAt, stationPos, wireMaterial } = createTerrain(scene, isMobile);
  const models = createModelLoader(scene, stationPos);
  const { loadModel, placeModel, scatterModel } = models;
  const wireMat = new THREE.MeshBasicMaterial({
    color: 0x7d93d6,
    wireframe: true,
    transparent: true,
    opacity: 0.8,
  });

  const river = createRiver(scene, { placeModel });
  const immersedWater = createImmersedSea(pathXZ.getPointAt(stationT('immersed')), {
    isMobile,
    reduceMotion,
    seaCoast: pathXZ.getPointAt(SEA_COAST).z,
    seaHorizon: pathXZ.getPointAt(1).z - 640,
    seaMoonDirection,
    seaHorizonColor,
  });
  const atmosphere = createAtmosphere(scene, { seaHorizonColor, waterFog: immersedWater.fog });
  const seaLife = createSeaLife(pathXZ, loadModel, { isMobile, reduceMotion });
  scene.add(immersedWater.group, seaLife.group);

  const kit = createPropKit(scene);
  const sky = createSky(scene, kit, {
    isMobile,
    pixelRatio,
    waterFog: immersedWater.fog,
    seaHorizonColor,
    seaMoonDirection,
  });
  const scatter = createScatter(sampleH);
  const crystals = createFlora(kit, { scatter, slopeAt, scatterModel, wireMat, isMobile });
  const glowPoints = createGlowPoints(scene, { scatter, isMobile, reduceMotion, pixelRatio });
  const landmarks = createLandmarks(scene, kit, { sampleH, stationPos, placeModel, loadModel, crystals });
  glowPoints.addFlames(landmarks.flames);
  const weather = createWeather(scene, { isMobile, pixelRatio, campfire: landmarks.campfire });
  const fireworks = createFireworks(scene, kit, { isMobile, reduceMotion, pixelRatio });
  const shootingStar = createShootingStar(scene);
  createGates(scene, kit, { sampleH, stationPos, placeModel });

  // a soft light just ahead on the path, so the way stays lit at night (there is no visible source)
  const pathLight = new THREE.PointLight(0xa6e4ff, PATH_LIGHT_INTENSITY, 12, 2);
  scene.add(pathLight);

  const post = createPostProcessing(renderer, scene, camera, { isMobile });
  resize();
  const rig = createCameraRig(camera, { sampleH, anchors: landmarks.anchors, reduceMotion });

  function render({ progress, openId, time, dt, speed, speedS, disperse, mouse }) {
    const { dive, ocean } = rig.update({ progress, openId, time, dt, speed, mouse });
    const eye = camera.position;
    const submerged = dive > 0 ? ss(-0.1, 1.15, SEA_LEVEL - eye.y) : 0;
    sky.update({ eye, ocean, submerged, time });
    for (const anchor of landmarks.anchors) anchor.visibility = isUnderwater(anchor.id) ? submerged : 1 - ocean;
    wireMaterial.opacity = 0.27 + 0.63 * ss(WIRE_FADE[0], WIRE_FADE[1], progress);

    const w = biome(progress);
    atmosphere.update({ w, ocean, submerged });
    immersedWater.update({
      nearby: progress > SEA_NEARBY,
      depth: submerged,
      ocean,
      time,
      pixelRatio: pixelRatio.value,
      atmosphere: scene.fog,
      eye,
    });
    seaLife.update(progress, time, speed, isUnderwater(openId));
    glowPoints.update({ time, mouse, disperse, fogDensity: scene.fog.density, submerged });

    landmarks.update(time, dt);
    rig.cameraPoint(Math.min(1, progress + 0.016), pathLight.position);
    pathLight.position.y += -1.1 + Math.sin(time * 1.4) * 0.25;
    pathLight.position.x += 1.2 + Math.sin(time * 0.6) * 1.1;
    pathLight.intensity = PATH_LIGHT_INTENSITY * (1 - ocean);
    river.update(progress, time);
    weather.update({ progress, w, ocean, submerged, time, eye });
    fireworks.update(progress, time);
    shootingStar.update({ camera, time, dt, submerged });

    post.render({
      time,
      vignette: speedS * (1 - submerged * 0.65),
      aberration: (speedS * 0.6 + disperse * 0.4) * (1 - submerged * 0.7),
    });
    return submerged;
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    view.resize();
    post.resize(pixelRatio.value);
    glowPoints.uniforms.uAspect.value = camera.aspect;
  }

  return {
    camera,
    anchors: landmarks.anchors,
    render,
    resize,
    get assetsReady() {
      return models.ready;
    },
    get assetsProgress() {
      return models.progress;
    },
  };
}
