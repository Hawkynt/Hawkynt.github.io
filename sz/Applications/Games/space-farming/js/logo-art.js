/* The Orbit Acres logo, painted on a canvas with its own lettering (Fredoka, SIL Open Font License, bundled in fonts/
   with its licence): paint(g, w, h) draws it centred into a 1000 x 240 box; `ready` turns true once the font has
   loaded, and until then the game keeps its plain headline. Owns the font loading; reads nothing else. */
;(function() {
  'use strict';

  const SZ = window.SZ || (window.SZ = {});
  const NS = SZ.SpaceFarming || (SZ.SpaceFarming = {});
  let ready = false;
  try {
    const face = new FontFace('Fredoka', 'url(fonts/Fredoka.ttf)');
    face.load().then((f) => { document.fonts.add(f); ready = true; }).catch(() => {});
  } catch (e) { /* no FontFace (tests): keep the plain headline */ }

  /* an offscreen layer: masked fills (source-atop / destination-in) stay inside it */
  function layer(g, fn) {
    const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height;
    const o = c.getContext('2d'); o.setTransform(g.getTransform()); fn(o);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
  }

  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  /* ---------- Orbit Acres: bouncy rounded cozy letters, a ringed planet O and a sprout ---------- */
  function paint(g, w, h) {
    const words = [['RBIT', '#fff1b8', '#ffd25a'], ['ACRES', '#c8f59a', '#6cc04a']];
    const size = 92, font = `700 ${size}px Fredoka`;
    g.font = font; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const gap = 34, oR = size * 0.36;
    const wOf = (s) => [...s].reduce((a, c) => a + g.measureText(c).width + 2, 0);
    const total = oR * 2 + 8 + wOf(words[0][0]) + gap + wOf(words[1][0]);
    let x = w / 2 - total / 2;
    const base = h / 2 + size * 0.34;
    // planet O
    const pcx = x + oR, pcy = base - size * 0.35;
    const ring = (front) => {
      g.save(); g.translate(pcx, pcy); g.rotate(-0.35);
      g.beginPath(); g.ellipse(0, 0, oR * 1.75, oR * 0.5, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
      g.strokeStyle = '#4a2a14'; g.lineWidth = 11; g.stroke();
      g.strokeStyle = '#ffb36a'; g.lineWidth = 5; g.stroke();
      g.restore();
    };
    ring(false);
    g.beginPath(); g.arc(pcx, pcy, oR, 0, Math.PI * 2);
    const pl = g.createRadialGradient(pcx - oR * 0.4, pcy - oR * 0.4, 2, pcx, pcy, oR);
    pl.addColorStop(0, '#9ff0d0'); pl.addColorStop(0.6, '#3fb08a'); pl.addColorStop(1, '#23735e');
    g.fillStyle = pl; g.fill(); g.strokeStyle = '#4a2a14'; g.lineWidth = 7; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(pcx - oR * 0.38, pcy - oR * 0.42, oR * 0.22, oR * 0.12, -0.6, 0, 7); g.fill();
    g.fillStyle = '#7fd36a'; g.beginPath(); g.ellipse(pcx + oR * 0.2, pcy + oR * 0.15, oR * 0.32, oR * 0.2, 0.4, 0, 7); g.fill();
    ring(true);
    x += oR * 2 + 8;
    let i = 0, sproutAt = null;
    for (const [wd, fill, shade] of words) {
      for (const ch of wd) {
        const cw = g.measureText(ch).width;
        const bob = Math.sin(i * 1.3) * 6, rot = Math.sin(i * 2.1 + 1) * 0.06;
        g.save(); g.translate(x + cw / 2, base + bob); g.rotate(rot);
        g.lineJoin = 'round';
        g.lineWidth = 14; g.strokeStyle = '#4a2a14'; g.strokeText(ch, -cw / 2, 7);
        g.fillStyle = '#4a2a14'; g.fillText(ch, -cw / 2, 7);
        g.strokeText(ch, -cw / 2, 0);
        const gr = g.createLinearGradient(0, -size * 0.7, 0, 0);
        gr.addColorStop(0, fill); gr.addColorStop(1, shade);
        g.fillStyle = gr; g.fillText(ch, -cw / 2, 0);
        g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(-cw * 0.18, -size * 0.56, cw * 0.14, 5, -0.3, 0, 7); g.fill();
        g.restore();
        if (ch === 'I' && !sproutAt) sproutAt = [x + cw / 2, base + bob - size * 0.72];
        x += cw + 2; ++i;
      }
      x += gap;
    }
    // sprout on the I
    if (sproutAt) {
      const [sx, sy] = sproutAt;
      g.lineCap = 'round';
      g.strokeStyle = '#4a2a14'; g.lineWidth = 9; g.beginPath(); g.moveTo(sx, sy + 6); g.quadraticCurveTo(sx + 2, sy - 10, sx, sy - 22); g.stroke();
      g.strokeStyle = '#5cb84a'; g.lineWidth = 4; g.stroke();
      const leaf = (dir) => {
        g.beginPath(); g.moveTo(sx, sy - 20);
        g.quadraticCurveTo(sx + dir * 10, sy - 42, sx + dir * 30, sy - 34);
        g.quadraticCurveTo(sx + dir * 18, sy - 14, sx, sy - 20);
        g.fillStyle = '#7fd36a'; g.fill(); g.strokeStyle = '#4a2a14'; g.lineWidth = 3.5; g.stroke();
      };
      leaf(-1); leaf(1);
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
