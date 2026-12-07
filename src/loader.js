// Loading scene, shown from the first paint until the 3D valley is ready: a glowing portal ring drawn
// counter-clockwise from twelve o'clock as the valley loads. It follows window.loaderProgress (0 – 1, reported
// by main.js) and keeps creeping forward while there is no number yet, so it never looks stuck.
// Low hills lie along the bottom, and a small bird crosses them, a little differently on every pass: hopping,
// flying, hopping then taking off, or flying in and landing to hop on.
// When main.js calls window.openLoader(), the ring closes, the bird flies into it, and the page opens out of the
// ring in a growing circle, like a project detail opening (src/ui/detail.js). The bird flies on through the opening
// and lands on the opening title, where a still copy of it (.perch-bird in index.html) takes over. When the
// journey starts (main.js sends a 'journey' event), it flies off into the canyon, and it is back on the title
// when the journey returns to the start.
// Runs as a plain script, before the modules arrive.
(() => {
  const loader = document.getElementById('loader');
  const canvas = loader?.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = performance.now();
  const TOP = -Math.PI / 2;
  const pixelRatio = () => Math.min(devicePixelRatio || 1, 2);
  const smooth = (u) => u * u * (3 - 2 * u);
  // the point at e (0 – 1) on the curve from a toward c and on to b
  const curve = (a, c, b, e) => ({
    x: (1 - e) ** 2 * a.x + 2 * (1 - e) * e * c.x + e * e * b.x,
    y: (1 - e) ** 2 * a.y + 2 * (1 - e) * e * c.y + e * e * b.y,
  });
  // a full-window canvas the bird flies on, above the loading scene and the page
  function birdCanvas() {
    const c = document.createElement('canvas');
    c.className = 'loader-bird';
    c.setAttribute('aria-hidden', 'true');
    return c;
  }

  let seed = 7; // seeded, so the stars sit in the same places on every visit
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars = Array.from({ length: 46 }, () => ({ x: rnd(), y: rnd(), r: 0.6 + rnd() * 1.1, phase: rnd() * 6.3 }));

  // the bird flies on its own canvas above the loading scene, so it can leave through the opening
  const perch = document.querySelector('.perch-bird');
  const sky = still ? null : birdCanvas();
  const bctx = sky?.getContext('2d');
  if (sky) loader.after(sky);

  let W = 0, H = 0, ratio = 1;
  function layout() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    ratio = pixelRatio();
    for (const c of [canvas, sky]) {
      if (!c) continue;
      c.width = Math.round(W * ratio);
      c.height = Math.round(H * ratio);
    }
  }
  const ring = () => ({ x: W / 2, y: H * 0.46, r: Math.min(Math.max(Math.min(W, H) * 0.13, 56), 110) });

  function drawRing({ x, y, r }, p, t) {
    const inner = ctx.createRadialGradient(x, y, 0, x, y, r);
    inner.addColorStop(0, `rgba(191,200,255,${(0.04 + 0.16 * p).toFixed(3)})`);
    inner.addColorStop(1, 'rgba(191,200,255,0)');
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(191,200,255,.14)';
    ctx.stroke();
    const end = TOP - Math.PI * 2 * p;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#bfc8ff';
    ctx.shadowColor = 'rgba(191,200,255,.85)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(x, y, r, TOP, end, true);
    ctx.stroke();
    // a spark at the drawing end
    ctx.fillStyle = '#f4f5ff';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(x + Math.cos(end) * r, y + Math.sin(end) * r, 3.4 + (still ? 0 : Math.sin(t * 5) * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // the bird: a light silhouette, facing right, standing at (0, 0)
  // the top of a low hill at x; depth 0 is the near hill the bird walks on, a negative depth sits farther back
  const hill = (x, depth = 0) =>
    H * (0.8 + depth) + H * 0.018 * Math.sin((x / W) * 5.6 + 0.6 + depth * 40) + H * 0.009 * Math.sin((x / W) * 14 + 1.7 + depth * 90);
  const ground = (x) => hill(x);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const vary = (from, to) => from + Math.random() * (to - from);
  let bird = null, nextBird = start + vary(500, 1400), last = start;
  function launch() {
    const kind = pick(['hop', 'fly', 'hopfly', 'land']);
    const size = Math.min(Math.max(Math.min(W, H) / 620, 1), 1.6);
    const b = {
      kind, size, t: 0, x: -24 * size, y: 0, tilt: 0,
      mode: kind === 'fly' || kind === 'land' ? 'fly' : 'ground',
      hopFrom: -24 * size, hopT: 0, hopTime: vary(0.24, 0.38), hopLen: vary(12, 26) * size, hopHigh: vary(6, 16) * size,
      rest: 0, peck: false, pauseOdds: vary(0.12, 0.4),
      speed: vary(80, 160) * size, flap: vary(7, 11), phase: 0, glide: 0,
      alt: H * vary(0.12, 0.3), wave: vary(4, 16) * size, turnX: W * vary(0.28, 0.6),
    };
    b.y = ground(b.x);
    b.base = b.mode === 'fly' ? b.alt : b.y;
    return b;
  }
  const slope = (x) => Math.atan((ground(x + 4) - ground(x - 4)) / 8);
  function moveBird(b, dt) {
    b.t += dt;
    let floor = ground(b.x);
    if (b.mode === 'ground') {
      if (b.rest > 0) {
        b.rest -= dt;
        b.y = floor;
        b.tilt = slope(b.x) + (b.peck ? 0.5 * Math.abs(Math.sin(b.t * 8)) : 0);
        return;
      }
      b.hopT += dt;
      const u = Math.min(1, b.hopT / b.hopTime);
      b.x = b.hopFrom + b.hopLen * u;
      floor = ground(b.x);
      b.y = floor - 4 * b.hopHigh * u * (1 - u);
      b.tilt = slope(b.x) - 0.14 * Math.sin(Math.PI * u);
      if (u < 1) return;
      b.hopT = 0;
      b.hopFrom = b.x;
      if (b.kind === 'hopfly' && b.x > b.turnX) {
        b.mode = 'fly';
        b.base = floor;
        b.t = 0;
      } else if (Math.random() < b.pauseOdds) {
        b.rest = vary(0.3, 1.1);
        b.peck = Math.random() < 0.6;
      }
      return;
    }
    if (b.glide > 0) b.glide -= dt;
    else {
      b.phase += dt * b.flap * Math.PI * 2;
      if (Math.random() < dt * 0.5) b.glide = vary(0.3, 0.7);
    }
    b.x += b.speed * dt;
    floor = ground(b.x);
    if (b.kind === 'land') {
      // glide down to the ground, then hop on
      const from = b.turnX - 180 * b.size, k = Math.min(1, Math.max(0, (b.x - from) / (b.turnX - from)));
      b.y = b.alt + (floor - b.alt) * smooth(k) + b.wave * (1 - k) * Math.sin(b.t * 1.7);
      b.tilt = 0.12 * k;
      if (k >= 1) {
        Object.assign(b, { kind: 'hop', mode: 'ground', hopFrom: b.x, hopT: 0, rest: vary(0.4, 0.9), peck: false, y: floor });
      }
      return;
    }
    b.base += (b.alt - b.base) * Math.min(1, dt * 1.6); // climbs after taking off
    b.y = b.base + b.wave * Math.min(1, b.t) * Math.sin(b.t * 1.7);
    b.tilt = b.base - b.alt > 20 ? -0.25 : 0;
  }
  function drawBird(b, ctx) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.size * (b.face || 1), b.size);
    ctx.rotate(b.tilt);
    ctx.fillStyle = ctx.strokeStyle = 'rgba(226,229,255,.88)';
    ctx.shadowColor = 'rgba(191,200,255,.6)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.ellipse(0, -9, 9, 6, -0.15, 0, Math.PI * 2); // body
    ctx.moveTo(12.5, -15);
    ctx.arc(8, -15, 4.5, 0, Math.PI * 2); // head
    ctx.moveTo(12, -16.5); // beak
    ctx.lineTo(16.5, -14.6);
    ctx.lineTo(12, -13.4);
    ctx.moveTo(-6, -11); // tail
    ctx.lineTo(-16, -15);
    ctx.lineTo(-15, -9);
    ctx.fill();
    if (b.mode !== 'ground' && !b.folded) {
      const lift = b.wing ?? (b.glide > 0 ? 0.3 : Math.sin(b.phase));
      ctx.beginPath(); // the near wing, flapping
      ctx.moveTo(3, -11);
      ctx.lineTo(-5, -10);
      ctx.lineTo(-9, -11 - 13 * lift);
      ctx.closePath();
      ctx.fill();
    }
    if (b.mode === 'ground' || b.legs) {
      ctx.lineWidth = 2;
      ctx.beginPath(); // legs
      ctx.moveTo(-1.5, -4);
      ctx.lineTo(-2, 0);
      ctx.moveTo(2, -4);
      ctx.lineTo(2.5, 0);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawHills() {
    for (const [depth, fill] of [[-0.04, '#161a47'], [0, '#0c0e2c']]) {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, hill(x, depth));
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    // moonlight along the near ridge
    ctx.beginPath();
    for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, ground(x));
    ctx.strokeStyle = 'rgba(191,200,255,.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // the last flight: into the ring, then on through the opening to the title
  function perchPoint() {
    const box = perch?.getBoundingClientRect();
    if (!box?.width) return null;
    return { x: box.left + (box.width * 17) / 34, y: box.top + (box.height * 21) / 22, size: box.width / 34 };
  }
  function fly(b, to, now, time) {
    b.leg = { from: { x: b.x, y: b.y, size: b.size }, to, at: now, time };
    b.mode = 'home';
    b.glide = 0;
    b.tilt = 0;
  }
  function flyHome(b, now, dt) {
    const leg = b.leg, to = typeof leg.to === 'function' ? leg.to() || leg.from : leg.to;
    const u = Math.min(1, (now - leg.at) / leg.time), e = smooth(u);
    // a gentle arc that rises over the straight line
    const peak = { x: (leg.from.x + to.x) / 2, y: Math.min(leg.from.y, to.y) - 60 * b.size };
    Object.assign(b, curve(leg.from, peak, to, e));
    b.size = leg.from.size + ((to.size || leg.from.size) - leg.from.size) * e;
    b.face = to.x < leg.from.x ? -1 : 1;
    if (u > 0.97 && to.size) b.face = 1; // lands facing the same way as the bird on the title
    b.phase += dt * b.flap * Math.PI * 2;
    const landing = Boolean(to.size) && u > 0.8;
    b.legs = landing;
    b.wing = landing ? 0.9 : undefined; // wings up to brake before landing
    b.folded = Boolean(to.size) && u > 0.97;
    return u >= 1;
  }

  // cubic-bezier(.7,0,.2,1), the curve the project detail opens on (OPEN_EASING in src/ui/detail.js)
  function ease(u) {
    const bx = (s) => 3 * (1 - s) ** 2 * s * 0.7 + 3 * (1 - s) * s * s * 0.2 + s ** 3;
    const by = (s) => 3 * (1 - s) * s * s + s ** 3;
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (bx(mid) < u) lo = mid;
      else hi = mid;
    }
    return by((lo + hi) / 2);
  }

  const OPEN_MS = 1000;
  let shown = 0, finishing = 0, opening = null, rim = null;
  let away = null, leaving = null; // where the bird flies off to once the journey starts, and its canvas
  window.openLoader = () => {
    if (!still) finishing = performance.now();
    else {
      loader.hidden = true;
      perch?.classList.add('landed');
    }
  };
  // the page shows through a hole in the loading scene that grows from the ring to the far corner
  function open(now) {
    const f = ring();
    rim = document.createElement('div');
    rim.className = 'portal-rim';
    document.body.append(rim);
    opening = { ...f, far: Math.hypot(Math.max(f.x, W - f.x), Math.max(f.y, H - f.y)) + 8, at: now };
    loader.classList.add('opening');
  }
  function reveal(now) {
    const u = Math.min(1, (now - opening.at) / OPEN_MS);
    const e = ease(u);
    const r = opening.r + (opening.far - opening.r) * e;
    const hole = `radial-gradient(circle at ${opening.x}px ${opening.y}px, transparent ${r.toFixed(1)}px, #000 ${(r + 1.5).toFixed(1)}px)`;
    loader.style.webkitMaskImage = loader.style.maskImage = hole;
    Object.assign(rim.style, { left: opening.x + 'px', top: opening.y + 'px', width: r * 2 + 'px', height: r * 2 + 'px', opacity: 1 - 0.6 * e });
    if (u >= 1) {
      loader.hidden = true;
      rim.remove();
    }
  }

  function draw(now) {
    const homing = bird?.mode === 'home';
    if (loader.hidden && !homing) {
      sky?.remove();
      return;
    }
    requestAnimationFrame(draw);
    // once the scene is hidden its canvas measures 0, so keep the last size while the bird finishes its flight
    if (!loader.hidden && (canvas.clientWidth !== W || canvas.clientHeight !== H)) layout();
    if (!W || !H) return; // not laid out yet
    const t = (now - start) / 1000;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const creep = 0.85 * (1 - Math.exp(-t / 9));
    const target = finishing ? 1 : Math.max(window.loaderProgress || 0, creep);
    shown += (target - shown) * (finishing ? 0.12 : 0.05);

    if (sky) {
      if (finishing && !homing && !opening) {
        // call the bird into the ring; one flies in from the left if none is out
        if (!bird) {
          bird = launch();
          Object.assign(bird, { kind: 'fly', mode: 'fly', y: H * 0.3 });
        }
        const r = ring(), far = Math.hypot(r.x - bird.x, r.y - bird.y);
        fly(bird, { x: r.x, y: r.y + 8 * bird.size }, now, Math.min(Math.max(far / (300 * bird.size), 0.6), 1.5) * 1000);
      }
      if (!bird && now > nextBird && !finishing) bird = launch();
      if (bird) {
        const arrived = bird.mode === 'home' ? flyHome(bird, now, dt) : (moveBird(bird, dt), false);
        if (arrived && bird.leg.final) {
          if (perchPoint()) {
            perch.classList.add('landed');
            if (away) takeOff(away); // the journey started before the bird landed
          }
          bird = null;
        } else if (arrived) bird.waiting = true; // in the ring, waiting for it to open
        else if (bird.mode !== 'home' && bird.x > W + 30 * bird.size) {
          bird = null;
          nextBird = now + vary(1200, 3600);
        }
      }
    }
    const ready = !sky || bird?.waiting || now - finishing > 3000;
    if (finishing && !opening && shown > 0.995 && ready) {
      shown = 1;
      open(now);
      if (bird) {
        // on through the opening to the title, or away to the right if there is no title to land on
        const to = perchPoint() ? perchPoint : { x: W + 40, y: H * 0.2 };
        fly(bird, to, now, OPEN_MS * 1.15);
        bird.leg.final = true;
        bird.waiting = false;
      }
    }
    if (opening && !loader.hidden) reveal(now);

    if (!loader.hidden) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, W, H);
      for (const s of stars) {
        const a = 0.22 + 0.22 * (still ? 0.5 : Math.sin(t * 1.1 + s.phase));
        ctx.fillStyle = `rgba(240,236,255,${a.toFixed(3)})`;
        ctx.fillRect(s.x * W, s.y * H, s.r, s.r);
      }
      drawHills();
      drawRing(ring(), shown, t);
    }
    if (bctx) {
      bctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      bctx.clearRect(0, 0, W, H);
      if (bird) drawBird(bird, bctx);
    }
  }
  requestAnimationFrame(draw);

  // off into the canyon when the journey starts: up from the title, then smaller and fainter toward the far view
  addEventListener('journey', (event) => {
    away = event.detail.away ? event.detail.to : null;
    if (still || !perch?.classList.contains('landed')) return;
    if (away) takeOff(away);
    else {
      leaving?.remove();
      leaving = null;
      perch.classList.remove('gone'); // fades back in on the title
    }
  });
  function takeOff(to) {
    const from = perchPoint();
    if (!from || leaving) return;
    perch.classList.add('gone');
    const c = birdCanvas();
    document.body.append(c);
    leaving = c;
    const g = c.getContext('2d'), dpr = pixelRatio();
    c.width = Math.round(innerWidth * dpr);
    c.height = Math.round(innerHeight * dpr);
    const b = { x: from.x, y: from.y, size: from.size, mode: 'home', tilt: 0, phase: 0, flap: vary(8, 10), face: to.x < from.x ? -1 : 1 };
    const rise = { x: from.x + (to.x - from.x) * 0.25, y: Math.min(from.y, to.y) - 90 * from.size };
    const at = performance.now(), time = 1800;
    let last = at;
    function step(now) {
      if (leaving !== c) return;
      const u = Math.min(1, (now - at) / time), e = smooth(u);
      Object.assign(b, curve(from, rise, to, e));
      b.size = from.size * (1 - 0.85 * e);
      b.legs = u < 0.08; // pushes off with its feet, then tucks them in
      b.tilt = -0.25 * Math.sin(Math.PI * Math.min(1, u * 2));
      b.phase += ((now - last) / 1000) * b.flap * Math.PI * 2;
      last = now;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, innerWidth, innerHeight);
      g.globalAlpha = 1 - Math.max(0, (u - 0.55) / 0.45);
      drawBird(b, g);
      if (u < 1) requestAnimationFrame(step);
      else {
        c.remove();
        leaving = null;
      }
    }
    requestAnimationFrame(step);
  }
})();
