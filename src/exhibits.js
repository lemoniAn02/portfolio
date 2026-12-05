import { ss } from './math.js';
import { stations, stationById } from './stations.js';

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

export function createExhibitUI(anchors, navigate, closeExhibit) {
  const ui = document.getElementById('ui');
  const hero = document.getElementById('hero');
  const trail = document.getElementById('trail');
  const fill = document.getElementById('trailFill');
  const hotspotList = document.getElementById('hots');
  const lightbox = document.getElementById('lightbox');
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
      const button = createLabelButton(station.landmark + ' · ' + station.label);
      button.className = 'hot';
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
  const projected = anchors[0]?.pos.clone();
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
    if (lightbox.open) return;
    if (!event.target.closest('.panel, .hot, header, .trail, .corner')) closeExhibit();
  });

  function update(progress, openId, camera, submerged) {
    const nextHeroOpacity = 1 - ss(0.012, 0.06, progress);
    if (nextHeroOpacity !== heroOpacity) {
      heroOpacity = nextHeroOpacity;
      hero.style.opacity = heroOpacity;
      hero.inert = heroOpacity <= 0.5;
    }
    if (!openId) keyboardDestination = null;
    for (const panel of panels) {
      const distance = Math.abs(progress - panel.station.t);
      const reach = panel.station.reach ?? 0.1;
      const medium = panel.station.id === 'immersed' ? submerged : 1 - submerged;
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
      nearestDistance = 0.085;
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
        const reach = station.reach ?? 0.09;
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
    projected.copy(anchor.pos).project(camera);
    const x = Math.round(((projected.x + 1) * innerWidth) / 2 - hotspotBounds.left);
    const y = Math.round(((1 - projected.y) * innerHeight) / 2 - hotspotBounds.top);
    const nearObject =
      projected.z >= -1 &&
      projected.z <= 1 &&
      x >= hotspotSize.width / 2 &&
      x <= hotspotBounds.width - hotspotSize.width / 2 &&
      y >= hotspotSize.height / 2 &&
      y <= hotspotBounds.height - hotspotSize.height / 2;
    button.classList.toggle('on-object', nearObject);
    if (nearObject) {
      button.style.setProperty('--hot-x', x + 'px');
      button.style.setProperty('--hot-y', y + 'px');
    }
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
