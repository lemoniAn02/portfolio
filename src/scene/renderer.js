// The WebGL renderer, sized to the window within a pixel budget, and the post-processing chain:
// bloom, then a final pass with vignette, chromatic fringe and film grain.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const PIXEL_LIMIT = { mobile: 2_400_000, desktop: 4_000_000 };
const MAX_PIXEL_RATIO = { mobile: 1.3, desktop: 1.6 };
const BLOOM_SCALE = 0.75; // the bloom is blurred at a smaller resolution than the scene

// Returns null where WebGL 2 is not available.
export function createRenderer(container, { isMobile }) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', {
    powerPreference: 'high-performance',
    antialias: false,
    stencil: true,
  });
  if (!context) return null;

  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: false });
  const device = isMobile ? 'mobile' : 'desktop';
  const renderPixelRatio = () =>
    Math.min(
      devicePixelRatio || 1,
      MAX_PIXEL_RATIO[device],
      Math.sqrt(PIXEL_LIMIT[device] / (innerWidth * innerHeight)),
    );
  // one uniform object shared by every point material, so a resize reaches them all
  const pixelRatio = { value: renderPixelRatio() };
  renderer.setPixelRatio(pixelRatio.value);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.appendChild(renderer.domElement);

  function resize() {
    pixelRatio.value = renderPixelRatio();
    renderer.setPixelRatio(pixelRatio.value);
    renderer.setSize(innerWidth, innerHeight);
  }

  return { renderer, pixelRatio, resize };
}

export function createPostProcessing(renderer, scene, camera, { isMobile }) {
  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(innerWidth, innerHeight, {
      type: THREE.HalfFloatType,
      samples: 2,
    }),
  );
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), isMobile ? 0.28 : 0.34, 0.5, 0.9);
  composer.addPass(bloom);
  const finalPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0 }, uAberr: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVig,uAberr; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec2 c=vUv-.5; float d=length(c)*1.4142; vec2 off=c*(.002+uAberr*.01)*d;
        float r=texture2D(tDiffuse,vUv+off).r, g=texture2D(tDiffuse,vUv).g, b=texture2D(tDiffuse,vUv-off).b; vec3 col=vec3(r,g,b);
        float vig=1.-smoothstep(.5,1.35-.4*uVig,d); col*=mix(.42,1.,vig);
        col+=(hash(gl_FragCoord.xy+fract(uTime)*7.)-.5)*.006;
        gl_FragColor=vec4(col,1.); }`,
  });
  composer.addPass(finalPass);
  composer.addPass(new OutputPass());

  function resize(pixelRatio) {
    composer.setPixelRatio(pixelRatio);
    composer.setSize(innerWidth, innerHeight);
    bloom.setSize(innerWidth * pixelRatio * BLOOM_SCALE, innerHeight * pixelRatio * BLOOM_SCALE);
  }

  // vignette and aberration grow with speed (0 – 1)
  function render({ time, vignette, aberration }) {
    finalPass.uniforms.uTime.value = time;
    finalPass.uniforms.uVig.value = vignette;
    finalPass.uniforms.uAberr.value = aberration;
    composer.render();
  }

  return { resize, render };
}
