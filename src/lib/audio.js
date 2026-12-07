// A soft ambient pad with now-and-then bells, synthesised on the fly. Muffled (low-passed) under water.
const CLEAR_HZ = 9000, // low-pass cutoff in open air
  MUFFLED_HZ = 380; // and at the bottom of the dive

export function createAmbientSound(AudioContext) {
  let enabled = false;
  let muffleAmount = 0;
  let ctx,
    master,
    filter,
    padGain,
    nextChord = 0,
    chordI = 0,
    bellTimer = 0;
  const chords = [
    [62, 66, 69, 73],
    [59, 62, 66, 69],
    [55, 59, 62, 66],
    [57, 61, 64, 68],
  ];
  const f = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function init() {
    if (ctx) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = CLEAR_HZ;
    filter.connect(master);
    master.connect(ctx.destination);
    const n = ctx.sampleRate * 3,
      buf = ctx.createBuffer(1, n, ctx.sampleRate),
      d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 420;
    const ng = ctx.createGain();
    ng.gain.value = 0.3;
    src.connect(nf);
    nf.connect(ng);
    ng.connect(filter);
    src.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lg = ctx.createGain();
    lg.gain.value = 200;
    lfo.connect(lg);
    lg.connect(nf.frequency);
    lfo.start();
    padGain = ctx.createGain();
    padGain.gain.value = 0.11;
    padGain.connect(filter);
    nextChord = ctx.currentTime + 0.5;
    setInterval(tick, 400);
  }
  function note(midi, t, dur, gain, type, detune) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f(midi);
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.35);
    g.gain.setValueAtTime(gain, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g);
    g.connect(padGain);
    o.start(t);
    o.stop(t + dur + 0.1);
  }
  function tick() {
    if (!enabled) return; // nothing new while muted
    const now = ctx.currentTime;
    if (nextChord < now) nextChord = now + 0.5; // back from mute: pick the progression up again
    if (now > nextChord - 1) {
      const ch = chords[chordI % chords.length];
      chordI++;
      for (const m of ch) {
        note(m, nextChord, 9, 0.07, 'sine', -5);
        note(m, nextChord, 9, 0.035, 'triangle', 6);
        note(m + 12, nextChord, 9, 0.02, 'sine', 3);
      }
      nextChord += 8;
    }
    if (now > bellTimer) {
      bellTimer = now + 2.5 + Math.random() * 5;
      const pent = [74, 76, 78, 81, 83, 86];
      note(pent[Math.floor(Math.random() * pent.length)], now + 0.05, 3.5, 0.045, 'sine', 0);
    }
  }
  return {
    async toggle() {
      init();
      if (ctx.state === 'suspended') await ctx.resume();
      enabled = !enabled;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(enabled ? 1 : 0, ctx.currentTime, enabled ? 0.8 : 0.4);
      return enabled;
    },
    muffle(amount) {
      if (
        !ctx ||
        amount === muffleAmount ||
        (amount > 0 && amount < 1 && Math.abs(amount - muffleAmount) < 0.04)
      )
        return;
      muffleAmount = amount;
      filter.frequency.setTargetAtTime(CLEAR_HZ * (MUFFLED_HZ / CLEAR_HZ) ** amount, ctx.currentTime, 0.35);
    },
  };
}
