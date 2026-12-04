/* The Deepdome logo, painted on a canvas with its own lettering (Bungee, SIL Open Font License, bundled in fonts/
   with its licence): paint(g, w, h) draws it centred into a 1000 x 240 box; `ready` turns true once the font has
   loaded, and until then the game keeps its plain headline. Owns the font loading; reads nothing else. */
;(function() {
  'use strict';

  const SZ = window.SZ || (window.SZ = {});
  const NS = SZ.DomeKeeper || (SZ.DomeKeeper = {});
  let ready = false;
  try {
    const face = new FontFace('Bungee', 'url(fonts/Bungee-Regular.ttf)');
    face.load().then((f) => { document.fonts.add(f); ready = true; }).catch(() => {});
  } catch (e) { /* no FontFace (tests): keep the plain headline */ }

  /* an offscreen layer: masked fills (source-atop / destination-in) stay inside it */
  function layer(g, fn) {
    const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height;
    const o = c.getContext('2d'); o.setTransform(g.getTransform()); fn(o);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
  }

  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  /* ---------- Deepdome: letters cut from soil strata under a glass dome ---------- */
  function paint(g, w, h) {
    const cx = w / 2, text = 'DEEPDOME', font = '96px Bungee';
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const tw = g.measureText(text).width, base = h - 46, top = base - 72;
    // glass dome behind
    const rx = tw / 2 + 40, ry = h - 70;
    g.save();
    g.beginPath(); g.ellipse(cx, base - 30, rx, ry - 40, 0, Math.PI, 0); g.closePath();
    const glass = g.createRadialGradient(cx - rx * 0.3, base - ry * 0.7, 10, cx, base - 30, rx);
    glass.addColorStop(0, 'rgba(190,240,255,0.30)'); glass.addColorStop(1, 'rgba(60,150,220,0.10)');
    g.fillStyle = glass; g.fill();
    g.clip();
    g.strokeStyle = 'rgba(150,220,255,0.22)'; g.lineWidth = 1.5;
    for (let i = -6; i <= 6; ++i) { g.beginPath(); g.ellipse(cx, base - 30, Math.abs(i) * rx / 6, ry - 40, 0, Math.PI, 0); g.stroke(); }
    for (let k = 1; k < 4; ++k) { g.beginPath(); g.moveTo(cx - rx, base - 30 - k * (ry - 40) / 4); g.lineTo(cx + rx, base - 30 - k * (ry - 40) / 4); g.stroke(); }
    g.restore();
    g.beginPath(); g.ellipse(cx, base - 30, rx, ry - 40, 0, Math.PI, 0);
    g.strokeStyle = 'rgba(170,230,255,0.85)'; g.lineWidth = 4; g.stroke();
    g.beginPath(); g.ellipse(cx, base - 30, rx - 18, ry - 58, 0, Math.PI * 1.12, Math.PI * 1.38);
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke();
    // letters: outline, then strata clipped to glyphs
    g.lineJoin = 'round';
    g.lineWidth = 10; g.strokeStyle = '#1c120a'; g.strokeText(text, cx, base);
    const r = rng(11);
    layer(g, (o) => {
      const bands = [['#6fc24f', 0.12], ['#8a5c34', 0.2], ['#c08a44', 0.2], ['#d0613c', 0.18], ['#8a6a8e', 0.16], ['#4d4670', 0.14]];
      let y = top - 8; const span = base - top + 14;
      for (const [col, f] of bands) {
        const hh = span * f;
        o.fillStyle = col; o.beginPath(); o.moveTo(0, y);
        for (let x = 0; x <= w; x += 20) o.lineTo(x, y + Math.sin(x * 0.05 + hh) * 3);
        o.lineTo(w, y + hh + 6); o.lineTo(0, y + hh + 6); o.closePath(); o.fill();
        y += hh;
      }
      for (let i = 0; i < 26; ++i) {  // ore sits deep: gold mid, crystals low
        const d = Math.sqrt(r()), px = cx - tw / 2 + r() * tw, py = top + 26 + d * (base - top - 30);
        o.fillStyle = d < 0.55 ? '#ffd84a' : r() < 0.6 ? '#6ff4ff' : '#c58bff';
        const k = 2.5 + r() * 2;
        o.beginPath(); o.moveTo(px, py - k); o.lineTo(px + k * 0.9, py); o.lineTo(px, py + k); o.lineTo(px - k * 0.9, py); o.closePath(); o.fill();
        o.fillStyle = 'rgba(255,255,255,0.7)'; o.fillRect(px - 0.8, py - k * 0.6, 1.6, 1.6);
      }
      o.fillStyle = 'rgba(255,255,255,0.22)'; o.fillRect(0, top - 8, w, 6);
      o.fillStyle = 'rgba(0,0,0,0.25)'; o.fillRect(0, base - 8, w, 10);
      o.globalCompositeOperation = 'destination-in';
      o.font = font; o.textAlign = 'center'; o.textBaseline = 'alphabetic';
      o.fillStyle = '#000'; o.fillText(text, cx, base);
    });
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
