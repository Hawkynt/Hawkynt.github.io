/* The Ore Drift logo, painted on a canvas with its own lettering (Black Ops One, SIL Open Font License, bundled in fonts/
   with its licence): paint(g, w, h) draws it centred into a 1000 x 240 box; `ready` turns true once the font has
   loaded, and until then the game keeps its plain headline. Owns the font loading; reads nothing else. */
;(function() {
  'use strict';

  const SZ = window.SZ || (window.SZ = {});
  const NS = SZ.SpaceMining || (SZ.SpaceMining = {});
  let ready = false;
  try {
    const face = new FontFace('Black Ops One', 'url(fonts/BlackOpsOne-Regular.ttf)');
    face.load().then((f) => { document.fonts.add(f); ready = true; }).catch(() => {});
  } catch (e) { /* no FontFace (tests): keep the plain headline */ }

  /* an offscreen layer: masked fills (source-atop / destination-in) stay inside it */
  function layer(g, fn) {
    const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height;
    const o = c.getContext('2d'); o.setTransform(g.getTransform()); fn(o);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
  }

  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  /* ---------- Ore Drift: riveted steel stencil with a glowing ore seam ---------- */
  function paint(g, w, h) {
    const cx = w / 2, cy = h / 2 - 10, text = 'ORE DRIFT', font = '104px "Black Ops One"';
    g.font = font;
    const tw = g.measureText(text).width;
    const skew = (o) => { o.translate(cx, cy); o.transform(1, 0, -0.14, 1, 0, 0); o.font = font; o.textAlign = 'center'; o.textBaseline = 'middle'; };
    // speed streaks
    g.save(); skew(g); g.lineCap = 'round';
    for (let i = 0; i < 4; ++i) {
      const yy = -30 + i * 20, x1 = -tw / 2 - 14, x0 = x1 - 150 + i * 30;
      const gr = g.createLinearGradient(x0, 0, x1, 0);
      gr.addColorStop(0, 'rgba(255,170,60,0)'); gr.addColorStop(1, 'rgba(255,170,60,0.6)');
      g.strokeStyle = gr; g.lineWidth = 5 - i; g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke();
    }
    // heavy dark rim + drop
    g.lineJoin = 'miter'; g.fillStyle = '#05070a'; g.fillText(text, 4, 7);
    g.lineWidth = 10; g.strokeStyle = '#0b0e12'; g.strokeText(text, 0, 0);
    g.restore();
    // steel letters in their own layer
    const r = rng(5);
    layer(g, (o) => {
      skew(o);
      o.fillStyle = '#888'; o.fillText(text, 0, 0);
      o.globalCompositeOperation = 'source-atop';
      const steel = o.createLinearGradient(0, -52, 0, 52);
      steel.addColorStop(0, '#eef3f7'); steel.addColorStop(0.47, '#a3aeb7'); steel.addColorStop(0.53, '#56606a'); steel.addColorStop(1, '#94a0a9');
      o.fillStyle = steel; o.fillRect(-tw, -80, tw * 2, 160);
      for (let i = 0; i < 160; ++i) { o.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)'; o.fillRect(-tw / 2 + r() * tw, -50 + r() * 100, 30 + r() * 90, 1); }
      // ore seam
      o.beginPath(); let x = -tw / 2 - 10, y = 10; o.moveTo(x, y);
      while (x < tw / 2 + 10) { x += 12 + r() * 18; y = Math.max(-30, Math.min(32, y + (r() - 0.5) * 30)); o.lineTo(x, y); }
      o.lineJoin = 'round'; o.lineCap = 'round';
      for (const [lw, a] of [[22, 0.10], [14, 0.18], [9, 0.32]]) { o.strokeStyle = `rgba(255,154,16,${a})`; o.lineWidth = lw; o.stroke(); }  // glow from wide faint strokes, no blur filter
      o.strokeStyle = '#ffc93a'; o.lineWidth = 5; o.stroke();
      o.strokeStyle = '#fff4c0'; o.lineWidth = 2; o.stroke();
      // rivet rows
      for (let i = 0; i < 22; ++i) {
        const rx = -tw / 2 + (i + 0.5) * tw / 22;
        for (const ry of [-38, 38]) {
          o.fillStyle = 'rgba(0,0,0,0.5)'; o.beginPath(); o.arc(rx + 1.2, ry + 1.2, 3.4, 0, 7); o.fill();
          o.fillStyle = '#f2f6f9'; o.beginPath(); o.arc(rx, ry, 2.7, 0, 7); o.fill();
        }
      }
    });
    // hazard stripe bar
    const bw = tw * 0.74, bx = cx - bw / 2 - 10, by = cy + 54, bh = 12;
    g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip();
    g.fillStyle = '#f2c230'; g.fillRect(bx, by, bw, bh); g.fillStyle = '#14161a';
    for (let sx = bx - 30; sx < bx + bw + 30; sx += 28) { g.beginPath(); g.moveTo(sx, by + bh); g.lineTo(sx + 14, by + bh); g.lineTo(sx + 28, by); g.lineTo(sx + 14, by); g.closePath(); g.fill(); }
    g.restore();
    g.strokeStyle = '#0b0e12'; g.lineWidth = 3; g.strokeRect(bx, by, bw, bh);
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
