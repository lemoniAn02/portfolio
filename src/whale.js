import * as THREE from 'three';

export function createWhale(loadModel) {
  const body = new THREE.Group();
  const phase = { value: 0 };
  loadModel(
    'models/i-humpback.glb',
    (model) => {
      // The source mesh faces +X. The swim path uses +Z as forward.
      model.rotation.y = -Math.PI / 2;
      model.scale.setScalar(1.34);
      model.traverse((node) => {
        if (!node.isMesh || node.material.name !== 'Authored humpback_whale coat') return;
        const material = node.material;
        material.emissiveMap = material.map;
        material.emissive.setHex(0xa3c4de);
        material.emissiveIntensity = 0.49;
        material.onBeforeCompile = (shader) => {
          shader.uniforms.uSwimPhase = phase;
          shader.vertexShader =
            `
          uniform float uSwimPhase;
          float tailLift(float x) {
            float tail = smoothstep(1.5, 7.0, -x);
            return sin(uSwimPhase - tail * 1.55) * tail * tail * .96;
          }
          ` +
            shader.vertexShader
              .replace(
                '#include <beginnormal_vertex>',
                `#include <beginnormal_vertex>
                objectNormal.x -= (tailLift(position.x + .02) - tailLift(position.x - .02)) * 25. * objectNormal.y;`,
              )
              .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                transformed.y += tailLift(position.x);`,
              );
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
            float moonRim = 1. - abs(dot(normal, normalize(vViewPosition)));
            outgoingLight += vec3(.014,.037,.057) * moonRim * moonRim;
            #include <opaque_fragment>`,
          );
        };
        material.needsUpdate = true;
      });
      body.add(model);
    },
    { flat: false },
  );

  return {
    body,
    animate(time) {
      phase.value = time * 1.44;
      body.rotation.x = Math.sin(time * 0.78) * 0.078;
      body.rotation.z = 0.23 + Math.sin(time * 0.72) * 0.093;
    },
  };
}
