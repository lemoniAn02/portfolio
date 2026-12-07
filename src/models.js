import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

export function createModelLoader(scene, stationPos) {
  const gltf = new GLTFLoader();
  const modelCache = new Map();
  let pendingModels = 0,
    startedModels = 0;

  async function loadModel(url, onReady, { hide, flat = true } = {}) {
    if (!modelCache.has(url)) {
      modelCache.set(
        url,
        gltf.loadAsync(url).catch((error) => {
          console.warn('3D 모델을 불러오지 못했습니다.', url, error);
          return null;
        }),
      );
    }
    pendingModels++;
    startedModels++;
    try {
      const model = await modelCache.get(url);
      if (!model) return;
      const root = clone(model.scene);
      const materials = new Map();
      function prepareMaterial(material) {
        if (!material?.isMeshStandardMaterial) return material;
        if (materials.has(material)) return materials.get(material);
        const copy = material.clone();
        copy.roughness = Math.max(copy.roughness, 0.8);
        copy.metalness = 0;
        if (flat) copy.flatShading = true;
        materials.set(material, copy);
        return copy;
      }
      root.traverse((node) => {
        if (hide?.test(node.name)) node.visible = false;
        if (!node.isMesh) return;
        node.material = Array.isArray(node.material)
          ? node.material.map(prepareMaterial)
          : prepareMaterial(node.material);
      });
      onReady(root);
    } catch (error) {
      console.warn('3D 모델을 배치하지 못했습니다.', url, error);
    } finally {
      pendingModels--;
    }
  }

  function placeModel(url, t, side, distance, options = {}) {
    const { y = 0, yaw = 0, scale = 1, setup } = options;
    loadModel(
      url,
      (root) => {
        const position = stationPos(t, side, distance);
        root.position.set(position.x, position.y + y, position.z);
        root.rotation.y = position.yaw + yaw;
        root.scale.setScalar(scale);
        setup?.(root, position);
        scene.add(root);
      },
      options,
    );
  }

  function scatterModel(url, items, setup, options) {
    if (!items.length) return;
    // Every mesh in the GLB must use the same placement for a given instance.
    const transform = new THREE.Object3D();
    const tint = new THREE.Color();
    const placements = items.map((item) => {
      transform.position.set(item.x, item.h, item.z);
      transform.rotation.set(0, 0, 0);
      transform.scale.set(1, 1, 1);
      tint.setRGB(1, 1, 1);
      setup(item, transform, tint);
      transform.updateMatrix();
      return { transform: transform.matrix.clone(), color: tint.clone() };
    });
    loadModel(
      url,
      (root) => {
        root.updateMatrixWorld(true);
        const matrix = new THREE.Matrix4();
        root.traverseVisible((node) => {
          if (!node.isMesh) return;
          const instances = new THREE.InstancedMesh(node.geometry, node.material, placements.length);
          placements.forEach(({ transform, color }, index) => {
            matrix.multiplyMatrices(transform, node.matrixWorld);
            instances.setMatrixAt(index, matrix);
            instances.setColorAt(index, color);
          });
          scene.add(instances);
        });
      },
      options,
    );
  }

  return {
    loadModel,
    placeModel,
    scatterModel,
    get ready() {
      return pendingModels === 0;
    },
    /** Share of the placed models that have finished loading, 0 – 1. */
    get progress() {
      return startedModels ? 1 - pendingModels / startedModels : 1;
    },
  };
}
