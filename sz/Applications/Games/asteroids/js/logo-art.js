/* The Shatterbelt logo, painted on a canvas with its own lettering (Audiowide, SIL Open Font License, bundled in fonts/
   with its licence): paint(g, w, h) draws it centred into a 1000 x 240 box; `ready` turns true once the font has
   loaded, and until then the game keeps its plain headline. Owns the font loading; reads nothing else. */
;(function() {
  'use strict';

  const SZ = window.SZ || (window.SZ = {});
  const NS = SZ.Asteroids || (SZ.Asteroids = {});
  let ready = false;
  try {
    const face = new FontFace('Audiowide', 'url(fonts/Audiowide-Regular.ttf)');
    face.load().then((f) => { document.fonts.add(f); ready = true; }).catch(() => {});
  } catch (e) { /* no FontFace (tests): keep the plain headline */ }

  /* an offscreen layer: masked fills (source-atop / destination-in) stay inside it */
  function layer(g, fn) {
    const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height;
    const o = c.getContext('2d'); o.setTransform(g.getTransform()); fn(o);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
  }

  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  /* ---------- Shatterbelt: neon vector outline, split along a fracture ---------- */
  function paint(g, w, h) {
    const cx = w / 2, cy = h / 2, text = 'SHATTERBELT', font = '100px Audiowide';
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const full = g.measureText(text).width, tw = Math.min(full, w - 80), sx = tw / full;
    // a diagonal, jagged fracture from lower left to upper right
    const crack = [[-tw / 2 - 30, 40], [-tw * 0.32, 14], [-tw * 0.18, 26], [-tw * 0.02, -2], [tw * 0.1, 8], [tw * 0.26, -16], [tw * 0.38, -6], [tw / 2 + 30, -36]];
    const half = (top) => {
      g.save();
      g.translate(cx + (top ? -3 : 3), cy + (top ? -2 : 2));
      g.rotate(top ? -0.012 : 0.012);
      g.beginPath(); g.moveTo(crack[0][0], top ? -240 : 240);
      for (const [px, py] of crack) g.lineTo(px, py);
      g.lineTo(crack[crack.length - 1][0], top ? -240 : 240); g.closePath(); g.clip();
      g.scale(sx, 1); g.lineJoin = 'round';
      g.strokeStyle = 'rgba(255,50,190,0.7)'; g.lineWidth = 3; g.strokeText(text, 4, 3);
      for (const [lw, a] of [[26, 0.06], [18, 0.10], [12, 0.18], [8, 0.35]]) { g.strokeStyle = `rgba(46,232,255,${a})`; g.lineWidth = lw; g.strokeText(text, 0, 0); }  // glow from wide faint strokes
      g.strokeStyle = 'rgba(46,232,255,0.95)'; g.lineWidth = 5; g.strokeText(text, 0, 0);
      g.strokeStyle = '#effffe'; g.lineWidth = 2.2; g.strokeText(text, 0, 0);
      g.restore();
    };
    // a dim unbroken glow underneath, so the fracture reads as a crack in a lit sign, not a strike-through
    g.save(); g.translate(cx, cy); g.scale(sx, 1);
    for (const [lw, a] of [[22, 0.05], [14, 0.09], [7, 0.22]]) { g.strokeStyle = `rgba(46,232,255,${a})`; g.lineWidth = lw; g.strokeText(text, 0, 0); }
    g.restore();
    half(true); half(false);
    // shards spilling out of the fracture
    g.save(); g.translate(cx, cy);
    const r = rng(9);
    for (let k = 0; k < 22; ++k) {
      const seg = Math.floor(r() * (crack.length - 1)), [ax, ay] = crack[seg], [bx, by] = crack[seg + 1], f = r();
      const px = ax + (bx - ax) * f + (r() - 0.5) * 20, py = ay + (by - ay) * f + (r() - 0.5) * 70, s = 3 + r() * 10, a = r() * 6;
      g.beginPath();
      for (let v = 0; v < 3; ++v) { const aa = a + v * 2.1 + r() * 0.6; (v ? g.lineTo : g.moveTo).call(g, px + Math.cos(aa) * s, py + Math.sin(aa) * s * 0.8); }
      g.closePath();
      g.lineJoin = 'round'; g.strokeStyle = k % 3 ? 'rgba(46,232,255,0.25)' : 'rgba(255,79,200,0.25)'; g.lineWidth = 7; g.stroke();
      g.strokeStyle = k % 3 ? '#a8fbff' : '#ffb0ea'; g.lineWidth = 2; g.stroke();
    }
    g.restore();
  }

  /* the logo on a cached 2x canvas (2000 x 480), or null while the font loads */
  let cached = null;
  function canvas() {
    if (!ready) return null;
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = 2000; cached.height = 480;
      const g = cached.getContext('2d');
      g.scale(2, 2);
      paint(g, 1000, 240);
    }
    return cached;
  }

  NS.logoArt = { get ready() { return ready; }, paint, canvas };
})();
