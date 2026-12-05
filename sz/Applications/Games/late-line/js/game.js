// Late Line: screens, rendering, input. Rules in core.js, sound in music.js, effects in fx.js.
// Spec: docs/specs/games.md, "Late Line".
(function () {
"use strict";
const C = window.LateLine.core, FX = window.LateLine.fx, createAudio = window.LateLine.music.createAudio;
const HOST = window.LateLineHost || {};  // { sz: true } inside the SynthelicZ desktop (spec: Delivery)

const W = 960, H = 600, HUD = 56;
const cv = document.getElementById("game"), g = cv.getContext("2d");
const dark = document.createElement("canvas"), dg = dark.getContext("2d");
const PAL = {
  night: "#070a16", block: "#10152a", street: "#2a3150",
  amber: "#ffb648", amberSoft: "#ffd58a", red: "#ff5a4f", cream: "#f3ead8", ink: "#1b1f2e", dim: "#8a93b8", teal: "#5fd3c6",
};
const SAVE = "lateline.save";
const COVER = new URLSearchParams(location.search).has("cover");
const hash = FX.hash;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ---------- canvas fit (crisp on HiDPI), to the parent element: the page standalone, the game frame in a host ----------
const box = cv.parentElement;
function fit() {
  const bw = box === document.body ? innerWidth : box.clientWidth, bh = box === document.body ? innerHeight : box.clientHeight;
  if (!bw || !bh) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2), scale = Math.min(bw / W, bh / H);
  cv.style.width = `${Math.floor(W * scale)}px`; cv.style.height = `${Math.floor(H * scale)}px`;
  cv.width = Math.floor(W * scale * dpr); cv.height = Math.floor(H * scale * dpr);
  dark.width = cv.width; dark.height = cv.height;
  g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  dg.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
}
addEventListener("resize", fit);
if (box !== document.body && window.ResizeObserver) new ResizeObserver(fit).observe(box);
fit(); cv.focus();

// ---------- sound ----------
const A = createAudio();
A.setOn(localStorage.getItem("lateline.sound") !== "off");
const audio = () => A.init();
const sfx = A.sfx;

// ---------- state ----------
const S = { screen: "title", t: 0, menu: 0, run: null, city: null, lay: null, play: null, end: null, paused: false, help: false,
  buttons: [], wipe: -1, cityT: 0, cars: [], neon: [], manholes: [], P: new FX.Particles(), emit: {} };
const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } };
const store = (run) => localStorage.setItem(SAVE, JSON.stringify(run));

function setScreen(name) { S.screen = name; S.t = 0; S.wipe = 0; }

function layout(c) {
  const cell = Math.min(64, Math.floor(Math.min((W - 40) / c.w, (H - HUD - 28) / c.h)));
  return { cell, ox: Math.floor((W - cell * c.w) / 2), oy: HUD + Math.floor((H - HUD - cell * c.h) / 2) + 4 };
}

function dress(c) {  // per-city ambience: traffic, neon, steaming manholes
  S.city = c; S.lay = layout(c); S.cityT = 0; S.P = new FX.Particles();
  S.cars = FX.makeCars(c, 2 + Math.floor(c.night / 2), c.windows[0] % 997);
  S.neon = FX.neonSpots(c);
  S.manholes = [];
  for (let i = 0; i < 3; i++) S.manholes.push([Math.floor(hash(c.windows[5 + i]) * c.w), Math.floor(hash(c.windows[9 + i]) * c.h)]);
}

function startNight() {
  const run = S.run, c = C.city(run.night, run.seed);
  dress(c);
  S.play = { pos: [...c.start], from: [...c.start], to: null, k: 0, dir: [1, 0], want: null, wantT: 0, auto: null, idle: 0,
    minute: C.leaveMinute(run, c), acc: 0, letter: "lost", over: null, overT: 0, trail: [], lastMin: -1, total: 0, walk: 0 };
  S.play.total = C.DEPARTURE - S.play.minute;
  setScreen("card");
}

function newRun() { S.run = C.newRun(); store(S.run); startNight(); }

function finishNight(caught) {
  const p = S.play;
  S.end = { caught, spare: caught ? Math.max(0, Math.floor(C.DEPARTURE - p.minute)) : 0, delivered: p.letter === "posted", night: S.run.night };
  S.run = C.endNight(S.run, S.end);
  store(S.run);
  setScreen("end");
}

// ---------- input ----------
const DIRS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const held = [];
addEventListener("keydown", (e) => {
  audio();
  if (DIRS[e.code]) {
    e.preventDefault();
    if (!held.includes(e.code)) held.push(e.code);
    if (S.screen === "play" && S.play) { S.play.want = DIRS[e.code]; S.play.wantT = 0.3; S.play.auto = null; }
    else if (S.screen === "title" && !S.help) { const d = DIRS[e.code][1]; if (d) { S.menu = (S.menu + d + menuItems().length) % menuItems().length; sfx.flap(); } }
    return;
  }
  if (e.code === "KeyM") toggleSound();
  if (e.code === "F2") { e.preventDefault(); toTitle(); return; }
  if ((e.code === "KeyP" || e.code === "Escape") && S.screen === "play" && !S.play.over) { S.paused = !S.paused; return; }
  if (e.code === "Escape" && S.help) { S.help = false; return; }
  if (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") { e.preventDefault(); confirm(); }
});
addEventListener("keyup", (e) => { const i = held.indexOf(e.code); if (i >= 0) held.splice(i, 1); });
// standalone a lost focus pauses; on the SZ desktop only a hidden tab does (SZ.GameAutoPause, set up by the host page)
addEventListener("blur", () => { held.length = 0; if (!HOST.sz && S.screen === "play") S.paused = true; });

const toCanvas = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
let touch = null;
const hit = (x, y) => S.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
cv.addEventListener("pointerdown", (e) => {
  audio(); cv.focus();
  const [x, y] = toCanvas(e), b = hit(x, y);
  if (b) { b.go(); sfx.click(); touch = null; return; }
  touch = { x, y, id: e.pointerId, moved: false };
});
cv.addEventListener("pointermove", (e) => {
  const [x, y] = toCanvas(e), b = hit(x, y);
  cv.style.cursor = b ? "pointer" : "default";
  if (b && b.menu !== undefined && b.menu !== S.menu && S.screen === "title") { S.menu = b.menu; sfx.flap(); }
  if (!touch || touch.id !== e.pointerId || S.screen !== "play") return;
  const dx = x - touch.x, dy = y - touch.y;
  if (Math.hypot(dx, dy) > 24) {
    const d = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    S.play.want = d; S.play.wantT = 0.3; S.play.auto = d; touch.x = x; touch.y = y; touch.moved = true;
  }
});
cv.addEventListener("pointerup", () => { if (touch && !touch.moved && S.screen !== "play") confirm(); touch = null; });

function toggleSound() { A.setOn(!A.on); localStorage.setItem("lateline.sound", A.on ? "on" : "off"); }
function toTitle() { held.length = 0; S.paused = false; S.help = false; titleCity = null; setScreen("title"); S.menu = 0; }
function togglePause() { if (S.screen === "play" && S.play && !S.play.over) S.paused = !S.paused; }
function showHelp() { if (S.screen === "play" && S.play && !S.play.over) S.paused = true; S.help = true; }

function menuItems() {
  const save = load(), items = [];
  if (save && save.night > 1 && save.night <= 7) items.push({ id: "continue", label: `Continue · ${C.DAYS[save.night - 1]}` });
  items.push({ id: "start", label: save && save.night > 1 ? "New week" : "Start" }, { id: "help", label: "How to play" },
    { id: "sound", label: `Sound: ${A.on ? "on" : "off"}` });
  return items;
}

function choose(id) {
  if (id === "continue") { S.run = load(); startNight(); }
  if (id === "start") newRun();
  if (id === "help") S.help = true;
  if (id === "sound") toggleSound();
}

function confirm() {
  if (S.help) { S.help = false; return; }
  if (S.screen === "title") { choose(menuItems()[S.menu].id); sfx.click(); }
  else if (S.screen === "card" && S.t > 0.4) { S.screen = "play"; S.t = 0; }
  else if (S.screen === "end" && S.t > 0.6) { if (S.run.night > 7) setScreen("ending"); else startNight(); }
  else if (S.screen === "ending" && S.t > 1) { localStorage.removeItem(SAVE); titleCity = null; setScreen("title"); S.menu = 0; }
}

// ---------- update ----------
function cellXY(q, lay = S.lay, dx = 0.5, dy = 0.5) { return [lay.ox + (q[0] + dx) * lay.cell, lay.oy + (q[1] + dy) * lay.cell]; }

function every(key, period, dt) { S.emit[key] = (S.emit[key] || 0) + dt; let n = 0; while (S.emit[key] >= period) { S.emit[key] -= period; n++; } return n; }

function ambience(dt, c, lay) {
  S.cityT += dt;
  FX.updateCars(c, S.cars, dt, (car) => {
    if (S.screen !== "play") return;
    const [px, py] = playerXY(S.play, lay), [cx, cy] = FX.carXY(car, lay);
    if (Math.hypot(px - cx, py - cy) < lay.cell * 2.2 && hash(car.steps + car.seed) < 0.5) sfx.car(clamp((cx - px) / (lay.cell * 3), -1, 1));
  });
  const wx = C.weather(c.night), P = S.P, cell = lay.cell;
  if (wx === "rain") for (let i = every("rain", 1 / 45, dt); i > 0; i--) {
    const q = [Math.floor(Math.random() * c.w), Math.floor(Math.random() * c.h)], [x, y] = cellXY(q, lay, 0.25 + Math.random() * 0.5, 0.25 + Math.random() * 0.5);
    P.add({ x, y, kind: "ring", rgb: "170,190,255", size: 1, grow: cell * 0.35, life: 0.55, a: 0.45, layer: "ground" });
  }
  for (let i = every("steam", 0.28, dt); i > 0; i--) for (const m of S.manholes) {
    const [x, y] = cellXY(m, lay, 0.5 + (Math.random() - 0.5) * 0.15, 0.55);
    P.add({ x, y, vy: -cell * 0.35, vx: (Math.random() - 0.5) * 6, kind: "puff", rgb: "190,200,230", size: cell * 0.12, grow: cell * 0.25, life: 2.6, a: 0.13, fadeIn: 0.5 });
  }
}

function update(dt) {
  S.t += dt; if (S.wipe >= 0) S.wipe += dt;
  const mode = S.screen === "play" ? (S.paused ? "card" : "play") : S.screen === "ending" ? "end" : S.screen;
  const p = S.play, left = p ? C.DEPARTURE - p.minute : 0;
  A.scene({ mode, tension: p && S.screen === "play" ? clamp(1 - left / Math.max(1, p.total)) : 0, weather: S.city && S.screen !== "title" ? C.weather(S.city.night) : "clear", urgent: S.screen === "play" && left <= 3 });
  const live = S.screen === "title" ? null : S.city;
  if (S.screen === "title") { titleCity ||= titleScene(); ambience(dt, titleCity, S.lay); }
  else if (live && !(S.screen === "play" && S.paused) && !S.help) ambience(dt, live, S.lay);
  S.P.update(dt);
  if (S.screen !== "play" || S.paused || S.help) return;
  const c = S.city, lay = S.lay, cell = lay.cell;
  if (p.over) { p.overT += dt; if (p.overT > 1.6) finishNight(p.over === "caught"); return; }
  p.acc += dt;
  while (p.acc >= C.SECONDS_PER_MINUTE) { p.acc -= C.SECONDS_PER_MINUTE; p.minute++; if (C.DEPARTURE - p.minute <= 3) sfx.tick(); }
  if (p.minute >= C.DEPARTURE) { p.over = "missed"; p.overT = 0; sfx.missed(); return; }
  p.wantT -= dt;
  const heldDir = held.length ? DIRS[held.at(-1)] : null;
  if (p.to) { p.k += dt / C.CELL_SECONDS; p.walk += dt; if (p.k >= 1) { p.pos = p.to; p.to = null; p.k = 0; arrive(); } }
  if (!p.to && !p.over) {
    const tryDir = (d) => (d && C.canMove(c, p.pos, [p.pos[0] + d[0], p.pos[1] + d[1]]) ? d : null);
    let d = tryDir(p.wantT > 0 ? p.want : null) || tryDir(heldDir) || tryDir(p.auto);
    if (!d && p.auto) {  // touch: follow the street round a bend, stop at junctions
      const ex = C.exits(c, p.pos).filter(([x, y]) => !(x === p.pos[0] - p.auto[0] && y === p.pos[1] - p.auto[1]));
      if (ex.length === 1) d = p.auto = [ex[0][0] - p.pos[0], ex[0][1] - p.pos[1]]; else p.auto = null;
    }
    if (d) { p.from = p.pos; p.to = [p.pos[0] + d[0], p.pos[1] + d[1]]; p.dir = d; if (p.want === d) p.wantT = 0; p.idle = 0; }
    else p.idle += dt;
  }
  // breath in the cold when standing still
  if (p.idle > 0.5 && every("breath", 1.4, dt)) {
    const [x, y] = playerXY(p, lay);
    S.P.add({ x: x + p.dir[0] * cell * 0.12, y: y - cell * 0.2, vx: p.dir[0] * cell * 0.3, vy: -cell * 0.12, kind: "puff", rgb: "225,230,245", size: cell * 0.05, grow: cell * 0.2, life: 1.3, a: 0.3 });
  }
  if (p.letter === "lost" && every("glint", 0.16, dt)) {
    const [x, y] = cellXY(c.letter, lay);
    S.P.add({ x: x + (Math.random() - 0.5) * cell * 0.5, y: y + (Math.random() - 0.5) * cell * 0.4, vy: -cell * 0.2, kind: "spark", rgb: "255,224,160", size: 1.5 + Math.random() * 2, life: 0.8 });
  }
}

function burst(x, y, n, opts) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (opts.speed || 60) * (0.4 + Math.random()); S.P.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ...opts, ...(opts.each ? opts.each(i) : {}) }); } }

function arrive() {
  const p = S.play, c = S.city, at = (q) => q[0] === p.pos[0] && q[1] === p.pos[1], cell = S.lay.cell, wet = C.weather(c.night) === "rain";
  sfx.step(wet);
  const [x, y] = playerXY(p, S.lay);
  if (wet) burst(x, y + cell * 0.18, 4, { kind: "dot", rgb: "180,200,255", size: 1.2, g: 300, speed: 40, life: 0.35, layer: "ground" });
  else S.P.add({ x, y: y + cell * 0.18, kind: "puff", rgb: "150,160,190", size: cell * 0.04, grow: cell * 0.2, life: 0.5, a: 0.12, layer: "ground" });
  p.trail.push({ x: p.pos[0], y: p.pos[1], t: S.t });
  if (p.trail.length > 40) p.trail.shift();
  if (p.letter === "lost" && at(c.letter)) {
    p.letter = "carried"; sfx.letter(); flash("A letter, posted years ago. Find a red mailbox.");
    burst(x, y, 18, { kind: "spark", rgb: "255,224,160", size: 2.5, speed: cell * 1.6, drag: 3, life: 0.9 });
  }
  if (p.letter === "carried" && at(c.mailbox)) {
    p.letter = "posted"; sfx.post(); flash("Posted. Better late than never.");
    burst(x, y, 22, { kind: "paper", rgb: "243,234,216", size: 2.4, speed: cell * 1.8, drag: 2, g: 40, life: 1.4, each: () => ({ spin: (Math.random() - 0.5) * 12 }) });
    burst(x, y, 16, { kind: "spark", rgb: "255,190,110", size: 3, speed: cell * 2.4, drag: 4, life: 0.8 });
    S.P.add({ x, y, kind: "puff", rgb: "255,200,120", size: cell * 0.3, grow: cell * 3, life: 0.6, a: 0.5 });
  }
  if (at(c.station)) {
    p.over = "caught"; p.overT = 0; sfx.caught();
    burst(x, y, 14, { kind: "puff", rgb: "210,220,240", size: cell * 0.15, grow: cell * 0.6, speed: cell * 0.8, drag: 2, life: 1.8, a: 0.25 });
  }
}

let toast = null;
const flash = (text) => { toast = { text, t: 0 }; };

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function text(s, x, y, { size = 18, font = "Atkinson", weight = 400, color = PAL.cream, align = "left", base = "alphabetic", italic = false } = {}) {
  g.font = `${italic ? "italic " : ""}${weight} ${size}px ${font}, system-ui, sans-serif`;
  g.fillStyle = color; g.textAlign = align; g.textBaseline = base; g.fillText(s, x, y);
}
function wrap(s, width, size, font = "Atkinson", italic = false) {
  g.font = `${italic ? "italic " : ""}400 ${size}px ${font}, system-ui, sans-serif`;
  const out = []; let line = "";
  for (const w of s.split(" ")) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > width && line) { out.push(line); line = w; } else line = t; }
  return line ? [...out, line] : out;
}

// split-flap board: scrambles in, then flips each changed character over its hinge
const boards = {};
function flaps(id, str, x, y, cw, ch, t, { color = PAL.amber, delay = 0, seed = 1, scramble = true } = {}) {
  const glyphs = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:·";
  const b = boards[id] ||= { chars: [], at: [] };
  b.str = str;
  const glyph = (c, px, clipTop, sy = 1) => {
    if (c === " ") return;
    g.save(); g.beginPath(); g.rect(px, clipTop ? y : y + ch / 2, cw, ch / 2); g.clip();
    g.translate(px + cw / 2, y + ch / 2); g.scale(1, sy);
    text(c, 0, 1, { size: ch * 0.72, font: "Bricolage", weight: 800, color, align: "center", base: "middle" });
    g.restore();
  };
  for (let i = 0; i < str.length; i++) {
    const px = x + i * (cw + 4);
    const grd = g.createLinearGradient(0, y, 0, y + ch);
    grd.addColorStop(0, "#1a1e2c"); grd.addColorStop(0.5, "#11141f"); grd.addColorStop(0.5, "#0d1019"); grd.addColorStop(1, "#151927");
    rr(px, y, cw, ch, 5); g.fillStyle = grd; g.fill();
    let c = str[i];
    const settle = delay + i * 0.06 + hash(i + seed * 31) * 0.5;
    if (scramble && t < settle) c = glyphs[Math.floor((t * 22 + i * 7 + seed) % glyphs.length)];
    if (b.chars[i] !== c) { b.prev = b.prev || []; b.prev[i] = b.chars[i] ?? " "; b.chars[i] = c; b.at[i] = performance.now(); }
    const f = clamp((performance.now() - (b.at[i] || 0)) / 140);
    if (f >= 1) { glyph(c, px, true); glyph(c, px, false); }
    else {  // top half of the old char folds down, then the new bottom half unfolds
      const old = b.prev?.[i] ?? " ";
      glyph(c, px, true); glyph(old, px, false);
      if (f < 0.5) glyph(old, px, true, 1 - f * 2); else glyph(c, px, false, (f - 0.5) * 2);
      g.fillStyle = `rgba(0,0,0,${0.35 * (1 - Math.abs(f - 0.5) * 2)})`; g.fillRect(px, y, cw, ch);
    }
    g.fillStyle = "#05070d"; g.fillRect(px, y + ch / 2 - 1, cw, 2);
    g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(px + 2, y + 1, cw - 4, 1);
  }
  return x + str.length * (cw + 4);
}

// ---------- city ----------
const lampOn = (i) => clamp((S.cityT * 1.5 - hash(i * 7 + 3) * 1.2) * 5);

function drawCity(c, lay, time, p) {
  const { cell, ox, oy } = lay, sw = cell * 0.5, pad = (cell - sw) / 2;
  g.fillStyle = PAL.night; g.fillRect(0, 0, W, H);
  rr(ox - 12, oy - 12, c.w * cell + 24, c.h * cell + 24, 14); g.fillStyle = PAL.block; g.fill();
  FX.drawRoofs(g, c, lay, time, (seed) => lampOn(seed % 1000));
  // streets: asphalt with curbs
  for (const [col, inset] of [["#3a4266", -1.5], [PAL.street, 0]]) {
    g.fillStyle = col;
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
      const px = ox + x * cell + pad + inset, py = oy + y * cell + pad + inset, s = sw - inset * 2;
      g.fillRect(px, py, s, s);
      if (C.canMove(c, [x, y], [x + 1, y])) g.fillRect(px + s - 1, py, cell - s + 2, s);
      if (C.canMove(c, [x, y], [x, y + 1])) g.fillRect(px, py + s - 1, s, cell - s + 2);
    }
  }
  // zebra crossings where three or four streets meet, centre-line dashes elsewhere
  g.strokeStyle = "rgba(255,214,140,.12)"; g.lineWidth = 1.5; g.setLineDash([cell * 0.12, cell * 0.12]);
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const [cx, cy] = cellXY([x, y], lay);
    if (C.canMove(c, [x, y], [x + 1, y])) { g.beginPath(); g.moveTo(cx + sw * 0.4, cy); g.lineTo(cx + cell - sw * 0.4, cy); g.stroke(); }
    if (C.canMove(c, [x, y], [x, y + 1])) { g.beginPath(); g.moveTo(cx, cy + sw * 0.4); g.lineTo(cx, cy + cell - sw * 0.4); g.stroke(); }
  }
  g.setLineDash([]);
  g.fillStyle = "rgba(230,230,240,.10)";
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (C.exits(c, [x, y]).length < 3) continue;
    const [cx, cy] = cellXY([x, y], lay);
    for (let k = -2; k <= 2; k++) g.fillRect(cx - sw / 2 + 2, cy + k * sw * 0.16 - 1, sw * 0.16, sw * 0.08);
  }
  // manhole covers
  for (const m of S.manholes) { const [x, y] = cellXY(m, lay, 0.5, 0.55); g.fillStyle = "#1f2540"; g.beginPath(); g.arc(x, y, cell * 0.08, 0, 7); g.fill(); g.strokeStyle = "rgba(255,255,255,.08)"; g.stroke(); }
  // puddle reflections of the lamps in the rain
  if (C.weather(c.night) === "rain") c.lamps.forEach(([x, y], i) => {
    const [lx, ly] = cellXY([x, y], lay, 0.3, 0.3), on = lampOn(i), gr = g.createLinearGradient(0, ly, 0, ly + cell * 0.6);
    gr.addColorStop(0, `rgba(255,200,120,${0.22 * on})`); gr.addColorStop(1, "rgba(255,200,120,0)");
    g.fillStyle = gr; g.fillRect(lx - 2 + Math.sin(time * 6 + i) * 0.8, ly + 4, 4, cell * 0.6);
  });
  S.P.draw(g, "ground");
  // footprints that fade
  if (p) for (const f of p.trail) {
    const a = Math.max(0, 1 - (time - f.t) / 6); if (a <= 0) continue;
    const [fx, fy] = cellXY([f.x, f.y], lay);
    g.fillStyle = `rgba(243,234,216,${0.12 * a})`; g.beginPath(); g.arc(fx, fy, cell * 0.06, 0, 7); g.fill();
  }
  // cars: body, tail lights
  for (const car of S.cars) {
    const [x, y] = FX.carXY(car, lay), ang = Math.atan2(car.dir[1], car.dir[0]);
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = ["#2c3a6a", "#5a2a3a", "#2f4a44"][car.hue]; rr(-cell * 0.16, -cell * 0.08, cell * 0.32, cell * 0.16, 3); g.fill();
    g.fillStyle = "rgba(160,190,255,.25)"; g.fillRect(cell * 0.02, -cell * 0.06, cell * 0.07, cell * 0.12);
    g.fillStyle = "#ff3b3b"; g.fillRect(-cell * 0.16, -cell * 0.07, 2, 3); g.fillRect(-cell * 0.16, cell * 0.07 - 3, 2, 3);
    g.restore();
  }
  // lamps
  c.lamps.forEach(([x, y], i) => {
    const [cx, cy] = cellXY([x, y], lay, 0.3, 0.3), on = lampOn(i);
    g.fillStyle = "#4a5172"; g.fillRect(cx - 1, cy, 2, cell * 0.2);
    g.fillStyle = on > 0.5 ? PAL.amberSoft : "#545a72"; g.beginPath(); g.arc(cx, cy, Math.max(2, cell * 0.06), 0, 7); g.fill();
  });
  // station: canopy, departure sign, platform and a waiting train
  const [sx, sy] = cellXY(c.station, lay, 0, 0);
  g.fillStyle = "#273056"; rr(sx + 2, sy + 2, cell - 4, cell - 4, 6); g.fill();
  g.strokeStyle = "rgba(95,211,198,.5)"; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = PAL.teal; rr(sx + cell * 0.16, sy + cell * 0.16, cell * 0.68, cell * 0.26, 3); g.fill();
  text("23:59", sx + cell / 2, sy + cell * 0.3, { size: Math.max(8, cell * 0.17), font: "Bricolage", weight: 800, color: PAL.ink, align: "center", base: "middle" });
  g.fillStyle = "#c9d2e6"; rr(sx + cell * 0.1, sy + cell * 0.56, cell * 0.8, cell * 0.24, 4); g.fill();
  for (let i = 0; i < 4; i++) { g.fillStyle = hash(i + Math.floor(time * 1.5)) > 0.15 ? PAL.amberSoft : "#8a7a5c"; g.fillRect(sx + cell * (0.15 + i * 0.18), sy + cell * 0.6, cell * 0.11, cell * 0.1); }
  // letter and mailbox
  if (!p || p.letter === "lost") {
    const [lx, ly0] = cellXY(c.letter, lay), ly = ly0 + Math.sin(time * 3) * 2;
    g.save(); g.translate(lx, ly); g.rotate(-0.15 + Math.sin(time * 1.7) * 0.05);
    g.fillStyle = PAL.cream; g.fillRect(-cell * 0.17, -cell * 0.11, cell * 0.34, cell * 0.22);
    g.strokeStyle = "#b9a98a"; g.lineWidth = 1; g.beginPath(); g.moveTo(-cell * 0.17, -cell * 0.11); g.lineTo(0, cell * 0.02); g.lineTo(cell * 0.17, -cell * 0.11); g.stroke();
    g.fillStyle = PAL.red; g.fillRect(cell * 0.08, -cell * 0.09, cell * 0.06, cell * 0.06);
    g.restore();
  }
  const [mx, my] = cellXY(c.mailbox, lay);
  g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(mx, my + cell * 0.16, cell * 0.14, cell * 0.05, 0, 0, 7); g.fill();
  g.fillStyle = PAL.red; rr(mx - cell * 0.12, my - cell * 0.2, cell * 0.24, cell * 0.34, cell * 0.1); g.fill();
  g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(mx - cell * 0.09, my - cell * 0.17, cell * 0.04, cell * 0.24);
  g.fillStyle = "#2a0d0b"; g.fillRect(mx - cell * 0.08, my - cell * 0.1, cell * 0.16, cell * 0.035);
  if (p && p.letter === "posted") { g.fillStyle = PAL.amberSoft; g.beginPath(); g.arc(mx, my - cell * 0.28, cell * 0.05, 0, 7); g.fill(); }
  else if (p && p.letter === "carried") {  // a pulsing ring calls you to the mailbox
    const k = (time * 0.8) % 1; g.strokeStyle = `rgba(255,90,79,${0.6 * (1 - k)})`; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, cell * (0.2 + k * 0.5), 0, 7); g.stroke();
  }
}

function playerXY(p, lay) {
  const { cell, ox, oy } = lay, a = p.to ? p.from : p.pos, b = p.to || p.pos, k = p.to ? p.k : 0;
  return [ox + (a[0] + (b[0] - a[0]) * k) * cell + cell / 2, oy + (a[1] + (b[1] - a[1]) * k) * cell + cell / 2];
}

function drawPlayer(p, lay, time) {
  const [x, y] = playerXY(p, lay), cell = lay.cell, s = cell * 0.2, moving = !!p.to;
  const ph = p.walk * 22, bob = moving ? Math.abs(Math.sin(ph)) * s * 0.18 : Math.sin(time * 2) * s * 0.04, sway = moving ? Math.sin(ph) * 0.12 : 0;
  g.fillStyle = "rgba(0,0,0,.4)"; g.beginPath(); g.ellipse(x, y + s * 1.15, s * 0.9, s * 0.32, 0, 0, 7); g.fill();
  // legs
  g.strokeStyle = "#20243a"; g.lineWidth = Math.max(2, s * 0.28); g.lineCap = "round";
  const stride = moving ? Math.sin(ph) * s * 0.45 : 0;
  g.beginPath(); g.moveTo(x - s * 0.25, y + s * 0.6); g.lineTo(x - s * 0.25 + stride * p.dir[0], y + s * 1.05 + stride * p.dir[1] * 0.5);
  g.moveTo(x + s * 0.25, y + s * 0.6); g.lineTo(x + s * 0.25 - stride * p.dir[0], y + s * 1.05 - stride * p.dir[1] * 0.5); g.stroke();
  g.save(); g.translate(x, y - bob); g.rotate(sway * 0.4);
  const coat = g.createLinearGradient(-s, 0, s, 0); coat.addColorStop(0, "#a8432f"); coat.addColorStop(1, "#d8644a");
  g.fillStyle = coat; rr(-s * 0.72, -s * 0.42, s * 1.44, s * 1.4, s * 0.5); g.fill();
  g.fillStyle = "#e9b949"; g.fillRect(-s * 0.72, -s * 0.18, s * 1.44, s * 0.18);                                          // scarf
  g.fillStyle = "#e8c9a0"; g.beginPath(); g.arc(0, -s * 0.8, s * 0.46, 0, 7); g.fill();                                    // head
  g.fillStyle = "#2b2f45"; g.beginPath(); g.arc(0, -s * 0.92, s * 0.5, Math.PI, 0); g.fill(); g.fillRect(-s * 0.62, -s * 0.95, s * 1.24, s * 0.12);  // hat
  if (p.letter === "carried") { g.fillStyle = PAL.cream; g.fillRect(s * 0.45, -s * 0.05, s * 0.72, s * 0.5); g.fillStyle = PAL.red; g.fillRect(s * 0.9, 0, s * 0.14, s * 0.14); }
  g.restore();
}

// line of sight for lights: a light only falls on its own street cell and the straight street runs open from it,
// never through a building (owner playtest 2026-12-05). Cached per city and layout.
function sight(c, lay, q, r) {
  const key = `${q}|${r}|${lay.cell}|${lay.ox}|${lay.oy}`, cache = c.sight || (c.sight = new Map());
  if (cache.has(key)) return cache.get(key);
  const { cell, ox, oy } = lay, sw = cell * 0.5, pad = (cell - sw) / 2, e = 1.5, P = new Path2D();
  P.rect(ox + q[0] * cell + pad - e, oy + q[1] * cell + pad - e, sw + 2 * e, sw + 2 * e);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let a = q;
    for (let k = 0; k < r; k++) {
      const b = [a[0] + dx, a[1] + dy];
      if (!C.canMove(c, a, b)) break;
      const x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]);
      if (dx) P.rect(ox + x0 * cell + pad - e, oy + a[1] * cell + pad - e, cell + sw + 2 * e, sw + 2 * e);
      else P.rect(ox + a[0] * cell + pad - e, oy + y0 * cell + pad - e, sw + 2 * e, cell + sw + 2 * e);
      a = b;
    }
  }
  cache.set(key, P);
  return P;
}
function clipped(ctx, path, draw) { ctx.save(); ctx.clip(path); draw(); ctx.restore(); }
function carSight(c, lay, car) {
  const P = new Path2D(); P.addPath(sight(c, lay, car.at, 2)); if (car.to) P.addPath(sight(c, lay, car.to, 2)); return P;
}
function neonSight(c, lay, n) {  // a sign on a block corner lights the street cells touching that corner
  const P = new Path2D();
  for (const q of [[n.x - 1, n.y - 1], [n.x, n.y - 1], [n.x - 1, n.y], [n.x, n.y]]) if (q[0] >= 0 && q[1] >= 0 && q[0] < c.w && q[1] < c.h) P.addPath(sight(c, lay, q, 0));
  return P;
}

function lights(c, lay, time, p) {
  const { cell } = lay, night = c.night, wx = C.weather(night);
  const base = (p ? { clear: 0.84, rain: 0.88, fog: 0.91 } : { clear: 0.74, rain: 0.8, fog: 0.84 })[wx];
  dg.globalCompositeOperation = "source-over";
  dg.clearRect(0, 0, W, H);
  dg.fillStyle = `rgba(3,5,14,${base})`; dg.fillRect(0, HUD, W, H - HUD);
  dg.globalCompositeOperation = "destination-out";
  const hole = (x, y, r, a = 1) => {
    if (a <= 0.01) return;
    const gr = dg.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.6, `rgba(0,0,0,${a * 0.6})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    dg.fillStyle = gr; dg.beginPath(); dg.arc(x, y, r, 0, 7); dg.fill();
  };
  c.lamps.forEach(([x, y], i) => { const [lx, ly] = cellXY([x, y], lay, 0.3, 0.3); clipped(dg, sight(c, lay, [x, y], 1), () => hole(lx, ly, cell * 1.3, (0.75 + Math.sin(time * 2 + x) * 0.05) * lampOn(i))); });
  for (const n of S.neon) { const [nx, ny] = [lay.ox + n.x * cell - cell * 0.25, lay.oy + n.y * cell - cell * 0.25]; clipped(dg, neonSight(c, lay, n), () => hole(nx, ny, cell * 0.8, 0.5 * lampOn(n.seed))); }
  for (const car of S.cars) {  // headlight cones, only down the car's own street
    const [x, y] = FX.carXY(car, lay);
    clipped(dg, carSight(c, lay, car), () => hole(x + car.dir[0] * cell * 0.45, y + car.dir[1] * cell * 0.45, cell * 0.55, 0.7));
  }
  const [sx, sy] = cellXY(c.station, lay);
  clipped(dg, sight(c, lay, c.station, 2), () => hole(sx, sy, cell * 1.8, 0.95));
  hole(sx, sy, cell * 0.6, 0.9);  // the station building itself stays visible as the beacon
  const [mx, my] = cellXY(c.mailbox, lay); hole(mx, my, cell * 0.6, 0.5);
  if (!p || p.letter === "lost") { const [lx, ly] = cellXY(c.letter, lay); hole(lx, ly, cell * 0.55, 0.5 + Math.sin(time * 3) * 0.15); }
  if (p) { const [x, y] = playerXY(p, lay); hole(x, y, cell * C.lightRadius(night) * (0.97 + Math.sin(time * 9) * 0.02), 1); }
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(dark, 0, 0); g.restore();
  // additive glows: lamps, headlights, neon, player
  g.globalCompositeOperation = "lighter";
  const glow = (x, y, r, rgb, a) => { if (a <= 0.01) return; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  c.lamps.forEach(([x, y], i) => { const [lx, ly] = cellXY([x, y], lay, 0.3, 0.3); clipped(g, sight(c, lay, [x, y], 1), () => glow(lx, ly, cell, "255,170,70", 0.17 * lampOn(i))); glow(lx, ly, cell * 0.18, "255,230,180", 0.5 * lampOn(i)); });
  for (const car of S.cars) {
    const [x, y] = FX.carXY(car, lay), ang = Math.atan2(car.dir[1], car.dir[0]);
    g.save(); g.clip(carSight(c, lay, car)); g.translate(x, y); g.rotate(ang);
    const gr = g.createLinearGradient(cell * 0.16, 0, cell * 1.1, 0); gr.addColorStop(0, "rgba(255,245,210,.32)"); gr.addColorStop(1, "rgba(255,245,210,0)");
    g.fillStyle = gr; g.beginPath(); g.moveTo(cell * 0.15, -cell * 0.06); g.lineTo(cell * 1.1, -cell * 0.24); g.lineTo(cell * 1.1, cell * 0.24); g.lineTo(cell * 0.15, cell * 0.06); g.fill();
    g.restore();
  }
  const [cx2, cy2] = cellXY(c.station, lay);
  clipped(g, sight(c, lay, c.station, 2), () => glow(cx2, cy2, cell * 1.4, "95,211,198", 0.16 + Math.sin(time * 2) * 0.03));
  glow(cx2, cy2, cell * 0.5, "95,211,198", 0.2);
  if (p) { const [x, y] = playerXY(p, lay); glow(x, y, cell * C.lightRadius(night) * 0.8, "255,200,130", 0.16); }
  g.globalCompositeOperation = "source-over";
  FX.drawNeon(g, S.neon, lay, time, lampOn(7), (n) => neonSight(c, lay, n));
  FX.drawMoths(g, c, lay, time, lampOn(3));
  S.P.draw(g, "top");
  if (wx === "rain") {
    g.strokeStyle = "rgba(170,190,255,.25)"; g.lineWidth = 1; g.beginPath();
    for (let i = 0; i < 170; i++) {
      const z = 0.6 + hash(i) * 0.8, x = (hash(i * 3) * W + time * 70 * z) % W, y = HUD + ((hash(i * 7) * (H - HUD) + time * 640 * z) % (H - HUD));
      g.moveTo(x, y); g.lineTo(x - 3 * z, y + 12 * z);
    }
    g.stroke();
  }
  if (wx === "fog") for (let i = 0; i < 9; i++) {
    const x = ((hash(i * 11) * W * 1.4 + time * (10 + i * 3)) % (W * 1.4)) - W * 0.2, y = HUD + hash(i * 5) * (H - HUD), r = 160 + hash(i) * 120;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(150,160,190,.11)"); gr.addColorStop(1, "rgba(150,160,190,0)"); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}

function hud(p) {
  const hg = g.createLinearGradient(0, 0, 0, HUD); hg.addColorStop(0, "#0e1222"); hg.addColorStop(1, "#090c18");
  g.fillStyle = hg; g.fillRect(0, 0, W, HUD);
  const left = C.DEPARTURE - p.minute, urgent = left <= 3, frac = clamp(left / Math.max(1, p.total));
  // time-left rail under the HUD
  g.fillStyle = "#1c2238"; g.fillRect(0, HUD - 3, W, 3);
  const rail = g.createLinearGradient(0, 0, W, 0); rail.addColorStop(0, PAL.red); rail.addColorStop(0.35, PAL.amber); rail.addColorStop(1, PAL.teal);
  g.fillStyle = rail; g.fillRect(0, HUD - 3, W * frac, 3);
  text(C.DAYS[S.run.night - 1].toUpperCase(), 20, 33, { size: 20, font: "Bricolage", weight: 800, color: PAL.dim });
  text(`NIGHT ${S.run.night} / 7`, 20, 48, { size: 11, weight: 700, color: "#5b6488" });
  const blink = urgent && Math.floor(S.t * 4) % 2;
  flaps("clock", C.clock(p.minute), W / 2 - 112, 8, 26, 38, 9, { color: blink ? "#ff8a80" : urgent ? PAL.red : PAL.amber, scramble: false });
  text("DEP", W / 2 + 46, 24, { size: 11, weight: 700, color: "#5b6488" });
  text("23:59", W / 2 + 46, 43, { size: 20, font: "Bricolage", weight: 800, color: PAL.teal });
  const lt = { lost: "letter: somewhere out there", carried: "letter in hand: find a red mailbox", posted: "letter delivered" }[p.letter];
  text(lt, W - 20, 32, { size: 15, weight: 700, color: p.letter === "posted" ? PAL.teal : p.letter === "carried" ? PAL.amberSoft : PAL.dim, align: "right" });
  text(`${A.on ? "sound on" : "muted"} · M   pause · P`, W - 20, 48, { size: 11, color: "#5b6488", align: "right" });
}

// ---------- screens ----------
function button(label, x, y, w, h, go, { hot = false, menu } = {}) {
  S.buttons.push({ x, y, w, h, go, menu });
  if (hot) { g.save(); g.shadowColor = "rgba(255,182,72,.55)"; g.shadowBlur = 18; }
  rr(x, y, w, h, 8);
  if (hot) { const bg = g.createLinearGradient(0, y, 0, y + h); bg.addColorStop(0, "#ffc56a"); bg.addColorStop(1, "#f29f2c"); g.fillStyle = bg; } else g.fillStyle = "rgba(20,26,46,.92)";
  g.fill(); if (hot) g.restore();
  g.strokeStyle = hot ? PAL.amberSoft : "#2c3557"; g.lineWidth = 1.5; rr(x, y, w, h, 8); g.stroke();
  text(label, x + w / 2, y + h / 2 + 1, { size: 19, weight: 700, color: hot ? PAL.ink : PAL.cream, align: "center", base: "middle" });
}

let titleCity = null;
function titleScene() { const c = C.city(3, 1977); dress(c); S.cityT = 3; return c; }

function title() {
  const c = titleCity ||= titleScene();
  drawCity(c, S.lay, S.t, null); lights(c, S.lay, S.t, null);
  const veil = g.createLinearGradient(0, 0, 0, H); veil.addColorStop(0, "rgba(5,7,15,.75)"); veil.addColorStop(0.55, "rgba(5,7,15,.45)"); veil.addColorStop(1, "rgba(5,7,15,.7)");
  g.fillStyle = veil; g.fillRect(0, 0, W, H);
  // departure board with hanging rods
  const bx = 150, by = 52, bw = 660, bh = 238;
  g.fillStyle = "#30364f"; g.fillRect(bx + 120, 0, 4, by); g.fillRect(bx + bw - 124, 0, 4, by);
  g.save(); g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 30; g.shadowOffsetY = 10;
  rr(bx, by, bw, bh, 14); g.fillStyle = "#0b0d16"; g.fill(); g.restore();
  g.strokeStyle = "#262c44"; g.lineWidth = 3; rr(bx, by, bw, bh, 14); g.stroke();
  for (let i = 0; i < 9; i++) { g.fillStyle = "#1a1f31"; g.beginPath(); g.arc(bx + 20 + i * ((bw - 40) / 8), by + bh - 12, 2, 0, 7); g.fill(); }
  text("DEPARTURES", bx + 26, by + 34, { size: 13, weight: 700, color: "#6a7397" });
  const blinkDot = Math.floor(S.t * 1.5) % 2 ? PAL.teal : "#244a48";
  g.fillStyle = blinkDot; g.beginPath(); g.arc(bx + bw - 120, by + 30, 4, 0, 7); g.fill();
  text("PLATFORM 7", bx + bw - 26, by + 34, { size: 13, weight: 700, color: "#6a7397", align: "right" });
  if (S.t < 1.6 && Math.floor(S.t * 18) !== Math.floor((S.t - 1 / 60) * 18)) sfx.flap();
  const big = 9 * 62 - 4, small = 20 * 28 - 4;
  flaps("t1", "LATE LINE", bx + (bw - big) / 2, by + 52, 58, 84, S.t, { seed: 3 });
  const sx = bx + (bw - small) / 2;
  flaps("t2", "23:59", sx, by + 160, 24, 40, S.t, { color: PAL.teal, delay: 0.5, seed: 5 });
  flaps("t3", "LAST DEPARTURE", sx + 6 * 28, by + 160, 24, 40, S.t, { color: PAL.cream, delay: 0.7, seed: 7 });
  // board glow
  g.save(); g.globalCompositeOperation = "lighter";
  const bg = g.createRadialGradient(W / 2, by + 95, 0, W / 2, by + 95, 330); bg.addColorStop(0, "rgba(255,170,60,.07)"); bg.addColorStop(1, "rgba(255,170,60,0)");
  g.fillStyle = bg; g.fillRect(bx - 40, by - 40, bw + 80, bh + 80); g.restore();
  text("Seven nights. One last train. Letters that arrived years late.", W / 2, by + bh + 36, { size: 18, color: "#c9cde0", align: "center" });
  if (COVER) return;  // store cover: board and tagline only
  const items = menuItems();
  S.menu = Math.min(S.menu, items.length - 1);
  items.forEach((it, i) => button(it.label, W / 2 - 150, 346 + i * 52, 300, 42, () => choose(it.id), { hot: i === S.menu, menu: i }));
  text("Arrows / WASD or swipe  ·  Enter to choose", W / 2, H - 20, { size: 13, color: "#6a7397", align: "center" });
  text("tinkerloom", W - 18, H - 20, { size: 13, weight: 700, color: "#6a7397", align: "right" });
}

function help() {
  g.fillStyle = "rgba(4,6,12,.86)"; g.fillRect(0, 0, W, H);
  g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 30; rr(170, 64, 620, 462, 16); g.fillStyle = PAL.cream; g.fill(); g.restore();
  text("How to play", 210, 116, { size: 30, font: "Bricolage", weight: 800, color: PAL.ink });
  const lines = [
    "You leave work late. The last train leaves at 23:59. Run.",
    "Walk with the arrow keys or WASD; hold to keep walking. On a phone, swipe: you follow the street until the next corner.",
    "The station glows in the far corner. Every second is a minute on the clock.",
    "Somewhere lies a letter posted years ago. Pick it up and drop it in a red mailbox, and you get to read it. It costs time.",
    "Catch the train and up to 5 spare minutes carry over to tomorrow. Miss it and tomorrow starts 5 minutes late.",
    "Rain from Thursday, fog at the weekend. P pauses, M mutes. Headphones recommended.",
  ];
  let y = 154;
  for (const l of lines) { for (const w of wrap(l, 540, 17)) { text(w, 210, y, { size: 17, color: PAL.ink }); y += 25; } y += 4; }
  S.buttons.push({ x: 0, y: 0, w: W, h: H, go: () => { S.help = false; } });
  text("Enter or click to close", W / 2, 504, { size: 14, weight: 700, color: "#7a6f5a", align: "center" });
}

function card() {
  const c = S.city;
  drawCity(c, S.lay, S.t, null); lights(c, S.lay, S.t, null);
  g.fillStyle = "rgba(5,7,15,.55)"; g.fillRect(0, 0, W, H);
  const n = S.run.night, leave = C.leaveMinute(S.run, c), rise = (1 - clamp(S.t * 3)) * 30;
  g.save(); g.translate(0, rise); g.globalAlpha = clamp(S.t * 3);
  g.save(); g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 30; rr(230, 146, 500, 290, 16); g.fillStyle = "#0b0d16"; g.fill(); g.restore();
  g.strokeStyle = "#262c44"; g.lineWidth = 2; rr(230, 146, 500, 290, 16); g.stroke();
  text(`NIGHT ${n} OF 7`, W / 2, 186, { size: 13, weight: 700, color: "#6a7397", align: "center" });
  const day = C.DAYS[n - 1].toUpperCase();
  flaps(`day${n}`, day, W / 2 - (day.length * 34 - 4) / 2, 202, 30, 46, S.t * 1.4, { seed: n });
  text(`You leave at ${C.clock(leave)}. The train leaves at 23:59.`, W / 2, 296, { size: 18, color: PAL.cream, align: "center" });
  const extra = S.run.late ? "Yesterday's missed train: you start 5 minutes late." : S.run.banked ? `${S.run.banked} spare minute${S.run.banked > 1 ? "s" : ""} from yesterday.` : "Find the letter if you dare the detour.";
  text(extra, W / 2, 324, { size: 15, color: S.run.late ? "#ff9c94" : S.run.banked ? PAL.teal : PAL.dim, align: "center" });
  const wx = C.weather(n);
  if (wx !== "clear") text(wx === "rain" ? "It is raining. You see less." : "Fog tonight. Keep close to the lamps.", W / 2, 350, { size: 15, color: PAL.dim, align: "center" });
  g.restore();
  button("Go", W / 2 - 80, 376, 160, 42, confirm, { hot: true });
}

function endCard() {
  const c = S.city, e = S.end;
  drawCity(c, S.lay, S.t, S.play); lights(c, S.lay, S.t, S.play);
  g.fillStyle = "rgba(5,7,15,.7)"; g.fillRect(0, 0, W, H);
  const top = e.delivered ? 56 : 140, pop = 1 + (1 - clamp(S.t * 4)) * 0.2;
  g.save(); g.translate(W / 2, top + 30); g.scale(pop, pop);
  if (e.caught) { g.shadowColor = "rgba(95,211,198,.6)"; g.shadowBlur = 24; }
  text(e.caught ? "Caught the 23:59" : "Missed it", 0, 10, { size: 42, font: "Bricolage", weight: 800, color: e.caught ? PAL.teal : PAL.red, align: "center" });
  g.restore();
  text(e.caught ? (e.spare ? `${e.spare} minute${e.spare > 1 ? "s" : ""} to spare${e.spare > C.MAX_BANK ? `, ${C.MAX_BANK} carry over to tomorrow` : ", carried over to tomorrow"}.` : "Doors closing. Just made it.")
    : "The train pulls out without you. The night bus takes you home; tomorrow starts 5 minutes late.", W / 2, top + 76, { size: 17, color: PAL.cream, align: "center" });
  // the train: waits with you aboard, or leaves without you
  const tx = e.caught ? W / 2 - 165 + Math.max(0, S.t - 1.2) ** 2 * 160 : W / 2 - 165 + S.t ** 2 * 120;
  g.save(); g.beginPath(); g.rect(60, top + 92, W - 120, 52); g.clip();
  g.fillStyle = "#1a2040"; g.fillRect(60, top + 136, W - 120, 3);
  for (let k = 0; k < 3; k++) {
    const cx = tx + k * 112;
    const body = g.createLinearGradient(0, top + 100, 0, top + 134); body.addColorStop(0, "#dfe6f4"); body.addColorStop(1, "#9aa6c2");
    rr(cx, top + 100, 106, 34, 7); g.fillStyle = body; g.fill();
    g.fillStyle = "#c8553d"; g.fillRect(cx, top + 126, 106, 3);
    for (let w = 0; w < 4; w++) { g.fillStyle = e.caught && k === 2 && w === 3 ? "#c8553d" : PAL.amberSoft; g.fillRect(cx + 10 + w * 23, top + 106, 16, 13); }
  }
  g.restore();
  let y = top + 160;
  if (e.delivered) {
    const lines = wrap(C.LETTERS[e.night - 1], 480, 19, "Atkinson", true), ch = 92 + lines.length * 28, reveal = clamp((S.t - 0.4) * 2);
    g.save(); g.globalAlpha = reveal; g.translate(W / 2, y + ch / 2); g.rotate((1 - reveal) * -0.05 - 0.008); g.translate(-W / 2, -(y + ch / 2));
    g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 22; g.shadowOffsetY = 8; rr(210, y, 540, ch, 6); g.fillStyle = PAL.cream; g.fill(); g.restore();
    g.strokeStyle = "rgba(138,122,92,.18)"; g.lineWidth = 1;
    for (let k = 0; k < lines.length; k++) { g.beginPath(); g.moveTo(240, y + 72 + k * 28); g.lineTo(720, y + 72 + k * 28); g.stroke(); }
    text(`Letter ${e.night} of 7, posted years ago`, 240, y + 34, { size: 13, weight: 700, color: "#8a7a5c" });
    g.fillStyle = "#d9cdb4"; g.fillRect(676, y + 16, 50, 36); g.fillStyle = PAL.red; g.fillRect(682, y + 22, 38, 24);  // stamp
    let ly = y + 66;
    for (const l of lines) { text(l, 240, ly, { size: 19, color: PAL.ink, italic: true }); ly += 28; }
    text("— M.", 720, y + ch - 18, { size: 16, color: "#8a7a5c", align: "right", italic: true });
    g.restore();
    y += ch + 16;
  } else {
    text("The letter stayed where it was.", W / 2, y + 10, { size: 15, color: PAL.dim, align: "center", italic: true });
    y += 40;
  }
  button(S.run.night > 7 ? "The end of the week" : `On to ${C.DAYS[S.run.night - 1]}`, W / 2 - 140, Math.min(y + 8, H - 62), 280, 42, confirm, { hot: true });
}

function endingScreen() {
  const e = C.ending(S.run);
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0c1024"); bg.addColorStop(1, "#05070f");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + 0.5 * hash(i) * (0.6 + 0.4 * Math.sin(S.t * 2 + i))})`; g.fillRect(hash(i * 3) * W, hash(i * 5) * 140, 1.5, 1.5); }
  text("Sunday, 23:59", W / 2, 66, { size: 34, font: "Bricolage", weight: 800, color: PAL.amber, align: "center" });
  let y = 100;
  for (const l of wrap(e.text, 700, 18)) { text(l, W / 2, y, { size: 18, color: PAL.cream, align: "center" }); y += 26; }
  y += 12;
  for (let i = 0; i < 7; i++) {
    const got = S.run.delivered[i], x = 70 + (i % 4) * 210, yy = y + Math.floor(i / 4) * 170, show = clamp((S.t - 0.3 - i * 0.15) * 3);
    g.save(); g.globalAlpha = show; g.translate(0, (1 - show) * 16);
    rr(x, yy, 196, 156, 6); g.fillStyle = got ? PAL.cream : "#141a2e"; g.fill();
    text(C.DAYS[i], x + 14, yy + 24, { size: 12, weight: 700, color: got ? "#8a7a5c" : "#4c5578" });
    text(S.run.caught[i] ? "train caught" : "train missed", x + 182, yy + 24, { size: 11, color: got ? "#8a7a5c" : "#4c5578", align: "right" });
    if (got) { let ly = yy + 46; for (const l of wrap(C.LETTERS[i], 170, 12.5, "Atkinson", true).slice(0, 7)) { text(l, x + 14, ly, { size: 12.5, color: PAL.ink, italic: true }); ly += 15.5; } }
    else text("still in the post", x + 98, yy + 86, { size: 13, color: "#4c5578", align: "center", italic: true });
    g.restore();
  }
  const x8 = 70 + 3 * 210, y8 = y + 170;
  text(`${e.caught} of 7 trains caught`, x8 + 98, y8 + 40, { size: 15, weight: 700, color: PAL.teal, align: "center" });
  text(`${e.delivered} of 7 letters home`, x8 + 98, y8 + 64, { size: 15, weight: 700, color: PAL.amberSoft, align: "center" });
  if (S.t > 1) button("Back to the platform", x8, y8 + 96, 196, 42, confirm, { hot: true });
}

function pauseScreen() {
  g.fillStyle = "rgba(4,6,12,.72)"; g.fillRect(0, 0, W, H);
  text("Paused", W / 2, H / 2 - 10, { size: 40, font: "Bricolage", weight: 800, color: PAL.cream, align: "center" });
  text("P or click to walk on", W / 2, H / 2 + 26, { size: 16, color: PAL.dim, align: "center" });
  S.buttons.push({ x: 0, y: 0, w: W, h: H, go: () => { S.paused = false; } });
}

// split-flap wipe between screens
function wipe() {
  if (S.wipe < 0 || S.wipe > 0.7) return;
  const cols = 16, cw = W / cols;
  for (let i = 0; i < cols; i++) {
    const k = clamp((S.wipe - i * 0.02) / 0.4), h = H * (1 - k);
    if (h <= 0) continue;
    g.fillStyle = "#0a0c14"; g.fillRect(i * cw, 0, cw + 1, h);
    g.fillStyle = "#05070d"; g.fillRect(i * cw, h - 2, cw + 1, 2);
  }
}

function draw() {
  S.buttons = [];
  if (S.screen === "title") title();
  else if (S.screen === "card") card();
  else if (S.screen === "play") {
    const p = S.play;
    drawCity(S.city, S.lay, S.t, p); drawPlayer(p, S.lay, S.t); lights(S.city, S.lay, S.t, p); hud(p);
    if (p.over) {
      g.fillStyle = `rgba(5,7,15,${Math.min(0.6, p.overT)})`; g.fillRect(0, HUD, W, H - HUD);
      g.save(); g.translate(W / 2, H / 2); const s = 1 + (1 - clamp(p.overT * 3)) * 0.3; g.scale(s, s);
      text(p.over === "caught" ? "Doors closing…" : "23:59. The train is gone.", 0, 0, { size: 36, font: "Bricolage", weight: 800, color: p.over === "caught" ? PAL.teal : PAL.red, align: "center" });
      g.restore();
    }
    if (toast) {
      toast.t += 1 / 60;
      const a = Math.min(1, toast.t * 6, (2.6 - toast.t) * 2);
      if (a <= 0) toast = null;
      else { g.globalAlpha = a; g.font = "700 16px Atkinson, sans-serif"; const tw = g.measureText(toast.text).width + 48; rr(W / 2 - tw / 2, H - 60, tw, 38, 19); g.fillStyle = "rgba(11,13,22,.92)"; g.fill(); g.strokeStyle = "rgba(255,213,138,.35)"; g.lineWidth = 1; g.stroke(); text(toast.text, W / 2, H - 36, { size: 16, weight: 700, color: PAL.amberSoft, align: "center" }); g.globalAlpha = 1; }
    }
    if (S.paused) pauseScreen();
  } else if (S.screen === "end") endCard();
  else if (S.screen === "ending") endingScreen();
  if (S.help) help();
  FX.post(g, W, H, S.t);
  wipe();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); draw();
  requestAnimationFrame(frame);
}
document.fonts.load('800 20px "Bricolage"').finally(() => requestAnimationFrame(frame));

// host API (menu bar of a host page) and test hooks (e2e): read state, jump to a night
// every split-flap board shows its final text and no flap is mid-fold (store shots wait for this)
const settled = () => Object.values(boards).every((b) => b.chars.join("") === b.str && b.at.every((t) => performance.now() - t > 160));
window.LL = { S, C, settled, startNight, newRun, finishNight, toTitle, togglePause, toggleSound, showHelp,
  screen: () => (S.screen === "play" && S.paused ? "paused" : S.screen), running: () => S.screen === "play" && !S.paused && !S.play.over };
})();
