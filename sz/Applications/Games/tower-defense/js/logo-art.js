/* The Bannerhold logo, painted on a canvas with its own lettering (Cinzel, SIL Open Font License, bundled in fonts/
   with its licence): paint(g, w, h) draws it centred into a 1000 x 240 box; `ready` turns true once the font has
   loaded, and until then the game keeps its plain headline. Owns the font loading; reads nothing else. */
;(function() {
  'use strict';

  const SZ = window.SZ || (window.SZ = {});
  const NS = SZ.TowerDefense || (SZ.TowerDefense = {});
  let ready = false;
  try {
    const face = new FontFace('Cinzel', 'url(fonts/Cinzel.ttf)');
    face.load().then((f) => { document.fonts.add(f); ready = true; }).catch(() => {});
  } catch (e) { /* no FontFace (tests): keep the plain headline */ }

  /* an offscreen layer: masked fills (source-atop / destination-in) stay inside it */
  function layer(g, fn) {
    const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height;
    const o = c.getContext('2d'); o.setTransform(g.getTransform()); fn(o);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
  }

  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  /* ---------- Bannerhold: carved stone capitals on a crimson cloth banner ---------- */
  function paint(g, w, h) {
    const cx = w / 2, cy = h / 2 + 6, text = 'BANNERHOLD';
    const font = '900 92px Cinzel';
    g.font = font;
    const tw = g.measureText(text).width;
    const bw = tw + 120, bh = 112, x0 = cx - bw / 2, y0 = cy - bh / 2;
    // tails behind: folded swallowtail ends
    const tail = (dir) => {
      const ex = dir < 0 ? x0 + 30 : x0 + bw - 30, ox = ex + dir * 120, ty = y0 + 26;
      g.beginPath();
      g.moveTo(ex, ty); g.lineTo(ox, ty); g.lineTo(ox - dir * 34, ty + bh / 2); g.lineTo(ox, ty + bh); g.lineTo(ex, ty + bh);
      g.closePath();
      g.fillStyle = '#6e0f17'; g.fill();
      g.strokeStyle = '#c9a24a'; g.lineWidth = 3; g.stroke();
      // fold shadow
      g.beginPath(); g.moveTo(ex, ty + bh); g.lineTo(ex + dir * -0, ty + bh); g.lineTo(dir < 0 ? x0 : x0 + bw, y0 + bh); g.lineTo(ex, ty + bh - 0); g.closePath();
      g.beginPath(); g.moveTo(ex, ty + bh); g.lineTo(dir < 0 ? x0 + 30 : x0 + bw - 30, y0 + bh); g.lineTo(dir < 0 ? x0 + 30 : x0 + bw - 30, ty + bh); g.closePath();
      g.fillStyle = '#3a060b'; g.fill();
    };
    tail(-1); tail(1);
    // main cloth with a gentle wave
    g.beginPath();
    const wave = (x) => Math.sin((x - x0) / bw * Math.PI * 2) * 5;
    g.moveTo(x0, y0 + wave(x0));
    for (let x = x0; x <= x0 + bw; x += 8) g.lineTo(x, y0 + wave(x));
    for (let x = x0 + bw; x >= x0; x -= 8) g.lineTo(x, y0 + bh + wave(x));
    g.closePath();
    const cloth = g.createLinearGradient(0, y0, 0, y0 + bh);
    cloth.addColorStop(0, '#b3202c'); cloth.addColorStop(0.5, '#8e1520'); cloth.addColorStop(1, '#5e0b13');
    g.fillStyle = cloth; g.fill();
    // cloth sheen folds
    g.save(); g.clip();
    for (let i = 0; i < 6; ++i) {
      const fx = x0 + (i + 0.5) * bw / 6;
      const sh = g.createLinearGradient(fx - 40, 0, fx + 40, 0);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,220,220,0.07)'); sh.addColorStop(1, 'rgba(0,0,0,0.10)');
      g.fillStyle = sh; g.fillRect(fx - 40, y0 - 10, 80, bh + 20);
    }
    g.restore();
    // gold trim
    g.strokeStyle = '#d9b45a'; g.lineWidth = 3;
    for (const yy of [y0 + 8, y0 + bh - 8]) {
      g.beginPath(); for (let x = x0 + 6; x <= x0 + bw - 6; x += 8) (x === x0 + 6 ? g.moveTo : g.lineTo).call(g, x, yy + wave(x)); g.stroke();
    }
    // stone letters: dark cut shadow, then stone, then top-left light edge
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const ty = cy + 4;
    g.fillStyle = 'rgba(20,4,6,0.75)'; g.fillText(text, cx + 3, ty + 5);
    layer(g, (o) => {
      o.font = font; o.textAlign = 'center'; o.textBaseline = 'middle';
      const stone = o.createLinearGradient(0, ty - 40, 0, ty + 40);
      stone.addColorStop(0, '#f4ecda'); stone.addColorStop(0.55, '#d8ccb2'); stone.addColorStop(1, '#a8987a');
      o.fillStyle = stone; o.fillText(text, cx, ty);
      const r = rng(7);
      o.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 900; ++i) {
        o.fillStyle = r() < 0.5 ? 'rgba(90,70,50,0.18)' : 'rgba(255,255,255,0.25)';
        o.fillRect(cx - tw / 2 + r() * tw, ty - 40 + r() * 80, 1.6, 1.6);
      }
    });
    g.lineWidth = 1.4; g.strokeStyle = 'rgba(60,40,24,0.85)'; g.strokeText(text, cx, ty);
    // diamonds
    for (const dx of [-1, 1]) {
      const px = cx + dx * (tw / 2 + 34), py = ty;
      g.beginPath(); g.moveTo(px, py - 11); g.lineTo(px + 8, py); g.lineTo(px, py + 11); g.lineTo(px - 8, py); g.closePath();
      g.fillStyle = '#e8c56a'; g.fill(); g.strokeStyle = '#6b4a12'; g.lineWidth = 1.5; g.stroke();
    }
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
