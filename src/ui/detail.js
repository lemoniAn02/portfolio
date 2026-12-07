import { clamp } from '../lib/math.js';
import { toScreen } from '../lib/screen.js';
import { stationById } from '../data/stations.js';
import { createReel } from './reel.js';
import { projects } from '../data/projects.js';

// Project detail: a full-screen page that opens over the valley like a portal.
// Hero video with the project name → picture marquee → overview → role → architecture → troubleshooting.
const DETAIL_IDS = Object.keys(projects);
const OPEN_MS = 820;
const OPEN_EASING = 'cubic-bezier(.7,0,.2,1)'; // src/loader.js opens the first view on the same curve
const TITLE_BASE = 100; // px; the name is laid out at this size, then scaled to fit
const TITLE_FONT = TITLE_BASE + 'px "Alfa Slab One"';
const TITLE_MAX_HEIGHT = 0.34; // share of the hero's height one line of the name may take
const GIANT_FILL = 0.96; // share of the column a section's giant word may span
const STACK_BELOW = 640; // narrower than this, a name of several words takes a line per word
const STACK_TOP = 84; // px, where the first troubleshooting card sticks (set on .d-stack for detail.css)
const STACK_STEP = 26; // px, how much lower each next card sticks

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className, text) {
  const node = element('button', className, text);
  node.type = 'button';
  return node;
}

function image(source, alt = '') {
  const node = element('img');
  node.src = source;
  node.alt = alt;
  node.loading = 'lazy';
  node.decoding = 'async';
  return node;
}

function list(className, items) {
  const node = element('ul', className);
  for (const item of items) node.append(element('li', '', item));
  return node;
}

const twoDigits = (number) => String(number).padStart(2, '0');

// '[게임] Noddsay' → { field: '게임', name: 'Noddsay' }
function projectName(id) {
  const station = stationById[id];
  const match = /^\[(.+?)\]\s*(.+)$/.exec(station.button ?? '');
  return match ? { field: match[1], name: match[2] } : { field: '', name: station.label };
}

const ICON = {
  // pause bars and play triangle share one button; .detail-controls shows the one that fits data-state
  toggle:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pause" d="M9 6v12M15 6v12"/><path class="play" d="M8 5.5v13l10.5-6.5Z"/></svg>',
  // the same speaker as the valley's sound button: waves when it sounds, a cross when muted
  sound:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5Z"/><path class="waves" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="cross" d="m16 10 4 4m0-4-4 4"/></svg>',
};

// An icon-only control: the label is read out and shown as a tooltip, data-state picks the drawing.
function iconButton(icon) {
  const node = button('detail-icon');
  node.innerHTML = icon;
  return node;
}

function setIcon(node, state, label) {
  node.dataset.state = state;
  node.setAttribute('aria-label', label);
  node.title = label;
}

// One video element per project, kept between visits. Its poster is the video's own first frame, saved beside it
// under the same name (video/roady.mp4 → video/roady.jpg), so the hero does not change picture when playback starts.
const videos = new Map();
function videoFor(panel) {
  const source = panel.dataset.video;
  if (!source) return null;
  let video = videos.get(source);
  if (!video) {
    video = element('video', 'detail-media');
    video.poster = source.replace(/\.\w+$/, '.jpg');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = source;
    videos.set(source, video);
  }
  return video;
}

// Fetch ahead of the click so the hero plays at once: the header when the project's panel opens,
// the opening seconds once the pointer reaches the detail button.
function warmVideo(panel, eager) {
  if (navigator.connection?.saveData) return;
  const video = videoFor(panel);
  if (video && eager) video.preload = 'auto';
}

/* The hero's moving picture: the panel's data-video file, or its gallery as a slideshow until there is one. */
function createMedia(panel) {
  const pictures = [...panel.querySelectorAll('.gallery img')].map((picture) => picture.getAttribute('src'));
  const video = videoFor(panel);
  if (video) {
    // every visit starts from the top, without sound; it rewinds on the way out so the next one opens on the first frame
    const rewind = () => {
      if (video.currentTime) video.currentTime = 0;
    };
    video.preload = 'auto';
    video.muted = true;
    rewind();
    return {
      element: video,
      video,
      play: () => video.play().catch(() => {}),
      pause: () => video.pause(),
      leave() {
        video.pause();
        rewind();
      },
    };
  }
  const reel = createReel(pictures);
  reel.canvas.className = 'detail-media';
  let playing = false;
  let last = 0;
  function tick(now) {
    if (!playing) return;
    reel.step(Math.min(0.1, (now - last) / 1000));
    last = now;
    requestAnimationFrame(tick);
  }
  return {
    element: reel.canvas,
    play() {
      if (playing) return;
      playing = true;
      last = performance.now();
      requestAnimationFrame(tick);
    },
    pause() {
      playing = false;
    },
    leave() {
      playing = false;
    },
  };
}

/* A section's opening: a giant English word, the Korean headline under it. */
function sectionHead(word, headline, page) {
  const head = element('div', 'd-head');
  const giant = element('p', 'd-giant');
  const text = element('span', '', word);
  giant.append(text);
  giant.setAttribute('aria-hidden', 'true');
  // The word takes the size detail.css gives it, and shrinks when that would run past the column.
  function fit() {
    giant.style.fontSize = '';
    const available = giant.clientWidth * GIANT_FILL;
    const width = text.offsetWidth;
    if (!available || !width || width <= available) return;
    giant.style.fontSize = ((parseFloat(getComputedStyle(giant).fontSize) * available) / width).toFixed(1) + 'px';
  }
  page.onResize(fit);
  document.fonts?.load(TITLE_FONT).then(fit, () => {});
  head.append(page.fade(giant), page.fade(element('h2', 'd-headline', headline), 0.12));
  return head;
}

/* Two rows of pictures that slide apart as the page scrolls. */
function buildMarquee(pictures, page) {
  const section = element('section', 'd-marquee');
  section.setAttribute('aria-hidden', 'true');
  const half = Math.ceil(pictures.length / 2);
  const rows = [pictures.slice(0, half), pictures.slice(half)].map((row) => {
    const track = element('div', 'd-marquee-row');
    for (let copy = 0; copy < 3; copy++) for (const source of row) track.append(image(source));
    section.append(track);
    return track;
  });
  let spans = [0, 0];
  page.onResize(() => {
    spans = rows.map((track) => track.scrollWidth / 3);
  });
  page.onScroll((viewport) => {
    const offset = page.reduceMotion ? 0 : (viewport - section.getBoundingClientRect().top) * 0.3;
    rows[0].style.transform = 'translateX(' + (offset - 200 - spans[0]).toFixed(1) + 'px)';
    rows[1].style.transform = 'translateX(' + (-offset - 80).toFixed(1) + 'px)';
  });
  return section;
}

/* A paragraph whose letters light up one by one as it scrolls through the screen. */
function buildReveal(text, page) {
  const paragraph = element('p', 'd-reveal');
  paragraph.setAttribute('aria-label', text);
  const letters = [];
  for (const word of text.split(' ')) {
    const wordSpan = element('span');
    wordSpan.setAttribute('aria-hidden', 'true');
    for (const letter of word) {
      const span = element('span', '', letter);
      wordSpan.append(span);
      letters.push({ span, shown: -1 });
    }
    paragraph.append(wordSpan, ' ');
  }
  if (page.reduceMotion) {
    paragraph.classList.add('shown');
    return paragraph;
  }
  page.onScroll((viewport) => {
    const rect = paragraph.getBoundingClientRect();
    const start = viewport * 0.88;
    const progress = clamp((start - rect.top) / (start - viewport * 0.4 + rect.height), 0, 1) * 1.15;
    for (const [index, letter] of letters.entries()) {
      const shown = Math.round(clamp((progress - index / letters.length) / 0.12, 0, 1) * 20) / 20;
      if (shown === letter.shown) continue;
      letter.shown = shown;
      letter.span.style.opacity = (0.18 + 0.82 * shown).toFixed(2);
    }
  });
  return paragraph;
}

function buildMetric({ from, value, label }) {
  const metric = element('div', 'd-metric');
  const figure = element('b');
  if (from) figure.append(element('small', '', from + ' → '));
  figure.append(value);
  metric.append(figure);
  if (label) metric.append(element('span', '', label));
  return metric;
}

function buildOverview(data, page) {
  const section = element('section', 'd-section');
  const inner = element('div', 'd-inner');
  const facts = element('ul', 'd-facts');
  for (const fact of data.facts) facts.append(element('li', '', fact));

  const features = element('div', 'd-features');
  data.overview.features.forEach((feature, index) => {
    const card = element('figure', 'd-feature');
    const caption = element('figcaption');
    const number = element('span', 'd-number', twoDigits(index + 1));
    const title = element('b', '', feature.title);
    if (feature.mine) title.prepend(element('i', 'd-mine', '담당'));
    caption.append(number, title, element('p', '', feature.text));
    card.append(image(feature.image, feature.title), caption);
    features.append(page.fade(card, index * 0.1));
  });

  const results = element('div', 'd-results');
  const award = element('div', 'd-award');
  award.append(element('span', '', '성과'), element('b', '', data.results.award));
  const metrics = element('div', 'd-metrics');
  metrics.append(element('span', 'd-note', data.results.note));
  for (const metric of data.results.metrics) metrics.append(buildMetric(metric));
  results.append(award, metrics);

  const timeline = element('div', 'd-timeline');
  timeline.append(element('h3', '', data.timeline.title));
  const steps = element('ol');
  steps.style.setProperty('--steps', data.timeline.steps.length);
  for (const step of data.timeline.steps) {
    const item = element('li', step.major ? 'major' : '');
    const when = element('span', 'd-when', step.when);
    if (step.tag) when.append(element('b', '', step.tag));
    item.append(when, element('b', '', step.title), element('p', '', step.text));
    steps.append(item);
  }
  timeline.append(steps);

  inner.append(
    sectionHead('Overview', data.overview.headline, page),
    buildReveal(data.overview.text, page),
    page.fade(facts),
    features,
    page.fade(results),
    page.fade(timeline),
  );
  section.append(inner);
  return section;
}

/* The dark band: what I did, as a numbered list with the screen each line is about. */
function buildRoles(data, page) {
  const section = element('section', 'd-section d-roles');
  const inner = element('div', 'd-inner');
  const items = element('ol', 'd-role-list');
  data.roles.items.forEach((role, index) => {
    const item = element('li');
    const text = element('div');
    text.append(element('h3', '', role.title), element('p', '', role.text));
    item.append(element('span', 'd-role-number', twoDigits(index + 1)), text, image(role.image, role.title));
    items.append(page.fade(item, 0.05));
  });
  const more = element('ul', 'd-role-more');
  for (const role of data.roles.more) {
    const item = element('li');
    item.append(element('b', '', role.title), element('p', '', role.text));
    more.append(item);
  }
  inner.append(sectionHead('My role', data.roles.headline, page), items, page.fade(more));
  section.append(inner);
  return section;
}

function buildArchitecture(data, page) {
  const { architecture } = data;
  const section = element('section', 'd-section d-architecture');
  const inner = element('div', 'd-inner');
  const diagram = element('a', 'd-diagram' + (architecture.compact ? ' compact' : ''));
  diagram.href = architecture.image;
  diagram.target = '_blank';
  diagram.rel = 'noopener';
  diagram.append(image(architecture.image, architecture.alt));

  const columns = element('div', 'd-tech');
  const stack = element('div', 'd-stack-list');
  stack.append(element('h3', '', '기술 스택'));
  for (const { group, items } of architecture.stack) {
    const row = element('div');
    const chips = element('div', 'chips');
    for (const item of items) chips.append(element('span', 'chip', item));
    row.append(element('b', '', group), chips);
    stack.append(row);
  }
  const choices = element('div', 'd-choices');
  choices.append(element('h3', '', '핵심 기술 선택'));
  for (const choice of architecture.choices) {
    const item = element('div');
    item.append(element('b', '', choice.title), element('p', '', choice.text));
    choices.append(item);
  }
  columns.append(stack, choices);
  inner.append(sectionHead('Architecture', architecture.headline, page), page.fade(diagram), page.fade(columns));
  section.append(inner);
  return section;
}

function buildFlow(label, steps, mended) {
  const flow = element('div', 'd-flow' + (mended ? ' mended' : ''));
  flow.append(element('span', '', label));
  steps.forEach((step, index) => {
    if (index) flow.append(element('i', '', '→'));
    flow.append(element('b', index === steps.length - 1 ? 'last' : '', step));
  });
  return flow;
}

function buildCase(item, index) {
  const card = element('article', 'd-card');
  const top = element('div', 'd-card-top');
  const title = element('div');
  title.append(element('span', 'd-tag', item.tag + ' · 사례 ' + (index + 1)), element('h3', '', item.title));
  top.append(element('span', 'd-card-number', twoDigits(index + 1)), title);

  const left = element('div', 'd-card-side');
  if (item.image) {
    const figure = element('figure');
    figure.append(image(item.image, item.caption ?? item.title));
    if (item.caption) figure.append(element('figcaption', '', item.caption));
    left.append(figure);
  }
  if (item.before) {
    const flows = element('div', 'd-flows');
    flows.append(buildFlow('이전', item.before, false), buildFlow('수정', item.after, true));
    left.append(flows);
  }
  if (item.extra) {
    const extra = element('div', 'd-extra');
    extra.append(element('b', '', item.extra.title), list('', item.extra.items));
    left.append(extra);
  }

  const right = element('div');
  const rows = element('dl');
  for (const [term, text] of item.rows) {
    rows.append(element('dt', '', term), element('dd', term === '결과' ? 'result' : '', text));
  }
  const retro = element('p', 'd-retro');
  retro.append(element('b', '', '회고'), item.retro);
  right.append(rows, retro);

  const body = element('div', 'd-card-body');
  if (left.childElementCount) body.append(left);
  else body.classList.add('single');
  body.append(right);
  card.append(top, body);
  return card;
}

function buildFeedback(feedback, index) {
  const card = element('article', 'd-card d-feedback');
  const top = element('div', 'd-card-top');
  const title = element('div');
  title.append(element('span', 'd-tag', feedback.sub), element('h3', '', feedback.title));
  top.append(element('span', 'd-card-number', twoDigits(index + 1)), title);

  const body = element('div', 'd-card-body');
  const left = element('div');
  left.append(list('d-changes', feedback.items));
  const right = element('div', 'd-card-side');
  if (feedback.metrics) {
    const metrics = element('div', 'd-metrics');
    metrics.append(element('span', 'd-note', feedback.metricsTitle));
    for (const metric of feedback.metrics) metrics.append(buildMetric(metric));
    right.append(metrics);
  }
  if (feedback.image) {
    const figure = element('figure', 'tall');
    figure.append(image(feedback.image, feedback.caption), element('figcaption', '', feedback.caption));
    right.append(figure);
  }
  body.append(left);
  if (right.childElementCount) body.append(right);
  else body.classList.add('single');
  card.append(top, body);
  return card;
}

/* Troubleshooting cards stack as they scroll: each sticks under the top and shrinks a little under the next. */
function buildCases(data, page) {
  const section = element('section', 'd-section d-cases');
  const inner = element('div', 'd-inner');
  const stack = element('div', 'd-stack');
  stack.style.setProperty('--stack-top', STACK_TOP + 'px');
  stack.style.setProperty('--stack-step', STACK_STEP + 'px');
  const cards = data.cases.items.map(buildCase);
  cards.push(buildFeedback(data.feedback, cards.length));
  cards.forEach((card, index) => {
    card.style.setProperty('--i', index);
    stack.append(card);
  });

  const stickTop = (index) => STACK_TOP + index * STACK_STEP;
  let tops = [];
  let heights = [];
  let sticky = false;
  page.onResize((viewport) => {
    stack.classList.remove('sticky');
    for (const card of cards) card.style.transform = '';
    tops = cards.map((card) => card.offsetTop);
    heights = cards.map((card) => card.offsetHeight);
    // Only when every card fits under its resting place; a taller card would hide its own end.
    sticky = !page.reduceMotion && heights.every((height, index) => stickTop(index) + height + 16 <= viewport);
    stack.classList.toggle('sticky', sticky);
  });
  page.onScroll(() => {
    if (!sticky) return;
    const stackTop = stack.getBoundingClientRect().top - page.top();
    cards.forEach((card, index) => {
      const past = clamp((stickTop(index) - stackTop - tops[index]) / heights[index], 0, 1);
      const scale = 1 - past * (cards.length - 1 - index) * 0.035;
      card.style.transform = scale < 1 ? 'scale(' + scale.toFixed(4) + ')' : '';
    });
  });

  inner.append(sectionHead('Troubleshooting', data.cases.headline, page), stack);
  section.append(inner);
  return section;
}

function buildClosing(data, id) {
  const closing = element('footer', 'd-closing');
  const inner = element('div', 'd-inner');
  if (data.links) {
    const links = element('div', 'd-links');
    for (const { label, href } of data.links) {
      const link = element('a', '', label);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener';
      links.append(link);
    }
    inner.append(links);
  }
  // Not a <nav>: the site's own nav rules (hidden links on narrow screens) would apply.
  const more = element('div', 'd-more');
  more.setAttribute('role', 'navigation');
  more.setAttribute('aria-label', '다른 프로젝트');
  more.append(element('span', '', '다른 프로젝트'));
  for (const other of DETAIL_IDS) {
    if (other === id) continue;
    const link = element('a', '', stationById[other].button);
    link.href = '#' + other + '/detail';
    link.dataset.detail = other;
    more.append(link);
  }
  inner.append(more);
  closing.append(inner);
  return closing;
}

function buildDetail(panel, id, scroller, reduceMotion) {
  const data = projects[id];
  const { field, name } = projectName(id);
  const view = element('div');

  /* shared scroll plumbing: one pass per frame for everything that follows the scroll */
  const scrollers = [];
  const resizers = [];
  let queued = false;
  const fadeObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        fadeObserver.unobserve(entry.target);
      }
    },
    { root: scroller, rootMargin: '0px 0px -6% 0px' },
  );
  const page = {
    reduceMotion,
    onScroll: (update) => scrollers.push(update),
    onResize: (update) => resizers.push(update),
    top: () => scroller.getBoundingClientRect().top,
    /** Mark a block to rise into place the first time it scrolls into view. */
    fade(node, delay = 0) {
      if (reduceMotion) return node;
      node.classList.add('d-fade');
      if (delay) node.style.transitionDelay = delay + 's';
      fadeObserver.observe(node);
      return node;
    },
  };
  function runScroll() {
    queued = false;
    for (const update of scrollers) update(scroller.clientHeight);
  }
  function queueScroll() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(runScroll);
  }

  /* hero: video edge to edge, the name across the bottom */
  const hero = element('section', 'detail-hero');
  const media = createMedia(panel);
  const controls = element('div', 'detail-controls');
  const toggle = iconButton(ICON.toggle);
  controls.append(toggle);
  let wanted = !reduceMotion;
  let inView = true;
  function sync() {
    if (wanted && inView) media.play();
    else media.pause();
    setIcon(toggle, wanted ? 'playing' : 'paused', wanted ? '일시정지' : '재생');
  }
  toggle.addEventListener('click', () => {
    wanted = !wanted;
    sync();
  });
  if (media.video) {
    const sound = iconButton(ICON.sound);
    const showSound = () =>
      setIcon(sound, media.video.muted ? 'muted' : 'sounding', media.video.muted ? '소리 켜기' : '소리 끄기');
    sound.addEventListener('click', () => {
      media.video.muted = !media.video.muted;
      showSound();
    });
    showSound();
    controls.append(sound);
  }

  const nameBlock = element('div', 'detail-name');
  const meta = element('div', 'detail-meta');
  if (field) meta.append(element('span', 'detail-field', field));
  meta.append(element('span', 'detail-summary', data.summary), element('span', 'detail-hint', '아래로 스크롤 ↓'));
  const title = element('h1', 'detail-title');
  const titleText = element('span');
  const words = name.split(' ');
  words.forEach((word, index) => titleText.append(element('span', '', word), index < words.length - 1 ? ' ' : ''));
  title.append(titleText);
  nameBlock.append(meta, title);
  hero.append(media.element, controls, nameBlock);

  // The name is sized to run the full width of the hero, as tall as the hero allows.
  function fitTitle() {
    title.classList.toggle('stacked', hero.clientWidth < STACK_BELOW);
    title.style.fontSize = TITLE_BASE + 'px';
    const available = title.clientWidth;
    const width = titleText.offsetWidth;
    if (!available || !width) return;
    const size = Math.min((TITLE_BASE * available) / width, hero.clientHeight * TITLE_MAX_HEIGHT);
    title.style.fontSize = size.toFixed(1) + 'px';
  }
  document.fonts?.load(TITLE_FONT).then(fitTitle, () => {});

  // The video rests while the hero is scrolled away.
  const viewObserver = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      sync();
    },
    { root: scroller, threshold: 0.15 },
  );
  viewObserver.observe(hero);
  sync();

  /* the pages under the hero */
  const pictures = [
    ...new Set([
      ...data.overview.features.map((feature) => feature.image),
      ...data.roles.items.map((role) => role.image),
      ...[...panel.querySelectorAll('.gallery img')].map((picture) => picture.getAttribute('src')),
    ]),
  ];
  const body = element('div', 'd-body');
  body.append(
    buildMarquee(pictures, page),
    buildOverview(data, page),
    buildRoles(data, page),
    buildArchitecture(data, page),
    buildCases(data, page),
    buildClosing(data, id),
  );
  view.append(hero, body);

  const resizeObserver = new ResizeObserver(() => {
    fitTitle();
    for (const update of resizers) update(scroller.clientHeight);
    queueScroll();
  });
  resizeObserver.observe(view);
  scroller.addEventListener('scroll', queueScroll, { passive: true });

  return {
    element: view,
    stop() {
      scroller.removeEventListener('scroll', queueScroll);
      resizeObserver.disconnect();
      viewObserver.disconnect();
      fadeObserver.disconnect();
      media.leave();
    },
  };
}

export function createProjectDetail({ navigate, anchors, camera }) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui = document.getElementById('ui');

  const portal = element('div', 'portal detail-ui');
  portal.setAttribute('role', 'dialog');
  portal.setAttribute('aria-modal', 'true');
  portal.hidden = true;
  const bar = element('div', 'portal-bar');
  const back = button('portal-back', '← 계곡으로');
  bar.append(back);
  const rim = element('div', 'portal-rim');
  rim.hidden = true;
  document.body.append(portal, rim);

  /* the button on each project panel */
  const openers = DETAIL_IDS.map((id) => {
    const opener = button('detail-open', '▶ 프로젝트 자세히보기');
    opener.addEventListener('click', () => openPortal(id, opener));
    const panel = document.getElementById(id);
    panel.querySelector('.sub').after(opener);
    // warm the hero video: lightly while the panel is open, in earnest once the button is about to be pressed
    new MutationObserver(() => {
      if (panel.getAttribute('aria-hidden') === 'false') warmVideo(panel, false);
    }).observe(panel, { attributes: true, attributeFilter: ['aria-hidden'] });
    for (const type of ['pointerenter', 'pointerdown', 'focus']) opener.addEventListener(type, () => warmVideo(panel, true));
    return { id, button: opener };
  });

  let portalId = null;
  let covering = false;
  let current, portalOpener, animation;
  const origin = { x: innerWidth / 2, y: innerHeight / 2 };
  const projected = {};

  function fill(id) {
    current?.stop();
    current = buildDetail(document.getElementById(id), id, portal, reduceMotion);
    portal.setAttribute('aria-label', stationById[id].button + ' 상세');
    portal.replaceChildren(bar, current.element);
    portal.scrollTop = 0;
    portalId = id;
    portalOpener = openers.find((item) => item.id === id).button;
  }

  // The portal grows out of the exhibit itself when it is on screen, otherwise out of the button.
  function findOrigin(id, opener) {
    const anchor = anchors.find((item) => item.id === id);
    const { x, y, z } = anchor ? toScreen(anchor.pos, camera, projected) : { z: Infinity };
    if (z < 1 && x > 0 && x < innerWidth && y > 0 && y < innerHeight) {
      origin.x = x;
      origin.y = y;
    } else if (opener) {
      const rect = opener.getBoundingClientRect();
      origin.x = rect.left + rect.width / 2;
      origin.y = rect.top + rect.height / 2;
    }
  }

  function reveal(opening, done) {
    animation?.cancel();
    if (reduceMotion) {
      done();
      return;
    }
    const { x, y } = origin;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8;
    const closed = 'circle(0px at ' + x + 'px ' + y + 'px)';
    const opened = 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)';
    const timing = { duration: OPEN_MS, easing: OPEN_EASING, fill: 'both' };
    const size = radius * 2 + 'px';
    rim.hidden = false;
    rim.style.left = x + 'px';
    rim.style.top = y + 'px';
    rim.animate(
      opening
        ? [{ width: '0px', height: '0px', opacity: 1 }, { width: size, height: size, opacity: 0.4 }]
        : [{ width: size, height: size, opacity: 0.4 }, { width: '0px', height: '0px', opacity: 1 }],
      timing,
    );
    animation = portal.animate({ clipPath: opening ? [closed, opened] : [opened, closed] }, timing);
    animation.finished
      .then(() => {
        rim.hidden = true;
        animation.cancel();
        animation = null;
        done();
      })
      .catch(() => {});
  }

  function openPortal(id, opener, pushHistory = true) {
    if (portalId) return;
    findOrigin(id, opener);
    portal.hidden = false;
    fill(id);
    ui.inert = true;
    if (pushHistory) history.pushState({ detail: id }, '', '#' + id + '/detail');
    back.focus({ preventScroll: true });
    reveal(true, () => {
      covering = true;
    });
  }

  function hidePortal() {
    if (!portalId) return;
    covering = false;
    reveal(false, () => {
      current?.stop();
      current = null;
      portal.hidden = true;
      portalId = null;
      ui.inert = false;
      portalOpener?.focus({ preventScroll: true });
    });
  }

  function closePortal() {
    if (!portalId) return;
    if (history.state?.detail) history.back();
    else {
      history.replaceState(null, '', '#' + portalId);
      hidePortal();
    }
  }

  back.addEventListener('click', closePortal);
  portal.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-detail]');
    if (!link) return;
    event.preventDefault();
    const id = link.dataset.detail;
    navigate(id, false);
    history.replaceState(history.state?.detail ? { detail: id } : null, '', '#' + id + '/detail');
    fill(id);
  });
  addEventListener('popstate', () => {
    const [id, view] = location.hash.slice(1).split('/');
    if (view === 'detail' && DETAIL_IDS.includes(id)) {
      navigate(id, false);
      if (portalId) fill(id);
      else openPortal(id, null, false);
    } else if (portalId) {
      // Another project may have been opened inside the portal: come back out at that one.
      if (id !== portalId) history.replaceState(null, '', '#' + portalId);
      navigate(portalId, false);
      hidePortal();
    }
  });

  return {
    /** The portal is open: journey input belongs to the page inside it. */
    get modal() {
      return portalId !== null;
    },
    /** The portal fully hides the valley, so drawing it can stop. */
    get covering() {
      return covering;
    },
    closePortal,
    /** Open the portal straight away for a link such as #noddsay/detail. */
    restore() {
      const [id, view] = location.hash.slice(1).split('/');
      if (view !== 'detail' || !DETAIL_IDS.includes(id)) return;
      navigate(id, false);
      openPortal(id, null, false);
    },
  };
}
