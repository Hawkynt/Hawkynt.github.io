// Late Line effects: particles, ambient traffic, city dressing, post-processing. Spec: docs/specs/games.md → Look and sound.
(function (root) {
  "use strict";
const C = root.LateLine.core;

const hash = (n) => { n |= 0; n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

// ---------- particles ----------
class Particles {
  constructor(max = 900) { this.list = []; this.max = max; }
  add(p) { if (this.list.length < this.max) this.list.push({ vx: 0, vy: 0, g: 0, drag: 0, size: 2, grow: 0, life: 1, t: 0, a: 1, kind: "dot", ...p }); }
  update(dt) {
    for (const p of this.list) {
      p.t += dt; p.vy += p.g * dt;
      const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.size += p.grow * dt;
    }
    this.list = this.list.filter((p) => p.t < p.life);
  }
  draw(g, layer) {
    for (const p of this.list) {
      if ((p.layer || "top") !== layer) continue;
      const f = 1 - p.t / p.life, a = p.a * (p.fadeIn ? Math.min(1, p.t / p.fadeIn) : 1) * f;
      if (a <= 0.003) continue;
      if (p.kind === "ring") {
        g.strokeStyle = `rgba(${p.rgb},${a})`; g.lineWidth = 1;
        g.beginPath(); g.ellipse(p.x, p.y, p.size, p.size * 0.45, 0, 0, 7); g.stroke();
      } else if (p.kind === "puff") {
        const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        gr.addColorStop(0, `rgba(${p.rgb},${a})`); gr.addColorStop(1, `rgba(${p.rgb},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, p.size, 0, 7); g.fill();
      } else if (p.kind === "paper") {
        g.save(); g.translate(p.x, p.y); g.rotate(p.t * p.spin); g.fillStyle = `rgba(${p.rgb},${a})`;
        g.fillRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2); g.restore();
      } else if (p.kind === "spark") {
        g.fillStyle = `rgba(${p.rgb},${a})`;
        g.beginPath(); g.moveTo(p.x, p.y - p.size); g.lineTo(p.x + p.size * 0.3, p.y); g.lineTo(p.x, p.y + p.size); g.lineTo(p.x - p.size * 0.3, p.y); g.fill();
        g.beginPath(); g.moveTo(p.x - p.size, p.y); g.lineTo(p.x, p.y + p.size * 0.3); g.lineTo(p.x + p.size, p.y); g.lineTo(p.x, p.y - p.size * 0.3); g.fill();
      } else {
        g.fillStyle = `rgba(${p.rgb},${a})`; g.beginPath(); g.arc(p.x, p.y, p.size, 0, 7); g.fill();
      }
    }
  }
}

// ---------- ambient cars: headlight pairs that drive the streets ----------
function makeCars(c, n, seed) {
  const cars = [];
  for (let i = 0; i < n; i++) {
    const r = hash(seed * 13 + i * 101);
    const at = [Math.floor(r * c.w), Math.floor(hash(seed + i * 7) * c.h)];
    cars.push({ at, to: null, k: 0, dir: [1, 0], speed: 2.4 + hash(i + seed) * 1.2, hue: i % 5, seed: seed + i * 31, steps: 0 });
  }
  return cars;
}
function updateCars(c, cars, dt, onPass) {
  for (const car of cars) {
    if (!car.to) {
      const ex = C.exits(c, car.at), back = [car.at[0] - car.dir[0], car.at[1] - car.dir[1]];
      const fwd = ex.filter((e) => e[0] !== back[0] || e[1] !== back[1]);
      const opts = fwd.length ? fwd : ex;
      // a scripted path first (3.1 training demo car), then the usual wandering
      const pick = car.path && car.path.length ? car.path.shift() : opts[Math.floor(hash(car.seed + car.steps++ * 17) * opts.length)];
      car.to = pick; car.dir = [pick[0] - car.at[0], pick[1] - car.at[1]]; car.k = 0;
    }
    car.k += dt * car.speed;
    if (car.k >= 1) { car.at = car.to; car.to = null; car.k = 0; onPass?.(car); }
  }
}
function carXY(car, lay) {
  const a = car.at, b = car.to || car.at, k = car.to ? car.k : 0, { cell, ox, oy } = lay;
  // drive on the right-hand side of the street
  const side = cell * 0.09, nx = -car.dir[1], ny = car.dir[0];
  return [ox + (a[0] + (b[0] - a[0]) * k) * cell + cell / 2 + nx * side, oy + (a[1] + (b[1] - a[1]) * k) * cell + cell / 2 + ny * side];
}

// ---------- city dressing ----------
// roofs: every block corner and every wall between two cells is a building; details from a per-city hash
function drawRoofs(g, c, lay, time, lampsOn) {
  const { cell, ox, oy } = lay, sw = cell * 0.5, gap = cell - sw, pad = gap / 2;
  const slab = (x, y, w, h, seed) => {
    const shade = 18 + Math.floor(hash(seed) * 10);
    g.fillStyle = `rgb(${shade},${shade + 5},${shade + 22})`; g.fillRect(x, y, w, h);
    g.fillStyle = "rgba(120,140,220,.07)"; g.fillRect(x, y, w, 1.5); g.fillRect(x, y, 1.5, h);
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x, y + h - 1.5, w, 1.5);
  };
  for (let y = 0; y <= c.h; y++) for (let x = 0; x <= c.w; x++) {
    const px = ox + x * cell - pad + 1.5, py = oy + y * cell - pad + 1.5, s = gap - 3, seed = c.windows[y * (c.w + 1) + x];
    slab(px, py, s, s, seed);
    const r = hash(seed + 3);
    if (r < 0.22) {  // water tank
      g.fillStyle = "#2e3552"; g.beginPath(); g.arc(px + s * 0.35, py + s * 0.4, s * 0.18, 0, 7); g.fill();
      g.strokeStyle = "rgba(255,255,255,.06)"; g.stroke();
    } else if (r < 0.45) {  // vents
      g.fillStyle = "#262d48"; g.fillRect(px + s * 0.2, py + s * 0.25, s * 0.25, s * 0.18); g.fillRect(px + s * 0.55, py + s * 0.55, s * 0.22, s * 0.16);
    } else if (r < 0.6) {  // skylight with a warm glow
      const on = lampsOn(seed) * (hash(seed + Math.floor(time / 6)) > 0.1 ? 1 : 0.4);
      g.fillStyle = `rgba(255,196,120,${0.12 + 0.35 * on})`; g.fillRect(px + s * 0.3, py + s * 0.3, s * 0.4, s * 0.3);
    } else if (r < 0.7) {  // chimney
      g.fillStyle = "#30283a"; g.fillRect(px + s * 0.6, py + s * 0.2, s * 0.16, s * 0.16);
    }
  }
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const px = ox + x * cell, py = oy + y * cell, seed = c.windows[y * (c.w + 1) + x] + 7;
    if (x < c.w - 1 && !C.canMove(c, [x, y], [x + 1, y])) slab(px + cell - pad + 1.5, py + pad - 1.5, gap - 3, sw + 3, seed);
    if (y < c.h - 1 && !C.canMove(c, [x, y], [x, y + 1])) slab(px + pad - 1.5, py + cell - pad + 1.5, sw + 3, gap - 3, seed + 1);
  }
}

function neonSpots(c) {
  const spots = [];
  for (let y = 1; y < c.h; y++) for (let x = 1; x < c.w; x++) {
    const r = hash(c.windows[y * (c.w + 1) + x] + 99);
    if (r < 0.035) spots.push({ x, y, hue: ["255,70,160", "80,230,220", "170,120,255", "255,150,60"][Math.floor(hash(r * 1e6) * 4)], shape: Math.floor(hash(r * 7e5) * 3), seed: Math.floor(r * 1e6) });
  }
  return spots;
}
// glowClip(n) → Path2D: where a sign's light may fall (the streets in its line of sight); the sign and a small spill on
// its own roof are always drawn
function drawNeon(g, spots, lay, time, on, glowClip) {
  const { cell, ox, oy } = lay, gap = cell * 0.5;
  for (const n of spots) {
    const flick = hash(n.seed + Math.floor(time * 9)) > 0.93 ? 0.25 : 1, a = on * flick;
    if (a <= 0) continue;
    const x = ox + n.x * cell - gap / 2, y = oy + n.y * cell - gap / 2;
    g.save(); g.globalCompositeOperation = "lighter";
    const halo = (r, k) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${n.hue},${k * a})`); gr.addColorStop(1, `rgba(${n.hue},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    };
    if (glowClip) { g.save(); g.clip(glowClip(n)); halo(cell * 0.9, 0.28); g.restore(); halo(cell * 0.3, 0.3); } else halo(cell * 0.9, 0.28);
    g.beginPath();  // the tube: a wide soft stroke under a thin bright one (a blur filter cost ~7 ms a frame)
    if (n.shape === 0) g.arc(x, y, cell * 0.12, 0, 7);
    else if (n.shape === 1) { g.moveTo(x - cell * 0.16, y); g.lineTo(x + cell * 0.16, y); g.moveTo(x - cell * 0.1, y - cell * 0.08); g.lineTo(x + cell * 0.1, y - cell * 0.08); }
    else g.rect(x - cell * 0.14, y - cell * 0.08, cell * 0.28, cell * 0.16);
    const lw = Math.max(1.5, cell * 0.04);
    g.strokeStyle = `rgba(${n.hue},${0.22 * a})`; g.lineWidth = lw * 4.5; g.stroke();
    g.strokeStyle = `rgba(${n.hue},${0.95 * a})`; g.lineWidth = lw; g.stroke(); g.restore();
  }
}

// moths: little bright dots orbiting each lamp
function drawMoths(g, c, lay, time, on) {
  const { cell, ox, oy } = lay;
  g.fillStyle = `rgba(255,236,200,${0.7 * on})`;
  c.lamps.forEach(([x, y], i) => {
    const cx = ox + x * cell + cell * 0.3, cy = oy + y * cell + cell * 0.3 - 2;
    for (let k = 0; k < 3; k++) {
      const a = time * (2.2 + k * 0.7) + i * 1.7 + k * 2.1, r = cell * (0.08 + 0.05 * Math.sin(time * 3 + k + i));
      g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a * 1.3) * r * 0.7, 1.4, 1.4);
    }
  });
}

// ---------- post-processing ----------
let grain = null, vignette = null, grainPattern = null;
function post(g, W, H, time) {
  if (!grain) {
    grain = document.createElement("canvas"); grain.width = grain.height = 192;
    const gg = grain.getContext("2d"), img = gg.createImageData(192, 192);
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 22; }
    gg.putImageData(img, 0, 0);
    vignette = document.createElement("canvas"); vignette.width = W; vignette.height = H;
    const vg = vignette.getContext("2d"), gr = vg.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.55)");
    vg.fillStyle = gr; vg.fillRect(0, 0, W, H);
  }
  g.drawImage(vignette, 0, 0, W, H);
  grainPattern ||= g.createPattern(grain, "repeat");
  g.save(); g.globalAlpha = 0.3;
  const ox = Math.floor(hash(Math.floor(time * 24)) * 192), oy = Math.floor(hash(Math.floor(time * 24) + 5) * 192);
  g.translate(-ox, -oy); g.fillStyle = grainPattern; g.fillRect(0, 0, W + 192, H + 192);
  g.restore();
}

// vignette + film grain pre-rendered in a few frames at a layer's own pixel size, copied 1:1 (spec: Performance)
let postFrames = null;
function postLayer(ctx, time) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  if (!w || !h) return;  // a canvas not laid out yet (reload): nothing to grain
  if (!postFrames || postFrames.w !== w || postFrames.h !== h || postFrames.list.length < 4) {
    postFrames = { w, h, list: [] };
    for (let f = 0; f < 4; f++) {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"), m = Math.min(w, h);
      const gr = x.createRadialGradient(w / 2, h / 2, m * 0.35, w / 2, h / 2, m * 0.95);
      gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.55)"); x.fillStyle = gr; x.fillRect(0, 0, w, h);
      const img = x.getImageData(0, 0, w, h), d = img.data;
      for (let i = 0; i < d.length; i += 4) {  // grain: grey noise at alpha ~7, over the vignette (source-over by hand)
        const v = Math.random() * 255, ga = 7 / 255, a0 = d[i + 3] / 255, a = ga + a0 * (1 - ga);
        d[i] = d[i + 1] = d[i + 2] = a ? (v * ga) / a : 0; d[i + 3] = a * 255;
      }
      x.putImageData(img, 0, 0); postFrames.list.push(c);
    }
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(postFrames.list[((Math.floor(time * 12) % 4) + 4) % 4], 0, 0); ctx.restore();
}

  const LL = root.LateLine || (root.LateLine = {});
  LL.fx = {
    hash,
    Particles,
    makeCars,
    updateCars,
    carXY,
    drawRoofs,
    neonSpots,
    drawNeon,
    drawMoths,
    post,
    postLayer,
  };
})(typeof window !== "undefined" ? window : globalThis);
