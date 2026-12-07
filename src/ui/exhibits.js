import { ss } from '../lib/math.js';
import { toScreen } from '../lib/screen.js';
import { stations, stationById } from '../data/stations.js';

// How near a stop counts, in path progress, unless the station sets its own reach.
const PANEL_REACH = 0.1; // an open panel fades out past this
const HOTSPOT_REACH = 0.09; // a stop's button shows within this
const TRAIL_REACH = 0.085; // the trail marks the nearest stop within this
const HERO_FADE = [0.012, 0.06]; // the opening title fades as the walk begins

export function initGallery() {
  const dialog = document.getElementById('lightbox');
  const image = dialog.querySelector('img');
  let opener;
  document.querySelectorAll('.gallery button').forEach((button) => {
    button.addEventListener('click', () => {
      const thumbnail = button.querySelector('img');
      opener = button;
      image.src = thumbnail.currentSrc || thumbnail.src;
      image.alt = thumbnail.alt;
      dialog.showModal();
    });
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('button')) dialog.close();
  });
  dialog.addEventListener('close', () => opener?.focus({ preventScroll: true }));
}

// The header pill opens contact details right under itself, so asking for them never costs the visitor their spot on the path.
export function initContact() {
  const dialog = document.getElementById('contact');
  const opener = document.querySelector('[data-contact]');
  const place = () => {
    const pill = opener.getBoundingClientRect();
    dialog.style.setProperty('--contact-top', Math.round(pill.bottom + 10) + 'px');
    dialog.style.setProperty('--contact-right', Math.max(16, Math.round(innerWidth - pill.right)) + 'px');
  };
  dialog.querySelector('.links').replaceWith(document.querySelector('#home .links').cloneNode(true));
  opener.addEventListener('click', (event) => {
    event.preventDefault();
    place();
    dialog.showModal();
  });
  addEventListener('resize', () => dialog.open && place());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('.close')) dialog.close();
  });
}

export function createExhibitUI(anchors, navigate, closeExhibit) {
  const ui = document.getElementById('ui');
  const hero = document.getElementById('hero');
  const trail = document.getElementById('trail');
  const fill = document.getElementById('trailFill');
  const hotspotList = document.getElementById('hots');
  const navLinks = [...ui.querySelectorAll('header [data-go]')];
  const availableStations = stations.filter(
    (station) => !station.landmark || document.getElementById(station.id),
  );
  const panels = availableStations
    .filter((station) => station.landmark)
    .map((station) => {
      const element = document.getElementById(station.id);
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'close';
      close.setAttribute('aria-label', '닫기');
      close.textContent = '×';
      close.addEventListener('click', closeExhibit);
      element.prepend(close);
      return { station, element, close, opacity: -1, visible: false };
    });
  const trailButtons = availableStations.map((station) => {
    const button = createLabelButton(station.label);
    button.setAttribute('aria-label', station.label);
    button.dataset.go = station.id;
    trail.append(button);
    return { station, button };
  });
  const hotspots = anchors
    .filter((anchor) => document.getElementById(anchor.id))
    .map((anchor) => {
      const station = stationById[anchor.id];
      const button = createLabelButton(station.button ?? station.landmark + ' · ' + station.label);
      button.className = 'hot';
      button.classList.toggle('lower-view', Boolean(station.showInLowerView));
      button.dataset.go = station.id;
      button.setAttribute('aria-controls', station.id);
      button.hidden = true;
      button.inert = true;
      hotspotList.append(button);
      return { anchor, station, button };
    });

  let keyboardDestination,
    opener,
    activeId,
    previousWidth,
    heroOpacity = -1;
  let shownHotspot, hotspotBounds, hotspotSize;
  let ready = false;
  let dotCenters = trailButtons.map(() => 0);
  new ResizeObserver(measureTrail).observe(trail);
  const projected = {};
  const invalidateHotspotBounds = () => {
    hotspotBounds = null;
  };
  addEventListener('resize', invalidateHotspotBounds);
  document.fonts?.ready.then(invalidateHotspotBounds);
  ui.inert = true;
  ui.addEventListener('click', (event) => {
    const control = event.target.closest('[data-go]');
    if (!control) return;
    event.preventDefault();
    opener = control.classList.contains('hot')
      ? trail.querySelector('[data-go="' + control.dataset.go + '"]')
      : control;
    keyboardDestination = event.detail === 0 ? control.dataset.go : null;
    navigate(control.dataset.go);
  });
  addEventListener('pointerdown', (event) => {
    if (document.querySelector('dialog[open]')) return;
    if (!event.target.closest('.panel, .hot, header, .trail, .corner, .detail-ui')) closeExhibit();
  });

  function update(progress, openId, camera, submerged) {
    const nextHeroOpacity = 1 - ss(HERO_FADE[0], HERO_FADE[1], progress);
    if (nextHeroOpacity !== heroOpacity) {
      heroOpacity = nextHeroOpacity;
      hero.style.opacity = heroOpacity;
      hero.inert = heroOpacity <= 0.5;
    }
    if (!openId) keyboardDestination = null;
    for (const panel of panels) {
      const distance = Math.abs(progress - panel.station.t);
      const reach = panel.station.reach ?? PANEL_REACH;
      const medium = panel.station.underwater ? submerged : 1 - submerged;
      const opacity = openId === panel.station.id ? (1 - ss(reach * 0.6, reach, distance)) * medium : 0;
      if (opacity !== panel.opacity) {
        panel.opacity = opacity;
        panel.element.style.opacity = opacity;
        panel.element.style.setProperty('--dy', (1 - opacity) * 18 + 'px');
      }
      const visible = ready && opacity > 0.4;
      if (visible === panel.visible && panel.element.inert === !visible) continue;
      const restoreFocus = !visible && panel.element.contains(document.activeElement);
      panel.visible = visible;
      panel.element.inert = !visible;
      panel.element.setAttribute('aria-hidden', String(!visible));
      if (visible && keyboardDestination === panel.station.id) {
        panel.close.focus({ preventScroll: true });
        keyboardDestination = null;
      } else if (restoreFocus) {
        const trailButton = trail.querySelector('[data-go="' + panel.station.id + '"]');
        const focusTarget = opener && !opener.closest('[inert]') ? opener : trailButton;
        focusTarget.focus({ preventScroll: true });
      }
    }

    updateHotspot(progress, openId, camera);

    let nearest,
      nearestDistance = TRAIL_REACH;
    for (const { station, button } of trailButtons) {
      const distance = Math.abs(progress - station.t);
      if (distance < nearestDistance) {
        nearest = station.id;
        nearestDistance = distance;
      }
      button.classList.toggle('passed', station.t < progress + 0.004);
    }
    if (nearest !== activeId) {
      activeId = nearest;
      for (const { button, station } of trailButtons) setActive(button, station.id === activeId);
      for (const link of navLinks) setActive(link, link.dataset.go === activeId);
    }
    const width = trailFillWidth(progress).toFixed(1) + 'px';
    if (width !== previousWidth) {
      fill.style.width = width;
      previousWidth = width;
    }
  }

  // The fill follows the dots, not raw progress: labels differ in width, so the dots are unevenly spaced.
  function measureTrail() {
    dotCenters = trailButtons.map(({ button }) => button.offsetLeft + button.offsetWidth / 2);
    const bar = fill.parentElement;
    bar.style.left = dotCenters[0] + 'px';
    bar.style.width = dotCenters.at(-1) - dotCenters[0] + 'px';
    previousWidth = null;
  }

  function trailFillWidth(progress) {
    const last = trailButtons.length - 1;
    let i = 0;
    while (i < last - 1 && progress > trailButtons[i + 1].station.t) i++;
    const from = trailButtons[i].station.t;
    const to = trailButtons[i + 1].station.t;
    const along = Math.min(1, Math.max(0, (progress - from) / (to - from)));
    return dotCenters[i] + (dotCenters[i + 1] - dotCenters[i]) * along - dotCenters[0];
  }

  function updateHotspot(progress, openId, camera) {
    let nearest,
      nearestDistance = Infinity;
    if (ready && !openId) {
      for (const hotspot of hotspots) {
        const { anchor, station } = hotspot;
        const distance = Math.abs(progress - station.t);
        const reach = station.reach ?? HOTSPOT_REACH;
        const proximity = 1 - ss(reach * 0.55, reach, distance);
        if (distance < nearestDistance && proximity * (anchor.visibility ?? 1) > 0.4) {
          nearest = hotspot;
          nearestDistance = distance;
        }
      }
    }

    if (nearest !== shownHotspot) {
      if (shownHotspot) {
        shownHotspot.button.hidden = true;
        shownHotspot.button.inert = true;
      }
      shownHotspot = nearest;
      hotspotSize = null;
      if (shownHotspot) {
        shownHotspot.button.inert = false;
        shownHotspot.button.hidden = false;
      }
    }
    if (!shownHotspot) return;

    const { anchor, button, station } = shownHotspot;
    if (station.showInLowerView) return;
    if (!hotspotBounds) {
      hotspotBounds = hotspotList.getBoundingClientRect();
      hotspotSize = null;
    }
    hotspotSize ??= { width: button.offsetWidth, height: button.offsetHeight };
    toScreen(anchor.pos, camera, projected);
    let x = projected.x - hotspotBounds.left;
    let y = projected.y - hotspotBounds.top;
    const halfWidth = hotspotSize.width / 2;
    const halfHeight = hotspotSize.height / 2;
    const centerX = hotspotBounds.width / 2;
    const centerY = hotspotBounds.height / 2;
    const reachX = Math.max(1, centerX - halfWidth);
    const reachY = Math.max(1, centerY - halfHeight);
    const behind = projected.z > 1;
    const nearObject =
      !behind && projected.z >= -1 && Math.abs(x - centerX) <= reachX && Math.abs(y - centerY) <= reachY;
    let pointsRight = false;
    if (!nearObject) {
      // Hang on the screen edge toward the exhibit. Behind the camera the projection is mirrored,
      // so flip the side and hold the button along the bottom edge.
      let dx = behind ? centerX - x : x - centerX;
      let dy = behind ? Math.max(Math.abs(y - centerY), reachY) : y - centerY;
      const scale = Math.min(reachX / Math.max(Math.abs(dx), 0.001), reachY / Math.max(Math.abs(dy), 0.001));
      x = centerX + dx * scale;
      y = centerY + dy * scale;
      pointsRight = dx > 0;
      button.style.setProperty('--hot-angle', Math.round((Math.atan2(dy, dx) * 180) / Math.PI) + 'deg');
    }
    button.classList.toggle('on-object', nearObject);
    button.classList.toggle('off-screen', !nearObject);
    button.classList.toggle('to-right', pointsRight);
    button.style.setProperty('--hot-x', Math.round(x) + 'px');
    button.style.setProperty('--hot-y', Math.round(y) + 'px');
  }

  return {
    update,
    get activeId() {
      return activeId;
    },
    show() {
      ready = true;
      ui.inert = false;
      ui.classList.add('on');
    },
  };
}

function createLabelButton(label) {
  const button = document.createElement('button');
  button.type = 'button';
  const marker = document.createElement('i');
  marker.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.textContent = label;
  button.append(marker, text);
  return button;
}

function setActive(element, active) {
  element.classList.toggle('active', active);
  if (active) element.setAttribute('aria-current', 'location');
  else element.removeAttribute('aria-current');
}
