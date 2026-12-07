// Loading scene: the opening view of the valley drawn flat and low-poly (night sky, canyon walls, the river),
// with the moon rising in the gap as the 3D valley loads. It is drawn in a 1600 × 900 frame cropped to the
// screen like the 3D view, so it lines up with the valley when it fades away.
// The moon follows window.loaderProgress (0 – 1, reported by main.js) and keeps creeping up while there is
// no number yet, so the screen never looks stuck. Runs as a plain script, before the modules arrive.
(() => {
  const loader = document.getElementById('loader');
  const canvas = loader?.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = performance.now();
  const VW = 1600,
    VH = 900,
    GAP = 760, // where the canyon opens, and the moon rises
    RIDGE = 332; // the far ridge the moon rises from behind

  let seed = 11; // seeded, so the landscape is the same on every visit
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // back to front; each region gets low-poly facets
  const regions = [
    { fill: '#37367a', amp: 0.05, pts: [[560, 340], [610, 306], [680, 318], [750, 292], [830, 312], [900, 298], [980, 340]] },
    { fill: '#2a2a64', amp: 0.065, pts: [[-40, 122], [150, 104], [330, 124], [520, 98], [640, 134], [712, 300], [700, 362], [-40, 392]] },
    { fill: '#26265e', amp: 0.065, pts: [[812, 302], [862, 130], [1010, 100], [1220, 126], [1420, 96], [1640, 112], [1640, 440], [836, 366]] },
    { fill: '#1d3732', amp: 0.055, pts: [[-40, 368], [700, 334], [736, 346], [300, 566], [-40, 706]] },
    { fill: '#1a312d', amp: 0.055, pts: [[790, 346], [860, 340], [1640, 404], [1640, 940], [1190, 940]] },
  ];
  const river = [[736, 344], [792, 344], [1190, 940], [-40, 940], [-40, 706], [300, 566]];

  // a jittered grid of triangles: the facets
  const COLS = 22,
    ROWS = 13,
    grid = [];
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i <= COLS; i++) {
      const edge = i === 0 || j === 0 || i === COLS || j === ROWS;
      grid.push([
        ((i + (edge ? 0 : (rnd() - 0.5) * 0.7)) / COLS) * (VW + 80) - 40,
        ((j + (edge ? 0 : (rnd() - 0.5) * 0.7)) / ROWS) * (VH + 80) - 40,
      ]);
    }
  const tris = [];
  const at = (i, j) => grid[j * (COLS + 1) + i];
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      tris.push({ p: [a, b, d], s: rnd() - 0.5 }, { p: [a, d, c], s: rnd() - 0.5 });
    }

  const stars = Array.from({ length: 34 }, () => ({
    x: rnd() * VW,
    y: rnd() * 250,
    r: 0.8 + rnd() * 1.2,
    phase: rnd() * 6.3,
  }));
  // fireflies over the banks, like the ones in the valley
  const bankPaths = regions.slice(3).map((r) => poly(new Path2D(), r.pts));
  const probe = document.createElement('canvas').getContext('2d');
  const flies = [];
  while (flies.length < 26) {
    const x = rnd() * VW, y = 380 + rnd() * 480;
    if (bankPaths.some((path) => probe.isPointInPath(path, x, y)))
      flies.push({ x, y, phase: rnd() * 6.3, rate: 0.6 + rnd() * 1.2 });
  }
  // moonlight glinting on the river, finer toward the canyon
  const glints = Array.from({ length: 170 }, () => ({
    d: rnd() ** 1.5,
    g: (rnd() + rnd() + rnd() - 1.5) / 1.5,
    len: 0.5 + rnd(),
    phase: rnd() * 6.3,
    rate: 1.2 + rnd() * 2.6,
  }));

  function poly(target, pts) {
    target.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < pts.length; k++) target.lineTo(pts[k][0], pts[k][1]);
    target.closePath();
    return target;
  }

  const land = document.createElement('canvas');
  let W = 0, H = 0, ratio = 1, scale = 1, ox = 0, oy = 0;
  const frame = (c) => c.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * ox, ratio * oy);
  function layout() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    ratio = Math.min(devicePixelRatio || 1, 2);
    scale = Math.max(W / VW, H / VH);
    ox = (W - VW * scale) / 2;
    oy = (H - VH * scale) / 2;
    canvas.width = land.width = Math.round(W * ratio);
    canvas.height = land.height = Math.round(H * ratio);
    // the landscape does not move, so it is drawn once per size
    const l = land.getContext('2d');
    frame(l);
    for (const region of regions) {
      l.save();
      l.beginPath();
      poly(l, region.pts);
      l.fillStyle = region.fill;
      l.fill();
      l.clip();
      for (const t of tris) {
        const shade = t.s * region.amp * 2;
        l.fillStyle = shade > 0 ? `rgba(200,210,255,${shade.toFixed(3)})` : `rgba(4,4,16,${(-shade).toFixed(3)})`;
        l.beginPath();
        poly(l, t.p);
        l.fill();
      }
      l.restore();
    }
    const water = l.createLinearGradient(0, RIDGE, -200, VH);
    water.addColorStop(0, '#2a3672');
    water.addColorStop(0.5, '#1f2d63');
    water.addColorStop(1, '#2b417f');
    l.fillStyle = water;
    l.beginPath();
    poly(l, river);
    l.fill();
  }

  let shown = 0;
  function draw(now) {
    if (loader.hidden) return;
    const t = (now - start) / 1000;
    const creep = 0.85 * (1 - Math.exp(-t / 9));
    shown += (Math.max(window.loaderProgress || 0, creep) - shown) * 0.05;
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) layout();
    if (!W || !H) {
      requestAnimationFrame(draw); // not laid out yet
      return;
    }

    frame(ctx);
    const sky = ctx.createLinearGradient(0, 0, 0, RIDGE);
    sky.addColorStop(0, '#12163f');
    sky.addColorStop(0.55, '#2b2f74');
    sky.addColorStop(1, '#6b5f9c');
    ctx.fillStyle = sky;
    ctx.fillRect(-VW, -VH, VW * 3, VH * 3);
    const band = ctx.createRadialGradient(GAP, RIDGE, 0, GAP, RIDGE, 520);
    band.addColorStop(0, 'rgba(190,140,140,.45)');
    band.addColorStop(1, 'rgba(190,140,140,0)');
    ctx.fillStyle = band;
    ctx.fillRect(-VW, -VH, VW * 3, VH * 3);
    for (const s of stars) {
      const a = 0.35 + 0.3 * (still ? 0.5 : Math.sin(t * 1.3 + s.phase));
      ctx.fillStyle = `rgba(240,236,255,${a.toFixed(3)})`;
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }

    // the moon, from behind the far ridge up into the gap
    const R = 30,
      my = RIDGE + R + 8 - shown * (RIDGE + R + 8 - 150);
    const halo = ctx.createRadialGradient(GAP, my, R * 0.6, GAP, my, R * 5);
    halo.addColorStop(0, `rgba(255,240,220,${(0.18 + 0.2 * shown).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(255,240,220,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(GAP - R * 5, my - R * 5, R * 10, R * 10);
    const disc = ctx.createRadialGradient(GAP - R * 0.3, my - R * 0.3, R * 0.1, GAP, my, R);
    disc.addColorStop(0, '#fffaf0');
    disc.addColorStop(1, '#e6dcc4');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(GAP, my, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(land, 0, 0);
    frame(ctx);

    const light = Math.min(1, Math.max(0, (shown - 0.08) / 0.4));
    if (light > 0)
      for (const s of glints) {
        const flicker = still ? 0.6 : (0.5 + 0.5 * Math.sin(t * s.rate + s.phase)) ** 2;
        const a = light * (0.15 + 0.85 * flicker) * (1 - Math.abs(s.g)) ** 1.3 * (1 - 0.5 * s.d);
        if (a < 0.02) continue;
        const y = 350 + s.d * 520,
          x = GAP - 120 * s.d + s.g * (24 + 260 * s.d),
          len = s.len * (4 + 46 * s.d);
        ctx.fillStyle = `rgba(222,230,255,${a.toFixed(3)})`;
        ctx.fillRect(x - len / 2, y, len, 1 + 2.5 * s.d);
      }
    for (const f of flies) {
      const a = 0.25 + 0.6 * (still ? 0.5 : 0.5 + 0.5 * Math.sin(t * f.rate + f.phase));
      const x = f.x + (still ? 0 : Math.sin(t * 0.4 + f.phase) * 6),
        y = f.y + (still ? 0 : Math.cos(t * 0.3 + f.phase) * 4);
      ctx.fillStyle = `rgba(255,226,150,${(a * 0.25).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,240,190,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
