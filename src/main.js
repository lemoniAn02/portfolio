import { clamp } from './lib/math.js';
import { toScreen } from './lib/screen.js';
import { stationById } from './data/stations.js';
import { createExhibitUI, initContact, initGallery } from './ui/exhibits.js';
import { createAmbientSound } from './lib/audio.js';
import { moveAlongJourney } from './scene/dive.js';
import { createProjectDetail } from './ui/detail.js';

const KEY_STEPS = new Map([
  ['ArrowDown', 0.04],
  ['PageDown', 0.04],
  [' ', 0.04],
  ['ArrowUp', -0.04],
  ['PageUp', -0.04],
  ['ArrowRight', 0.02],
  ['ArrowLeft', -0.02],
]);
const SCROLL_STEP = 0.00016;
const WHEEL_LINE_HEIGHT = 16; // pixels per line when the wheel scrolls by lines
const TOUCH_SCALE = 3.2; // a finger drag moves further than the same distance of wheel
const EXHIBIT_CLOSE_DISTANCE = 0.11;
// Scrolling on with an exhibit open closes it after about two wheel notches,
// so the next stop is met with its own marker instead of sliding by behind the panel.
const EXHIBIT_SCROLL_AWAY = 0.035;
const ASSET_WAIT_MS = 12000;
// the phone layout; the same width as the media queries in styles/*.css
const MOBILE_QUERY = '(max-width: 820px), (pointer: coarse)';
// the bird leaves the title past JOURNEY_AWAY and comes back below JOURNEY_BACK (a gap so it does not flicker)
const JOURNEY_AWAY = 0.006,
  JOURNEY_BACK = 0.004;

initGallery();
initContact();
startJourney();

async function startJourney() {
  const loader = document.getElementById('loader');
  const container = document.querySelector('.js-canvas-container');
  const isMobile = matchMedia(MOBILE_QUERY).matches;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The loading scene is in the page from the first paint, so the static fallback underneath never flashes.
  // The loading scene follows window.loaderProgress (read by src/loader.js); once ready, it opens out of the way.
  const reportProgress = (value) => (window.loaderProgress = Math.max(window.loaderProgress || 0, value));
  reportProgress(0.15);
  let loaderDone = false;
  const hideLoader = (open) => {
    if (loader.hidden || loaderDone) return;
    loaderDone = true;
    reportProgress(1);
    if (!open || reduceMotion) loader.hidden = true;
    else if (window.openLoader) window.openLoader();
    else {
      loader.classList.add('out');
      setTimeout(() => (loader.hidden = true), 800);
    }
  };

  let valley;
  try {
    const { createValley } = await import('./scene/valley.js');
    reportProgress(0.3);
    valley = createValley(container, { isMobile, reduceMotion });
  } catch (error) {
    console.warn('3D 전시를 초기화하지 못했습니다.', error);
    container.replaceChildren();
  }
  if (!valley) {
    hideLoader(false);
    return;
  }

  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const ambient = AudioContext ? createAmbientSound(AudioContext) : null;
  const soundButton = document.getElementById('sound');
  soundButton.hidden = !ambient;
  soundButton.addEventListener('click', async () => {
    try {
      soundButton.setAttribute('aria-pressed', String(await ambient.toggle()));
    } catch {
      soundButton.hidden = true;
    }
  });

  let progress = 0,
    target = 0,
    openId = null,
    scrolledSinceOpen = 0;
  let mouse = null,
    touchY = null,
    touchId = null,
    hoveringStart = false;
  let speedS = 0,
    disperse = 0;
  const ui = createExhibitUI(valley.anchors, goTo, closeExhibit);
  const detail = createProjectDetail({ navigate: goTo, anchors: valley.anchors, camera: valley.camera });
  const dialogs = [document.getElementById('lightbox'), document.getElementById('contact')];
  const dialogOpen = () => dialogs.some((dialog) => dialog.open);
  const go = document.getElementById('go');

  function closeExhibit() {
    if (!openId) return;
    openId = null;
    if (Object.hasOwn(stationById, location.hash.slice(1))) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  function goTo(id, updateHash = true) {
    if (!Object.hasOwn(stationById, id)) return;
    target = stationById[id].t;
    openId = id === 'hero' ? null : id;
    scrolledSinceOpen = 0;
    if (updateHash && location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
  }

  function move(delta) {
    target = moveAlongJourney(target, delta);
    if (!openId) return;
    scrolledSinceOpen += Math.abs(delta);
    if (scrolledSinceOpen > EXHIBIT_SCROLL_AWAY) closeExhibit();
  }

  function isPanelScroll(element) {
    const panel = element.closest('.panel');
    return panel && panel.scrollHeight > panel.clientHeight + 2;
  }

  addEventListener('hashchange', () => goTo(location.hash.slice(1) || 'hero', false));
  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    mouse = { x: (event.clientX / innerWidth) * 2 - 1, y: 1 - (event.clientY / innerHeight) * 2 };
  });
  document.documentElement.addEventListener('pointerleave', () => {
    mouse = null;
  });
  go.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    hoveringStart = true;
  });
  go.addEventListener('pointerleave', () => {
    hoveringStart = false;
  });

  addEventListener(
    'wheel',
    (event) => {
      if (detail.modal || dialogOpen() || event.ctrlKey || isPanelScroll(event.target)) return;
      const unit = event.deltaMode === 1 ? WHEEL_LINE_HEIGHT : event.deltaMode === 2 ? innerHeight : 1;
      move(event.deltaY * unit * SCROLL_STEP);
    },
    { passive: true },
  );

  addEventListener(
    'touchstart',
    (event) => {
      const touch = event.touches[0];
      touchId =
        event.touches.length === 1 && !detail.modal && !dialogOpen() && !isPanelScroll(event.target)
          ? touch.identifier
          : null;
      touchY = touch?.clientY;
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (event) => {
      const touch = event.touches[0];
      if (touchId === null || event.touches.length !== 1 || touch.identifier !== touchId) return;
      move((touchY - touch.clientY) * SCROLL_STEP * TOUCH_SCALE);
      touchY = touch.clientY;
    },
    { passive: true },
  );
  function endTouch() {
    touchId = null;
  }
  addEventListener('touchend', endTouch, { passive: true });
  addEventListener('touchcancel', endTouch, { passive: true });

  addEventListener('keydown', (event) => {
    if (dialogOpen() || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (detail.modal) {
      if (event.key === 'Escape') detail.closePortal();
      return;
    }
    if (event.key === 'Escape' && openId) {
      closeExhibit();
      return;
    }
    if (event.target.closest('input, textarea, select, [contenteditable]')) return;
    if ((event.key === ' ' || event.key === 'Enter') && event.target.closest('a, button')) return;
    if (event.key === 'Enter' && !openId && ui.activeId && ui.activeId !== 'hero') goTo(ui.activeId);
    if (openId && isPanelScroll(event.target)) return;
    const step = KEY_STEPS.get(event.key);
    if (step !== undefined) move(step);
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = 1;
    else return;
    event.preventDefault();
  });

  addEventListener('resize', valley.resize);
  document.body.classList.add('explore');
  goTo(location.hash.slice(1), false);
  detail.restore();
  if (reduceMotion) progress = target;

  // The bird on the opening title (src/loader.js) flies off into the canyon when the journey starts, and is back
  // on the title when the journey returns to the start. It flies toward the middle of the view, far ahead.
  let journeyAway = false;
  function vanishingPoint() {
    const camera = valley.camera;
    const ahead = camera.getWorldDirection(camera.position.clone()).multiplyScalar(400).add(camera.position);
    return toScreen(ahead, camera);
  }

  const started = performance.now();
  let lastFrame = started,
    revealed = false;
  function frame(now) {
    const dt = Math.max(0.001, Math.min(0.05, (now - lastFrame) / 1000));
    lastFrame = now;
    const previousProgress = progress;
    progress += (target - progress) * (1 - Math.exp(-dt * (reduceMotion ? 9 : 3.2)));
    if (Math.abs(target - progress) < 0.0001) progress = target;
    const speed = Math.abs(progress - previousProgress) / dt;
    speedS += (clamp(speed * 28, 0, 1) - speedS) * (1 - Math.exp(-dt * 3));
    disperse += ((hoveringStart ? 1 : 0) - disperse) * (1 - Math.exp(-dt * 2.2));
    if (openId) {
      const station = stationById[openId];
      if (Math.abs(target - station.t) > (station.reach ?? EXHIBIT_CLOSE_DISTANCE)) closeExhibit();
    }
    // The portal hides the whole valley, so there is nothing to draw until it closes.
    if (detail.covering) {
      requestAnimationFrame(frame);
      return;
    }
    const submerged = valley.render({
      progress,
      openId,
      time: (now - started) / 1000,
      dt,
      speed,
      speedS,
      disperse,
      mouse,
    });
    ambient?.muffle(hoveringStart ? 1 : submerged);
    ui.update(progress, openId, valley.camera, submerged);
    if (journeyAway ? progress < JOURNEY_BACK : progress > JOURNEY_AWAY) {
      journeyAway = !journeyAway;
      dispatchEvent(new CustomEvent('journey', { detail: { away: journeyAway, to: vanishingPoint() } }));
    }
    if (!revealed) reportProgress(0.3 + 0.7 * valley.assetsProgress);
    if (!revealed && (valley.assetsReady || now - started > ASSET_WAIT_MS)) {
      revealed = true;
      hideLoader(true);
      ui.show();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
