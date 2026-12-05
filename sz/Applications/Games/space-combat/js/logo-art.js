/* The Voidlance logo, painted on a canvas with its own lettering (Russo One, SIL Open Font License, bundled in fonts/
   with its licence): paint(g, w, h) draws it centred into a 1000 x 240 box; `ready` turns true once the font has
   loaded, and until then the game keeps its plain headline. Owns the font loading; reads nothing else. */
;(function() {
  'use strict';

  const SZ = window.SZ || (window.SZ = {});
  const NS = SZ.SpaceCombat || (SZ.SpaceCombat = {});
  let ready = false;
  try {
    const face = new FontFace('Russo One', 'url(fonts/RussoOne-Regular.ttf)');
    face.load().then((f) => { document.fonts.add(f); ready = true; }).catch(() => {});
  } catch (e) { /* no FontFace (tests): keep the plain headline */ }

  /* an offscreen layer: masked fills (source-atop / destination-in) stay inside it */
  function layer(g, fn) {
    const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height;
    const o = c.getContext('2d'); o.setTransform(g.getTransform()); fn(o);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
  }

  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  /* ---------- Voidlance: white-hot plasma letters sheared forward, pierced by a lance of light ---------- */
  function paint(g, w, h) {
    const cx = w / 2, cy = h / 2 + 4, text = 'VOIDLANCE', font = '118px "Russo One"', shear = -0.24;
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const full = g.measureText(text).width, tw = Math.min(full, w - 170), sx = tw / full;
    const ly = cy + 6, lx0 = cx - tw / 2 - 70, lx1 = cx + tw / 2 + 62;  // the lance runs through the word
    const word = (fn) => { g.save(); g.translate(cx, cy); g.transform(1, 0, shear, 1, 0, 0); g.scale(sx, 1); fn(); g.restore(); };
    // the lance's wake: thin violet streaks trailing to the left
    g.save(); g.globalCompositeOperation = 'lighter';
    const r = rng(31);
    for (let k = 0; k < 16; ++k) {
      const y = ly + (r() - 0.5) * 120, len = 80 + r() * 260, x1 = cx - tw * 0.1 - r() * tw * 0.35;
      const gr = g.createLinearGradient(x1 - len, 0, x1, 0);
      gr.addColorStop(0, 'rgba(150,70,255,0)'); gr.addColorStop(1, `rgba(170,110,255,${0.18 + r() * 0.25})`);
      g.strokeStyle = gr; g.lineWidth = 1.5 + r() * 2.5; g.beginPath(); g.moveTo(x1 - len, y); g.lineTo(x1, y); g.stroke();
    }
    g.restore();
    // letters: a deep void outline, a magenta rim, a white-hot plasma fill
    word(() => {
      g.lineJoin = 'round';
      g.strokeStyle = '#120626'; g.lineWidth = 20; g.strokeText(text, 0, 0);
      g.strokeStyle = 'rgba(255,60,170,0.9)'; g.lineWidth = 7; g.strokeText(text, 0, 0);
      const f = g.createLinearGradient(0, -48, 0, 48);
      f.addColorStop(0, '#ffffff'); f.addColorStop(0.3, '#fff1c2'); f.addColorStop(0.52, '#ffa040');
      f.addColorStop(0.78, '#ff3d7f'); f.addColorStop(1, '#7b2cff');
      g.fillStyle = f; g.fillText(text, 0, 0);
    });
    // a hot sheen along the letter tops
    layer(g, (o) => {
      o.save(); o.translate(cx, cy); o.transform(1, 0, shear, 1, 0, 0); o.scale(sx, 1);
      o.font = font; o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillStyle = '#fff'; o.fillText(text, 0, 0);
      o.globalCompositeOperation = 'source-in';
      const s = o.createLinearGradient(0, -50, 0, 50);
      s.addColorStop(0, 'rgba(255,255,255,0.9)'); s.addColorStop(0.22, 'rgba(255,255,255,0)'); s.addColorStop(1, 'rgba(255,255,255,0)');
      o.fillStyle = s; o.fillRect(-full, -80, full * 2, 160); o.restore();
    });
    // the lance: a white core in layered glow strokes, a spear tip flaring past the E
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const beam = g.createLinearGradient(lx0, 0, lx1, 0);
    beam.addColorStop(0, 'rgba(150,90,255,0)'); beam.addColorStop(0.25, 'rgba(170,120,255,1)'); beam.addColorStop(1, 'rgba(255,255,255,1)');
    for (const [lw, a] of [[22, 0.06], [12, 0.12], [6, 0.3]]) { g.globalAlpha = a; g.strokeStyle = beam; g.lineWidth = lw; g.beginPath(); g.moveTo(lx0, ly); g.lineTo(lx1 - 10, ly); g.stroke(); }
    g.globalAlpha = 1; g.strokeStyle = beam; g.lineWidth = 3.4; g.beginPath(); g.moveTo(lx0 + 40, ly); g.lineTo(lx1 - 10, ly); g.stroke();
    const fl = g.createRadialGradient(lx1 - 4, ly, 0, lx1 - 4, ly, 32);
    fl.addColorStop(0, 'rgba(255,255,255,0.95)'); fl.addColorStop(0.25, 'rgba(255,170,230,0.45)'); fl.addColorStop(1, 'rgba(160,80,255,0)');
    g.fillStyle = fl; g.beginPath(); g.arc(lx1 - 4, ly, 32, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(lx1 + 30, ly); g.lineTo(lx1 - 26, ly - 9); g.lineTo(lx1 - 14, ly); g.lineTo(lx1 - 26, ly + 9); g.closePath(); g.fill();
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
