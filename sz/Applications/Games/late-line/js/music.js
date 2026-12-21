// Late Line music and sound: a procedural night-jazz band on the Web Audio clock, layered by scene and tension,
// plus effects and stingers. No audio files. Spec: docs/specs/games.md, "Late Line" → Look and sound.
(function (root) {
  "use strict";

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// ii–V–I–vi in C, one bar each: bass root and an upper voicing for pad and piano
const CHORDS = [
  { root: 38, tones: [53, 57, 60, 64] },  // Dm9
  { root: 43, tones: [53, 59, 64, 65] },  // G13
  { root: 36, tones: [52, 55, 59, 62] },  // Cmaj9
  { root: 45, tones: [55, 58, 61, 64] },  // A7(b9)
];
const MOTIF = [76, 79, 81, 79, 76, 74, 72];  // "the letter" theme

function createAudio() {
  let ctx = null, master, music, sfx, verb, lp, rainNode = null, droneNodes = null, timer = null;
  const st = { on: true, mode: "off", tension: 0, weather: "clear", urgent: false, bpm: 84, step: 0, next: 0 };

  function init() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    try { ctx = new AudioContext(); } catch { return null; }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    master = ctx.createGain(); master.gain.value = st.on ? 0.9 : 0;
    master.connect(comp).connect(ctx.destination);
    lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 5200; lp.Q.value = 0.4;
    music = ctx.createGain(); music.gain.value = 0.55;
    music.connect(lp).connect(master);
    sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(master);
    verb = ctx.createConvolver(); verb.buffer = impulse(2.8);
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    verb.connect(wet).connect(lp);
    st.next = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 25);
    return ctx;
  }

  function impulse(sec) {
    const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    return b;
  }

  function env(g, t, a, peak, hold, rel) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
  }

  function voice(dest, t, { freq, type = "sine", a = 0.01, peak = 0.1, hold = 0, rel = 0.3, send = 0, detune = 0, slide = 0, filter = 0 }) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + a + hold + rel);
    let node = o;
    if (filter) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filter; node.connect(f); node = f; }
    node.connect(g); g.connect(dest);
    if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s).connect(verb); }
    env(g, t, a, peak, hold, rel);
    o.start(t); o.stop(t + a + hold + rel + 0.05);
  }

  function noiseHit(dest, t, { dur = 0.05, vol = 0.05, type = "bandpass", freq = 1200, q = 0.8, send = 0 }) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur)), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    s.connect(f).connect(g).connect(dest);
    if (send) { const sg = ctx.createGain(); sg.gain.value = send; g.connect(sg).connect(verb); }
    s.start(t);
  }

  // electric piano: two-operator FM with a fast-decaying index (tine attack, mellow tail)
  function epiano(t, midi, vel = 0.06, len = 1.2) {
    const f = mtof(midi), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f * 1.0;
    mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.15, t + 0.4);
    mod.connect(mg).connect(car.frequency); car.connect(g); g.connect(music);
    const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s).connect(verb);
    env(g, t, 0.005, vel, 0.02, len);
    car.start(t); mod.start(t); car.stop(t + len + 0.1); mod.stop(t + len + 0.1);
  }

  function musicBox(t, midi, vel = 0.07) {
    voice(sfx, t, { freq: mtof(midi), peak: vel, rel: 0.9, send: 0.6 });
    voice(sfx, t, { freq: mtof(midi) * 4.02, peak: vel * 0.25, rel: 0.25, send: 0.4 });
  }

  function schedule() {
    if (!ctx || st.mode === "off") { if (ctx) st.next = Math.max(st.next, ctx.currentTime + 0.05); return; }
    const target = st.mode === "play" ? 84 + 16 * Math.max(0, (st.tension - 0.6) / 0.4) : 76;
    st.bpm += (target - st.bpm) * 0.05;
    const sixteenth = 60 / st.bpm / 4;
    while (st.next < ctx.currentTime + 0.12) { play(st.step, st.next, sixteenth); st.next += sixteenth * (st.step % 2 ? 0.86 : 1.14); st.step++; }
  }

  function play(step, t, s16) {
    const bar = Math.floor(step / 16) % 4, s = step % 16, ch = CHORDS[bar];
    const playing = st.mode === "play", title = st.mode === "title" || st.mode === "card" || st.mode === "end";
    // pad on the bar
    if (s === 0) for (const [i, m] of ch.tones.entries()) {
      for (const dt of [-7, 7]) voice(music, t, { freq: mtof(m), type: "sawtooth", a: 0.8, peak: 0.012, hold: s16 * 12, rel: 1.4, send: 0.7, detune: dt + i, filter: st.weather === "fog" ? 520 : 900 });
    }
    // piano arpeggio, denser with tension
    const dense = playing ? st.tension : 0.1;
    const hits = dense > 0.75 ? [0, 2, 4, 6, 8, 10, 12, 14] : dense > 0.4 ? [0, 3, 6, 8, 11, 14] : [0, 6, 10];
    if (hits.includes(s) && (playing || title)) {
      const m = ch.tones[(Math.floor(s / 2) + bar) % ch.tones.length] + 12;
      epiano(t, m, title ? 0.045 : 0.05, title ? 1.6 : 1.0);
    }
    // walking bass in play
    if (playing && s % 4 === 0) {
      const walk = [ch.root, ch.root + 7, ch.root + 12, ch.root + (bar === 3 ? 4 : 10)][s / 4];
      voice(music, t, { freq: mtof(walk), type: "triangle", a: 0.01, peak: 0.16, hold: s16 * 2, rel: 0.25, filter: 700 });
    }
    // 3.0 layers with the multiplier: ×2 brushed kit, ×4 vibraphone lead, ×6 double-time hats
    const L = playing ? st.layers || 1 : 1;
    if (L >= 2) {
      if (s === 0 || s === 10) voice(music, t, { freq: 58, type: "sine", a: 0.002, peak: 0.22, rel: 0.18, slide: 0.5 });
      if (s === 4 || s === 12) noiseHit(music, t, { dur: 0.16, vol: 0.06, type: "bandpass", freq: 2600, q: 0.7, send: 0.15 });
      if (s % 4 === 2) noiseHit(music, t, { dur: 0.03, vol: 0.035, type: "highpass", freq: 8000 });
    }
    if (L >= 4 && (s === 0 || s === 6 || s === 10 || (s === 14 && bar % 2))) {
      const scale = [0, 3, 5, 7, 10, 12, 15], m = ch.root + 24 + scale[(step * 7 + bar * 3 + (s >> 1)) % scale.length];
      voice(music, t, { freq: mtof(m), type: "sine", a: 0.004, peak: 0.07, hold: s16 * 0.5, rel: 0.9, send: 0.5 });
      voice(music, t, { freq: mtof(m) * 4, type: "sine", a: 0.002, peak: 0.012, rel: 0.25 });
    }
    if (L >= 6 && s % 2 === 1) noiseHit(music, t, { dur: 0.02, vol: 0.025, type: "highpass", freq: 9000 });
    // brushed hats once the clock gets tight
    if (playing && st.tension > 0.6 && L < 2) {
      if (s % 4 === 2) noiseHit(music, t, { dur: 0.04, vol: 0.05, type: "highpass", freq: 7500 });
      if (s === 4 || s === 12) noiseHit(music, t, { dur: 0.22, vol: 0.05, type: "bandpass", freq: 3200, q: 0.6, send: 0.2 });
    }
    // heartbeat in the last minutes
    if (playing && st.urgent && (s === 0 || s === 3 || s === 8 || s === 11)) {
      voice(music, t, { freq: 62, a: 0.005, peak: s % 8 ? 0.18 : 0.28, rel: 0.22, slide: 0.6 });
    }
    // vinyl crackle on the title
    if (title && Math.random() < 0.5) noiseHit(music, t + Math.random() * s16, { dur: 0.004, vol: 0.06 + Math.random() * 0.05, type: "highpass", freq: 3000 });
  }

  function setRain(on) {
    if (!ctx) return;
    if (!on && rainNode) { const n = rainNode; n.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4); setTimeout(() => n.s.stop(), 1500); rainNode = null; }
    if (on && !rainNode) {
      const len = ctx.sampleRate * 2, b = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = b; s.loop = true; f.type = "lowpass"; f.frequency.value = 1600; g.gain.value = 0.0001;
      s.connect(f).connect(g).connect(sfx); s.start(); g.gain.setTargetAtTime(0.05, ctx.currentTime, 0.8);
      rainNode = { s, g };
    }
  }

  function setDrone(on) {
    if (!ctx) return;
    if (!on && droneNodes) { const d = droneNodes; d.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.6); setTimeout(() => d.o.forEach((o) => o.stop()), 2500); droneNodes = null; }
    if (on && !droneNodes) {
      const g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      g.gain.value = 0.0001; lfo.frequency.value = 0.13; lg.gain.value = 0.02;
      lfo.connect(lg).connect(g.gain);
      const o = [55, 82.5, 110.3].map((f) => { const x = ctx.createOscillator(); x.frequency.value = f; x.connect(g); x.start(); return x; });
      g.connect(music); lfo.start(); g.gain.setTargetAtTime(0.05, ctx.currentTime, 1.2);
      droneNodes = { g, o: [...o, lfo] };
    }
  }

  const api = {
    init,
    get on() { return st.on; },
    setOn(v) { st.on = v; if (master) master.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.05); },
    scene({ mode, tension = 0, weather = "clear", urgent = false, layers = 1 }) {
      st.mode = mode; st.tension = tension; st.urgent = urgent; st.layers = layers;
      if (!ctx) return;
      if (weather !== st.weather || mode !== st.lastMode) {
        st.weather = weather; st.lastMode = mode;
        const live = mode === "play" || mode === "card";
        setRain(live && weather === "rain");
        setDrone(live && weather === "fog");
        lp.frequency.setTargetAtTime(weather === "fog" ? 1500 : weather === "rain" ? 2600 : 5200, ctx.currentTime, 0.8);
      }
    },
    sfx: {
      step(wet) { if (!ctx) return; noiseHit(sfx, ctx.currentTime, wet ? { dur: 0.07, vol: 0.05, freq: 2600, q: 1.2 } : { dur: 0.05, vol: 0.04, freq: 900 + Math.random() * 300, q: 2 }); },
      flap() { if (!ctx) return; noiseHit(sfx, ctx.currentTime, { dur: 0.025, vol: 0.035, freq: 2400, q: 1.5 }); },
      click() { if (!ctx) return; voice(sfx, ctx.currentTime, { freq: 880, type: "triangle", peak: 0.06, rel: 0.06 }); },
      tick() { if (!ctx) return; voice(sfx, ctx.currentTime, { freq: 1800, type: "square", peak: 0.025, rel: 0.03 }); },
      car(pan = 0) {
        if (!ctx) return;
        const t = ctx.currentTime, p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(sfx);
        noiseHit(p, t, { dur: 1.1, vol: 0.03, type: "lowpass", freq: 380, q: 1 });
      },
      bark(pan = 0) {  // a stray: two short gruff barks
        if (!ctx) return;
        const t = ctx.currentTime, p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(sfx);
        for (const d of [0, 0.17]) {
          voice(p, t + d, { freq: 330 + Math.random() * 40, type: "sawtooth", a: 0.005, peak: 0.07, hold: 0.03, rel: 0.07, filter: 1400, slide: 0.55 });
          noiseHit(p, t + d, { dur: 0.08, vol: 0.06, freq: 900, q: 1.4 });
        }
      },
      knock() {  // knocked down: thud and a little ring
        if (!ctx) return; const t = ctx.currentTime;
        noiseHit(sfx, t, { dur: 0.18, vol: 0.12, type: "lowpass", freq: 220, q: 0.8 });
        voice(sfx, t, { freq: 140, type: "sine", a: 0.002, peak: 0.12, rel: 0.25, slide: 0.5 });
        [1568, 1976, 2349].forEach((f, i) => voice(sfx, t + 0.12 + i * 0.07, { freq: f, type: "triangle", peak: 0.02, rel: 0.25 }));
      },
      slip() {
        if (!ctx) return; const t = ctx.currentTime;
        noiseHit(sfx, t, { dur: 0.35, vol: 0.08, freq: 3200, q: 0.9 });
        voice(sfx, t, { freq: 520, type: "triangle", a: 0.01, peak: 0.05, hold: 0.05, rel: 0.25, slide: 0.45 });
      },
      honk(pan = 0) {
        if (!ctx) return;
        const t = ctx.currentTime, p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(sfx);
        for (const f of [392, 494]) voice(p, t, { freq: f, type: "square", a: 0.01, peak: 0.035, hold: 0.22, rel: 0.08, filter: 1600 });
      },
      gasp() { if (!ctx) return; noiseHit(sfx, ctx.currentTime, { dur: 0.45, vol: 0.05, freq: 1500, q: 0.6 }); },
      coffee() { if (!ctx) return; const t = ctx.currentTime; [72, 76, 79, 84].forEach((m, i) => musicBox(t + i * 0.06, m, 0.07)); },
      letter() { if (!ctx) return; const t = ctx.currentTime; MOTIF.slice(0, 4).forEach((m, i) => musicBox(t + i * 0.16, m)); },
      // 2.0: picking a letter up, a combo step (higher with every step), a level banner, a new best
      pickup() { if (!ctx) return; const t = ctx.currentTime; [76, 83].forEach((m, i) => musicBox(t + i * 0.07, m, 0.07)); },
      combo(n = 2) { if (!ctx) return; const t = ctx.currentTime, scale = [0, 2, 4, 7, 9, 12, 14, 16, 19]; for (let i = 0; i < 3; i++) musicBox(t + i * 0.05, 72 + scale[Math.min(8, n - 1 + i)], 0.08); },
      level() {
        if (!ctx) return; const t = ctx.currentTime;
        [60, 64, 67].forEach((m, i) => epiano(t + i * 0.09, m, 0.07, 1.6));
        voice(sfx, t + 0.25, { freq: 196, type: "sawtooth", a: 0.08, peak: 0.03, hold: 0.5, rel: 0.5, filter: 1000 });
      },
      whistle() {  // last call: a two-tone steam whistle
        if (!ctx) return; const t = ctx.currentTime;
        for (const [f, d] of [[587, 0], [698, 0], [587, 0.55], [698, 0.55]]) voice(sfx, t + d, { freq: f, type: "sawtooth", a: 0.04, peak: 0.028, hold: 0.38, rel: 0.12, filter: 1800 });
        noiseHit(sfx, t, { dur: 1.0, vol: 0.05, freq: 2600, q: 0.5 });
      },
      board() {  // caught it: doors, a rising chime, the train pulling out
        if (!ctx) return; const t = ctx.currentTime;
        [67, 72, 76, 79].forEach((m, i) => epiano(t + i * 0.08, m, 0.07, 1.4));
        for (let i = 0; i < 8; i++) noiseHit(sfx, t + 0.35 + i * (0.22 - i * 0.015), { dur: 0.08, vol: 0.07, type: "lowpass", freq: 400, q: 1 });
      },
      best() { if (!ctx) return; const t = ctx.currentTime; [72, 76, 79, 84, 88, 91].forEach((m, i) => musicBox(t + i * 0.08, m, 0.09)); },
      post() {  // 3.0: the mail slot claps, two bright notes
        if (!ctx) return; const t = ctx.currentTime;
        noiseHit(sfx, t, { dur: 0.06, vol: 0.1, type: "lowpass", freq: 700, q: 1.2 });
        noiseHit(sfx, t + 0.03, { dur: 0.03, vol: 0.06, freq: 2400, q: 2 });
        [79, 84].forEach((m, i) => musicBox(t + 0.05 + i * 0.07, m, 0.08));
      },
      // 3.0 Run & throw
      whoosh() { if (!ctx) return; const t = ctx.currentTime; noiseHit(sfx, t, { dur: 0.16, vol: 0.05, type: "bandpass", freq: 1800, q: 0.7 }); voice(sfx, t, { freq: 900, type: "sine", a: 0.01, peak: 0.02, rel: 0.12, slide: 1.6 }); },
      perfect() { if (!ctx) return; const t = ctx.currentTime; [88, 95].forEach((m, i) => { voice(sfx, t + i * 0.05, { freq: mtof(m), type: "sine", a: 0.002, peak: 0.06, rel: 0.8, send: 0.5 }); voice(sfx, t + i * 0.05, { freq: mtof(m) * 2.76, type: "sine", a: 0.002, peak: 0.015, rel: 0.4 }); }); },
      coin(n = 1) { if (!ctx) return; const t = ctx.currentTime, sc = [0, 2, 4, 7, 9], k = Math.min(24, n - 1), m = 76 + sc[k % 5] + 12 * Math.floor(k / 5) * 0.5; voice(sfx, t, { freq: mtof(Math.min(100, m)), type: "square", a: 0.002, peak: 0.025, rel: 0.09, filter: 5000 }); voice(sfx, t + 0.04, { freq: mtof(Math.min(105, m + 7)), type: "square", a: 0.002, peak: 0.02, rel: 0.12, filter: 5000 }); },
      growl(pan = 0) {
        if (!ctx) return;
        const t = ctx.currentTime, p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(sfx);
        voice(p, t, { freq: 92, type: "sawtooth", a: 0.08, peak: 0.08, hold: 0.45, rel: 0.15, filter: 520, detune: 12 });
        noiseHit(p, t, { dur: 0.6, vol: 0.04, type: "lowpass", freq: 300, q: 2 });
      },
      drop() { if (!ctx) return; const t = ctx.currentTime; [67, 63, 58].forEach((m, i) => voice(sfx, t + i * 0.06, { freq: mtof(m), type: "triangle", peak: 0.04, rel: 0.15 })); },
      caught() {
        if (!ctx) return; const t = ctx.currentTime;
        [48, 55, 59, 62, 64, 71].forEach((m, i) => epiano(t + i * 0.07, m + 12, 0.06, 2.2));
        voice(sfx, t + 0.5, { freq: 220, type: "sawtooth", a: 0.05, peak: 0.035, hold: 0.7, rel: 0.4, filter: 1200 });
        voice(sfx, t + 0.5, { freq: 277, type: "sawtooth", a: 0.05, peak: 0.03, hold: 0.7, rel: 0.4, filter: 1200 });
      },
      missed() {
        if (!ctx) return; const t = ctx.currentTime;
        [69, 65, 62, 57].forEach((m, i) => epiano(t + i * 0.22, m, 0.06, 1.4));
        voice(sfx, t, { freq: 220, type: "sawtooth", a: 0.05, peak: 0.04, hold: 0.9, rel: 0.6, filter: 1100, slide: 0.88 });
        noiseHit(sfx, t, { dur: 2.6, vol: 0.08, type: "lowpass", freq: 140, q: 0.7 });
      },
    },
  };
  return api;
}

  const LL = root.LateLine || (root.LateLine = {});
  LL.music = {
    createAudio,
  };
})(typeof window !== "undefined" ? window : globalThis);
