// Late Line: screens, rendering, input. Rules in core.js, sound in music.js, effects in fx.js.
// Spec: docs/specs/games.md, "Late Line".
(function () {
"use strict";
const C = window.LateLine.core, FX = window.LateLine.fx, createAudio = window.LateLine.music.createAudio;
const HOST = window.LateLineHost || {};  // { sz: true } inside the SynthelicZ desktop (spec: Delivery)

const W = 960, H = 600, HUD = 56;
const cv = document.getElementById("game"), screenCtx = cv.getContext("2d");
let g = screenCtx;  // swapped to an offscreen context while a cached layer is drawn
const dark = document.createElement("canvas"), dg = dark.getContext("2d");
const PAL = {
  night: "#070a16", block: "#10152a", street: "#2a3150",
  amber: "#ffb648", amberSoft: "#ffd58a", red: "#ff5a4f", cream: "#f3ead8", ink: "#1b1f2e", dim: "#8a93b8", teal: "#5fd3c6",
};
const COVER = new URLSearchParams(location.search).has("cover");
const hash = FX.hash;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ---------- canvas fit (crisp on HiDPI), to the parent element: the page standalone, the game frame in a host ----------
const box = cv.parentElement, MAX_BACKING = 1.5;
function fit() {
  const bw = box === document.body ? innerWidth : box.clientWidth, bh = box === document.body ? innerHeight : box.clientHeight;
  if (!bw || !bh) return;
  // backing store capped at 1.5× the 960×600 design size: fill cost grows with pixels (spec: Performance)
  const dpr = Math.min(window.devicePixelRatio || 1, 2), scale = Math.min(bw / W, bh / H), k = Math.min(scale * dpr, MAX_BACKING);
  cv.style.width = `${Math.floor(W * scale)}px`; cv.style.height = `${Math.floor(H * scale)}px`;
  cv.width = Math.floor(W * k); cv.height = Math.floor(H * k);
  dark.width = cv.width; dark.height = cv.height;  // same size as the canvas: composited 1:1 (scaling it up cost more than it saved)
  g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  dg.setTransform(dark.width / W, 0, 0, dark.height / H, 0, 0);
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
  buttons: [], wipe: -1, cityT: 0, cars: [], neon: [], manholes: [], P: new FX.Particles(), emit: {},
  kit: null, mode: "shift", kitSel: [0, 0], kitBack: "title", pops: [], banner: null, cam: null };
const fmt = (n) => Math.round(n).toLocaleString("en-US");
// 1.3: kit (tokens, upgrades, stars, daily results) survives weeks (spec: Late Line 1.3)
const KITKEY = "lateline.kit";
const loadKit = () => { try { return { ...C.newKit(), ...JSON.parse(localStorage.getItem(KITKEY)) }; } catch { return C.newKit(); } };
const saveKit = () => localStorage.setItem(KITKEY, JSON.stringify(S.kit));
const QS = new URLSearchParams(location.search);
const today = () => (QS.get("date") ? new Date(QS.get("date") + "T12:00:00") : new Date());
const SEASON = QS.get("season") || C.season(today());
S.kit = loadKit(); S.fx = C.kitEffects(S.kit.owned);

function setScreen(name) { S.screen = name; S.t = 0; S.wipe = 0; }

function layout(c) {
  const cell = Math.min(64, Math.floor(Math.min((W - 40) / c.w, (H - HUD - 28) / c.h)));
  return { cell, ox: Math.floor((W - cell * c.w) / 2), oy: HUD + Math.floor((H - HUD - cell * c.h) / 2) + 4 };
}

const CAM_CELL = 46;  // 2.0: the shift city is bigger than the screen; the camera follows the walker
function dress(c) {  // per-city ambience: traffic, neon, steaming manholes
  S.city = c; S.lay = c.shift ? { cell: CAM_CELL, ox: 0, oy: 0 } : layout(c); S.cityT = 0; S.P = new FX.Particles();
  S.cars = FX.makeCars(c, 2 + Math.floor(c.night / 2), c.windows[0] % 997);
  S.neon = FX.neonSpots(c);
  S.manholes = [];
  for (let i = 0; i < 3; i++) S.manholes.push([Math.floor(hash(c.windows[5 + i]) * c.w), Math.floor(hash(c.windows[9 + i]) * c.h)]);
}

// camera: smooth, a little ahead of the walking direction, never past the city's edge; particles move with the city
function camera(dt, snap) {
  const p = S.play, lay = S.lay, cell = lay.cell, [fx, fy] = playerCell(p), look = p.to ? 1.4 : 0.4;
  const tx = W / 2 - (fx + 0.5 + p.dir[0] * look) * cell, ty = HUD + (H - HUD) / 2 - (fy + 0.5 + p.dir[1] * look) * cell;
  const x = clamp(tx, W - S.city.w * cell - 24, 24), y = clamp(ty, H - S.city.h * cell - 24, HUD + 24);
  if (snap || !S.cam) S.cam = { x, y };
  const k = 1 - Math.exp(-dt * 5);
  S.cam.x += (x - S.cam.x) * k; S.cam.y += (y - S.cam.y) * k;
  const ox = Math.round(S.cam.x), oy = Math.round(S.cam.y), dx = ox - lay.ox, dy = oy - lay.oy;
  if (dx || dy) for (const q of S.P.list) if (q.layer !== "screen") { q.x += dx; q.y += dy; }
  lay.ox = ox; lay.oy = oy;
}

function takenCells() {
  const p = S.play, c = S.city;
  return new Set([...p.letters.map((l) => String(l.q)), ...p.pickups.map((u) => String(u.q)), String(c.kiosk), ...(p.carry ? [String(p.carry.q)] : [])]);
}

function startShift(daily, skipCard) {
  S.fx = C.kitEffects(S.kit.owned);
  const d = today();
  S.mode = daily ? "daily" : "shift";
  S.seed = daily ? C.dailySeed(d) : Math.floor(Math.random() * 1e6);
  S.daily = daily ? C.ymd(d) : null;
  const c = C.shiftCity(S.seed);
  if (S.fx.lampReach !== C.LAMP_REACH) c.lit = C.litCells(c, S.fx.lampReach);
  dress(c);
  S.cars = FX.makeCars(c, 5, c.windows[0] % 997);
  S.play = { pos: [...c.station], from: [...c.station], to: null, k: 0, dir: [1, 0], want: null, wantT: 0, auto: null, idle: 0,
    over: null, overT: 0, trail: [], walk: 0, breath: C.newBreath(), stun: 0, fall: null, dogs: [], carCool: 0, chased: false, knocks: 0,
    pickups: [], picked: 0, biscuits: S.fx.biscuits, battery: 0, closeCalls: 0,
    time: C.SHIFT.start + S.fx.early, el: 0, score: 0, shown: 0, combo: 1, bestCombo: 1, delivered: 0, level: 1,
    letters: [], carry: null, carryT: 0, kioskT: 0, powerT: 0, rnd: C.mulberry32(S.seed * 31 + 7), gain: [], gainT: 9 };
  const p = S.play;
  for (const b of [0, 1, 2]) p.letters.push(C.spawnLetter(c, p.rnd, b, takenCells(), c.station));
  for (let i = 0; i < C.SHIFT.tokens; i++) { const q = C.spawnSpot(c, p.rnd, takenCells(), c.station); if (q) p.pickups.push({ q, kind: "token" }); }
  S.pops = []; S.shake = 0; S.banner = null; toast = null;
  camera(0, true);
  setScreen(skipCard ? "play" : "card");
  if (skipCard) S.wipe = -1;
}
function retryShift() { held.length = 0; startShift(S.mode === "daily", true); }
function openKit(back) { S.kitBack = back; setScreen("kit"); }

function finishShift() {
  const p = S.play, k = S.kit, was = k.best || 0, total = (k.delivered || 0) + p.delivered;
  const stars = C.shiftStars(p.score), tokens = C.shiftTokens(p.score, p.picked);
  const kit = { ...k, tokens: k.tokens + tokens, best: Math.max(was, p.score), delivered: total,
    stars: { ...k.stars, shift: (k.stars.shift || [false, false, false]).map((x, i) => x || stars[i]) } };
  const unlocked = C.storyUnlocked(total);
  S.end = { score: p.score, best: was, newBest: p.score > was && p.score > 0, delivered: p.delivered, bestCombo: p.bestCombo,
    closeCalls: p.closeCalls, stars, tokens, el: p.el, story: unlocked > C.storyUnlocked(k.delivered || 0) ? unlocked : 0, next: C.nextStory(total) };
  if (S.mode === "daily") {
    const day = S.daily, b = kit.daily.best[day];
    kit.daily = { played: [...new Set([...kit.daily.played, day])], best: { ...kit.daily.best, [day]: { score: Math.max((b && b.score) || 0, p.score) } } };
    S.end.daily = day; S.end.streak = C.streak(kit.daily.played, day);
  }
  S.kit = kit; saveKit();
  if (S.end.newBest) S.confetti = 2.4;
  if (SEASON === "nye") S.fireworks = 4;
  setScreen("end");
}

// level up: the old night rules of night min(level, 7) (spec: Late Line 2.0, Level)
const LEVEL_NEWS = ["", "", "Stray dogs roam the dark. They never step into lamplight.", "Puddles: don't run through them.",
  "Rain, and the cars are out. Watch the headlights.", "More dogs, more cars.", "Fog. Your lantern barely reaches the corner.", "Everything at once."];
function denCell() {
  const c = S.city, p = S.play, d = C.steps0(c, p.pos), opts = [];
  for (const [k, v] of d) if (v >= 8 && !c.lit.has(k)) opts.push(k.split(",").map(Number));
  return opts.length ? opts[Math.floor(p.rnd() * opts.length)] : null;
}
function levelUp(lv) {
  const p = S.play, c = S.city, n = C.ruleNight(lv);
  p.level = lv; c.night = n;
  while (p.dogs.length < Math.min(5, lv - 1)) { const q = denCell(); if (!q) break; p.dogs.push(C.newDog(q, p.dogs.length)); }
  if (n >= 3 && !c.puddles.size) c.puddles = new Set(c.puddlePool);
  if (n !== C.ruleNight(lv - 1)) { S.cars = FX.makeCars(c, 4 + n, (c.windows[1] % 997) + lv); p.carCool = 2.5; }
  S.banner = { lv, t: 0, text: LEVEL_NEWS[n] && n === lv ? LEVEL_NEWS[n] : "Letters pay a little less now. Keep the combo going." };
  sfx.level();
}

// ---------- input ----------
const DIRS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const held = [];
addEventListener("keydown", (e) => {
  audio();
  if (e.code === "ShiftLeft" || e.code === "ShiftRight") { S.runKey = true; return; }
  if (DIRS[e.code]) {
    e.preventDefault();
    if (!held.includes(e.code)) held.push(e.code);
    if (S.screen === "play" && S.play) { S.play.want = DIRS[e.code]; S.play.wantT = 0.3; S.play.auto = null; }
    else if (S.screen === "title" && !S.help) { const d = DIRS[e.code][1]; if (d) { S.menu = (S.menu + d + menuItems().length) % menuItems().length; sfx.flap(); } }
    else if (S.screen === "kit") { const [dx, dy] = DIRS[e.code]; S.kitSel = [(S.kitSel[0] + dx + 3) % 3, (S.kitSel[1] + dy + 3) % 3]; sfx.flap(); }
    return;
  }
  if (e.code === "KeyM") toggleSound();
  if (e.code === "F2") { e.preventDefault(); toTitle(); return; }
  if ((e.code === "KeyP" || e.code === "Escape") && S.screen === "play" && !S.play.over) { S.paused = !S.paused; return; }
  if (e.code === "KeyR" && S.screen === "end" && S.t > 0.6) { retryShift(); return; }
  if (e.code === "Escape" && S.help) { S.help = false; return; }
  if (e.code === "Escape" && S.screen === "kit") { setScreen(S.kitBack); return; }
  if (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") { e.preventDefault(); confirm(); }
});
addEventListener("keyup", (e) => { if (e.code === "ShiftLeft" || e.code === "ShiftRight") S.runKey = false; const i = held.indexOf(e.code); if (i >= 0) held.splice(i, 1); });
const RUNBTN = { x: W - 78, y: H - 78, r: 50 };  // touch: hold to run (spec: Controls)
const onRunBtn = (x, y) => Math.hypot(x - RUNBTN.x, y - RUNBTN.y) <= RUNBTN.r;
// standalone a lost focus pauses; on the SZ desktop only a hidden tab does (SZ.GameAutoPause, set up by the host page)
addEventListener("blur", () => { held.length = 0; S.runKey = false; S.touchRun = null; if (!HOST.sz && S.screen === "play") S.paused = true; });

const toCanvas = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
let touch = null;
const hit = (x, y) => S.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
cv.addEventListener("pointerdown", (e) => {
  audio(); cv.focus();
  const [x, y] = toCanvas(e), b = hit(x, y);
  if (e.pointerType === "touch") S.touchUI = true;
  if (S.screen === "play" && S.touchUI && onRunBtn(x, y)) { S.touchRun = e.pointerId; return; }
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
cv.addEventListener("pointerup", (e) => { if (e.pointerId === S.touchRun) { S.touchRun = null; return; } if (touch && !touch.moved && S.screen !== "play") confirm(); touch = null; });
cv.addEventListener("pointercancel", (e) => { if (e.pointerId === S.touchRun) S.touchRun = null; });

function toggleSound() { A.setOn(!A.on); localStorage.setItem("lateline.sound", A.on ? "on" : "off"); }
function toTitle() { held.length = 0; S.paused = false; S.help = false; titleCity = null; setScreen("title"); S.menu = 0; }
function togglePause() { if (S.screen === "play" && S.play && !S.play.over) S.paused = !S.paused; }
function showHelp() { if (S.screen === "play" && S.play && !S.play.over) S.paused = true; S.help = true; }

function menuItems() {
  const d = today(), st = C.streak(S.kit.daily.played, C.ymd(d)), done = S.kit.daily.best[C.ymd(d)];
  return [{ id: "start", label: "Start the shift" },
    { id: "daily", label: `Daily run${done && done.score ? ` · best ${fmt(done.score)}` : ""}${st > 1 ? ` · ${st}-day streak` : ""}` },
    { id: "kit", label: `Kit · ${S.kit.tokens} token${S.kit.tokens === 1 ? "" : "s"}` },
    { id: "help", label: "How to play" }, { id: "sound", label: `Sound: ${A.on ? "on" : "off"}` }];
}

function choose(id) {
  if (id === "start") startShift(false);
  if (id === "daily") startShift(true);
  if (id === "kit") openKit("title");
  if (id === "help") S.help = true;
  if (id === "sound") toggleSound();
}

function confirm() {
  if (S.help) { S.help = false; return; }
  if (S.screen === "title") { choose(menuItems()[S.menu].id); sfx.click(); }
  else if (S.screen === "card" && S.t > 0.4) { S.screen = "play"; S.t = 0; }
  else if (S.screen === "end" && S.t > 0.6) retryShift();
  else if (S.screen === "kit") { const id = kitId(S.kitSel); if (C.canBuy(S.kit, id)) { S.kit = C.buy(S.kit, id); saveKit(); sfx.coffee(); S.bought = { id, t: S.t }; } else sfx.flap(); }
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
  if (wx === "rain" && SEASON !== "advent" && SEASON !== "nye") for (let i = every("rain", 1 / 45, dt); i > 0; i--) {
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
  const mode = S.screen === "play" ? (S.paused ? "card" : "play") : S.screen === "kit" ? "title" : S.screen;
  const p = S.play, left = p ? p.time : 0;
  A.scene({ mode, tension: p && S.screen === "play" ? Math.max(clamp(1 - left / 30), p.chased ? 0.75 : 0) : 0, weather: S.city && S.screen !== "title" ? C.weather(S.city.night) : "clear", urgent: S.screen === "play" && left <= 6 });
  const onTitle = S.screen === "title" || (S.screen === "kit" && S.kitBack === "title");
  const live = onTitle ? null : S.city;
  if (onTitle) { titleCity ||= titleScene(); ambience(dt, titleCity, S.lay); }
  else if (live && !(S.screen === "play" && S.paused) && !S.help) ambience(dt, live, S.lay);
  S.P.update(dt);
  if (S.screen === "end" && S.confetti > 0) {  // a new best: paper confetti from the top
    S.confetti -= dt;
    for (let i = every("cf", 1 / 40, dt); i > 0; i--) S.P.add({ x: Math.random() * W, y: -10, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 80, kind: "paper", rgb: ["255,190,90", "95,211,198", "243,234,216", "255,110,100"][Math.floor(Math.random() * 4)], size: 2.6, g: 30, drag: 0.4, life: 4, spin: (Math.random() - 0.5) * 10, layer: "top" });
  }
  if (S.screen === "end" && S.fireworks > 0 && every("fw", 0.55, dt)) {  // New Year's Eve over the station
    S.fireworks -= 0.55;
    const x = 120 + Math.random() * (W - 240), y = 90 + Math.random() * 160, rgb = ["255,120,120", "120,220,255", "255,220,120", "200,140,255"][Math.floor(Math.random() * 4)];
    burst(x, y, 36, { kind: "spark", rgb, size: 2.4, speed: 170, drag: 1.6, g: 40, life: 1.4, layer: "top" });
    sfx.knock();
  }
  if (S.screen !== "play" || S.paused || S.help) return;
  const c = S.city, lay = S.lay, cell = lay.cell;
  camera(dt);
  if (p.over) { p.overT += dt; if (p.overT > 2.2) finishShift(); return; }
  // the clock: every delivery buys time; at 0 the 23:59 leaves (spec: Late Line 2.0)
  const sec = Math.ceil(p.time);
  p.time -= dt; p.el += dt; p.carryT += dt; p.gainT += dt;
  if (Math.ceil(p.time) !== sec && p.time > 0 && p.time <= 6) sfx.tick();
  if (p.time <= 0) { p.time = 0; p.over = "missed"; p.overT = 0; sfx.missed(); return; }
  if (S.banner) { S.banner.t += dt; if (S.banner.t > 3.4) S.banner = null; }
  for (const q of p.gain) q.t += dt; p.gain = p.gain.filter((q) => q.t < 1.1);
  p.shown += (p.score - p.shown) * Math.min(1, dt * 8);
  p.kioskT = Math.max(0, p.kioskT - dt); p.powerT += dt;
  if (p.powerT >= C.SHIFT.powerEvery && !p.pickups.some((u) => u.kind !== "token")) {
    p.powerT = 0;
    const q = C.spawnSpot(c, p.rnd, takenCells(), p.pos, 6);
    if (q) p.pickups.push({ q, kind: C.POWERS[Math.floor(p.rnd() * C.POWERS.length)] });
  }
  p.wantT -= dt;
  const heldDir = held.length ? DIRS[held.at(-1)] : null;
  S.shake = Math.max(0, S.shake - dt * 1.8); p.carCool = Math.max(0, p.carCool - dt);
  const youCell = p.to && p.k > 0.5 ? p.to : p.pos, youLit = c.lit.has(String(youCell));
  const wantsRun = (S.runKey || S.touchRun != null) && (!!p.to || !!heldDir || !!p.auto);
  const was = p.breath;
  p.breath = C.breathe(p.breath, { running: wantsRun && p.stun <= 0, lit: youLit, dt, fx: S.fx });
  p.battery = Math.max(0, p.battery - dt);
  for (const q of S.pops) q.t += dt; S.pops = S.pops.filter((q) => q.t < 1.4);
  if (p.breath.winded > 0 && !(was.winded > 0)) { sfx.gasp(); p.stun = Math.max(p.stun, C.WINDED); p.fall = { kind: "winded", t: 0 }; if (!S.toldWinded) { S.toldWinded = true; flash("Out of breath. Lamplight gives it back fast."); } }
  if (p.fall) p.fall.t += dt;
  // dogs: wander, chase in the dark, knock you over (spec: Dogs)
  const f = playerCell(p);
  p.chased = false;
  for (const d of p.dogs) {
    const before = d.mode;
    C.dogStep(c, d, youCell, youLit, dt);
    const [dx, dy] = C.dogXY(d);
    if (d.mode === "chase") { p.chased = true; if (before !== "chase") { sfx.bark(clamp((dx - f[0]) / 4, -1, 1)); d.alert = S.t; } }
    else if (before === "chase" && youLit && d.mode === "wander") pop("Safe!", f, PAL.teal);
    if (d.mode !== "scared" && p.stun <= 0 && Math.hypot(dx - f[0], dy - f[1]) < 0.5) {
      if (p.biscuits > 0) { p.biscuits--; C.scare(d); sfx.coffee(); pop("Biscuit! Good dog.", f, PAL.amberSoft); }
      else knock("dog", d);
    }
  }
  // traffic from Thursday (spec: Traffic)
  if (C.traffic(c.night)) for (const car of S.cars) {
    const [cx, cy] = FX.carXY(car, lay), [px, py] = playerXY(p, lay), dist = Math.hypot(cx - px, cy - py) / cell;
    if (dist < 0.4 && p.stun <= 0 && p.carCool <= 0) knock("car");
    else if (dist < 0.8 && p.stun <= 0 && (car.cc || 0) <= S.t && ((px - cx) * car.dir[0] + (py - cy) * car.dir[1]) < 0) {
      car.cc = S.t + 3; p.closeCalls++; p.time += C.SHIFT.closeCall; p.score += 50 * p.combo; sfx.flap(); pop(`Close call! +${C.SHIFT.closeCall}s`, f, PAL.amberSoft);
    }
    else if (dist < 1.6 && (car.honk || 0) <= S.t && ((px - cx) * car.dir[0] + (py - cy) * car.dir[1]) > 0) { car.honk = S.t + 2.5; sfx.honk(clamp((cx - px) / (cell * 3), -1, 1)); }
  }
  if (p.stun > 0) { p.stun -= dt; if (p.stun <= 0) p.fall = null; return; }
  if (p.to) {
    p.k += (dt / C.CELL_SECONDS) * (p.breath.running ? C.RUN * S.fx.run : 1); p.walk += dt * (p.breath.running ? 1.5 : 1);
    if (p.k >= 1) { p.pos = p.to; p.to = null; p.k = 0; arrive(); }
  }
  if (!p.to && !p.over && p.stun <= 0) {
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
  if (every("glint", 0.12, dt)) for (const l of p.letters) {  // letters sparkle in their band's colour
    const [x, y] = cellXY(l.q, lay);
    if (x < -cell || y < HUD - cell || x > W + cell || y > H + cell) continue;
    S.P.add({ x: x + (Math.random() - 0.5) * cell * 0.5, y: y + (Math.random() - 0.5) * cell * 0.4, vy: -cell * 0.25, kind: "spark", rgb: BAND_RGB[l.band], size: 1.5 + Math.random() * 2, life: 0.8 });
  }
  if (p.carry && every("trailp", 0.05, dt) && p.breath.running) {  // a paper trail behind a running courier
    const [x, y] = playerXY(p, lay);
    S.P.add({ x: x - p.dir[0] * cell * 0.15, y: y - p.dir[1] * cell * 0.15, vx: -p.dir[0] * 30, vy: -p.dir[1] * 30 - 10, kind: "spark", rgb: BAND_RGB[p.carry.band], size: 1.6, life: 0.5, layer: "ground" });
  }
}

function playerCell(p) { const a = p.to ? p.from : p.pos, b = p.to || p.pos, k = p.to ? p.k : 0; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }

const KNOCKED = { dog: "A stray knocked you over. Dogs never step into lamplight.", car: "Hit by a car. Watch the headlights.", puddle: "Slipped! Walk, don't run, through puddles." };
function knock(kind, dog) {
  const p = S.play, [x, y] = playerXY(p, S.lay), cell = S.lay.cell;
  p.stun = C.KNOCK[kind] * (kind === "car" ? S.fx.carKnock : kind === "puddle" ? S.fx.slip : 1); p.fall = { kind, t: 0 }; p.knocks++; S.shake = kind === "car" ? 0.5 : 0.32;
  if (p.combo > 1) { pop(`combo ×${p.combo} lost`, playerCell(p), "#ff9c94"); p.combo = 1; }
  if (kind === "car") p.carCool = 1.6;
  if (dog) C.scare(dog);
  if (kind === "puddle") sfx.slip(); else sfx.knock();
  S.told = S.told || {};
  if (!S.told[kind]) { S.told[kind] = true; flash(KNOCKED[kind]); }
  burst(x, y, 10, { kind: "spark", rgb: "255,240,200", size: 2, speed: cell * 1.4, drag: 4, life: 0.5 });
  if (kind === "puddle") burst(x, y + cell * 0.1, 14, { kind: "dot", rgb: "160,190,255", size: 1.6, g: 260, speed: cell * 1.2, life: 0.5, layer: "ground" });
}

// a word that floats up from a cell (Close call!, Safe!, +1)
function pop(textS, cellF, color) { S.pops.push({ text: textS, x: cellF[0], y: cellF[1], t: 0, color }); }
const lantern = (p, night) => C.lightRadius(night) + S.fx.lantern + (p && p.battery > 0 ? C.BATTERY.extra * Math.min(1, p.battery * 2) : 0);
const POWER_TEXT = { battery: "Fresh battery: a big lantern for 8 seconds.", biscuit: "A dog biscuit: the next stray takes it instead.", watch: "A stopped watch: +4 seconds." };
const BAND_RGB = ["120,225,150", "255,190,90", "255,105,95"], BAND_NAME = ["near", "across town", "far"];

function burst(x, y, n, opts) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (opts.speed || 60) * (0.4 + Math.random()); S.P.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ...opts, ...(opts.each ? opts.each(i) : {}) }); } }

function arrive() {
  const p = S.play, c = S.city, at = (q) => q[0] === p.pos[0] && q[1] === p.pos[1], cell = S.lay.cell, wet = C.weather(c.night) === "rain";
  sfx.step(wet);
  const [x, y] = playerXY(p, S.lay);
  if (wet) burst(x, y + cell * 0.18, 4, { kind: "dot", rgb: "180,200,255", size: 1.2, g: 300, speed: 40, life: 0.35, layer: "ground" });
  else S.P.add({ x, y: y + cell * 0.18, kind: "puff", rgb: "150,160,190", size: cell * 0.04, grow: cell * 0.2, life: 0.5, a: 0.12, layer: "ground" });
  if (p.breath.running) S.P.add({ x: x - p.dir[0] * cell * 0.2, y: y + cell * 0.15, vx: -p.dir[0] * cell * 0.5, vy: -cell * 0.1, kind: "puff", rgb: "170,175,200", size: cell * 0.05, grow: cell * 0.25, life: 0.45, a: 0.18, layer: "ground" });
  if (p.breath.running && c.puddles.has(String(p.pos))) knock("puddle");
  for (const u of p.pickups) if (!u.taken && at(u.q)) {
    u.taken = true;
    if (u.kind === "token") {
      p.picked++; p.score += 25 * p.combo; sfx.click(); pop(`+${25 * p.combo}`, p.pos, PAL.amberSoft); burst(x, y, 10, { kind: "spark", rgb: "255,210,120", size: 2, speed: cell * 1.2, drag: 3, life: 0.6 });
      const q = C.spawnSpot(c, p.rnd, takenCells(), p.pos, 6); if (q) { u.q = q; u.taken = false; }  // a new one somewhere else
    }
    else {
      if (u.kind === "battery") p.battery = C.BATTERY.seconds;
      if (u.kind === "biscuit") p.biscuits++;
      if (u.kind === "watch") { p.time += C.SHIFT.watch; p.gain.push({ text: `+${C.SHIFT.watch}s`, t: 0, x, y }); p.gainT = 0; }
      sfx.letter(); flash(POWER_TEXT[u.kind]);
      burst(x, y, 18, { kind: "spark", rgb: u.kind === "battery" ? "200,230,255" : "255,224,160", size: 2.6, speed: cell * 1.8, drag: 3, life: 0.8 });
    }
  }
  p.pickups = p.pickups.filter((u) => !u.taken);
  if (c.kiosk && p.kioskT <= 0 && at(c.kiosk)) {
    p.kioskT = C.SHIFT.kioskAgain; p.breath = { ...p.breath, v: 1, wind: C.WIND_SECONDS, spent: false, winded: 0 }; sfx.coffee();
    flash("Coffee! Second wind: run free for 5 seconds.");
    burst(x, y, 16, { kind: "spark", rgb: "255,150,210", size: 2.4, speed: cell * 1.6, drag: 3, life: 0.8 });
  }
  p.trail.push({ x: p.pos[0], y: p.pos[1], t: S.t });
  if (p.trail.length > 40) p.trail.shift();
  if (!p.carry) { const i = p.letters.findIndex((l) => at(l.q)); if (i >= 0) pickLetter(i); }
  else if (at(c.boxes[p.carry.box])) deliver();
}

function pickLetter(i) {
  const p = S.play, c = S.city, l = p.letters[i], [x, y] = playerXY(p, S.lay), cell = S.lay.cell;
  p.carry = l; p.carryT = 0; p.letters.splice(i, 1);
  p.letters.push(C.spawnLetter(c, p.rnd, l.band, takenCells(), p.pos));
  sfx.pickup();
  if (!S.toldCarry) { S.toldCarry = true; flash("Run it to the marked mailbox. Beat the FAST timer for a combo."); }
  burst(x, y, 16, { kind: "spark", rgb: BAND_RGB[l.band], size: 2.4, speed: cell * 1.6, drag: 3, life: 0.8 });
}

function deliver() {
  const p = S.play, l = p.carry, [x, y] = playerXY(p, S.lay), cell = S.lay.cell;
  const fast = p.carryT <= C.par(l.d), secs = Math.round((C.reward(l.d, p.level) + (fast ? C.fastBonus(p.level) : 0)) * 10) / 10;
  if (fast) p.combo = Math.min(C.SHIFT.maxCombo, p.combo + 1);
  p.bestCombo = Math.max(p.bestCombo, p.combo);
  const pts = C.points(l.d, p.combo);
  p.score += pts; p.time += secs; p.delivered++; p.carry = null; p.gainT = 0;
  p.gain.push({ text: `+${secs.toFixed(1)}s`, t: 0, x, y });
  pop(`${fast ? `FAST ×${p.combo}  ` : ""}+${fmt(pts)}`, p.pos, fast ? PAL.teal : PAL.amberSoft);
  sfx.post(); if (fast) sfx.combo(p.combo);
  S.shake = Math.max(S.shake, fast ? 0.18 : 0.08);
  burst(x, y, 22, { kind: "paper", rgb: "243,234,216", size: 2.4, speed: cell * 1.8, drag: 2, g: 40, life: 1.4, each: () => ({ spin: (Math.random() - 0.5) * 12 }) });
  burst(x, y, fast ? 26 : 14, { kind: "spark", rgb: fast ? "95,211,198" : "255,190,110", size: 3, speed: cell * (fast ? 3 : 2.2), drag: 4, life: 0.8 });
  S.P.add({ x, y, kind: "puff", rgb: fast ? "95,211,198" : "255,200,120", size: cell * 0.3, grow: cell * 3.2, life: 0.6, a: 0.5 });
  const lv = C.levelFor(p.delivered);
  if (lv > p.level) levelUp(lv);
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

// cached layers (performance, owner playtest 2026-12-06 "very slow while moving"): the static city, the darkness with the
// lamps' holes and the lamps' glow are drawn once per city into offscreen canvases and copied every frame
const SPAD = 64;
// res = device pixels per design pixel of the layer it is copied into, so the copy is 1:1 (no resampling every frame)
function cached(c, name, lay, key, draw, res = 1) {
  const settled = S.cityT > 2.6, old = c[name];
  key = `${key}|${res}`;
  if (old && old.key === key && (old.settled || S.cityT - old.t < 0.12)) return old.cv;
  const cv2 = old ? old.cv : document.createElement("canvas");
  cv2.width = Math.ceil((c.w * lay.cell + 2 * SPAD) * res); cv2.height = Math.ceil((c.h * lay.cell + 2 * SPAD) * res);
  cv2.res = res;
  const keep = g; g = cv2.getContext("2d"); g.setTransform(res, 0, 0, res, 0, 0);
  try { draw({ cell: lay.cell, ox: SPAD, oy: SPAD }, g); } finally { g = keep; }
  c[name] = { key, settled, t: S.cityT, cv: cv2 };
  return cv2;
}
const onScreen = (x, y, m) => x > -m && x < W + m && y > -m && y < H + m;
// copy only the visible part of a cached layer drawn at (x, y)
function blit(ctx, img, x, y) {  // in device pixels at a whole-pixel offset: a plain copy when img.res matches the context
  const T = ctx.getTransform(), f = T.a / (img.res || 1), dx = Math.round(T.a * x + T.e), dy = Math.round(T.d * y + T.f);
  const sx = Math.max(0, -dx / f), sy = Math.max(0, -dy / f);
  const w = Math.min(img.width - sx, (ctx.canvas.width - Math.max(0, dx)) / f), h = Math.min(img.height - sy, (ctx.canvas.height - Math.max(0, dy)) / f);
  if (w <= 0 || h <= 0) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(img, sx, sy, w, h, Math.max(0, dx), Math.max(0, dy), w * f, h * f);
  ctx.restore();
}

function drawStatic(c, lay, time) {
  const { cell, ox, oy } = lay, sw = cell * 0.5, pad = (cell - sw) / 2;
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
  // puddles (from Wednesday): dark water; the darkness hides them, light shows them (spec: Puddles)
  for (const k of c.puddles) {
    const [x, y] = cellXY(k.split(",").map(Number), lay, 0.5, 0.5), sh = hash(x * 3 + y);
    g.fillStyle = SEASON === "advent" ? "#2a3550" : "#222a48"; g.beginPath(); g.ellipse(x + (sh - 0.5) * cell * 0.1, y, cell * 0.2, cell * 0.12, sh, 0, 7); g.fill();  // dark: hidden in the dark
  }
  // lamp posts and bulbs
  c.lamps.forEach(([x, y], i) => {
    const [cx, cy] = cellXY([x, y], lay, 0.3, 0.3), on = lampOn(i);
    g.fillStyle = "#4a5172"; g.fillRect(cx - 1, cy, 2, cell * 0.2);
    g.fillStyle = on > 0.5 ? PAL.amberSoft : "#545a72"; g.beginPath(); g.arc(cx, cy, Math.max(2, cell * 0.06), 0, 7); g.fill();
  });
}

// lamp and station glows, baked into the cached city under the darkness (brightened to make up for it)
const GLOW_BAKE = 1.5;
function drawStaticGlow(c, L, ctx) {
  const cell = L.cell;  // lamp and station glows, cached like the darkness
    const gl = (x, y, r, rgb, a) => { if (a <= 0.01) return; const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    ctx.globalCompositeOperation = "lighter";
    c.lamps.forEach(([x, y], i) => { const [lx, ly] = cellXY([x, y], L, 0.3, 0.3); clipped(ctx, sight(c, L, [x, y], S.fx && c.shift ? S.fx.lampReach : C.LAMP_REACH), () => gl(lx, ly, cell * 2.2, "255,170,70", GLOW_BAKE * 0.16 * lampOn(i))); gl(lx, ly, cell * 0.18, "255,230,180", 0.5 * lampOn(i)); });
    const [cx2, cy2] = cellXY(c.station, L);
    clipped(ctx, sight(c, L, c.station, 2), () => gl(cx2, cy2, cell * 1.4, "95,211,198", GLOW_BAKE * 0.17));
    gl(cx2, cy2, cell * 0.5, "95,211,198", 0.2);
    ctx.globalCompositeOperation = "source-over";
}

function drawCity(c, lay, time, p) {
  const { cell, ox, oy } = lay;
  g.fillStyle = PAL.night; g.fillRect(0, 0, W, H);
  blit(g, cached(c, "base", lay, `${cell}|${c.puddles.size}|${SEASON}|${c.lit.size}`, (L, ctx) => { drawStatic(c, L, time); drawStaticGlow(c, L, ctx); }, cv.width / W), ox - SPAD, oy - SPAD);
  // puddle reflections of the lamps in the rain
  if (C.weather(c.night) === "rain") c.lamps.forEach(([x, y], i) => {
    const [lx, ly] = cellXY([x, y], lay, 0.3, 0.3); if (!onScreen(lx, ly, cell)) return;
    const on = lampOn(i), gr = g.createLinearGradient(0, ly, 0, ly + cell * 0.6);
    gr.addColorStop(0, `rgba(255,200,120,${0.22 * on})`); gr.addColorStop(1, "rgba(255,200,120,0)");
    g.fillStyle = gr; g.fillRect(lx - 2 + Math.sin(time * 6 + i) * 0.8, ly + 4, 4, cell * 0.6);
  });
  // the coffee kiosk (from Wednesday)
  if (c.kiosk) {
    const [kx, ky] = cellXY(c.kiosk, lay), used = p && p.kioskT > 0;
    g.fillStyle = "#3a2440"; rr(kx - cell * 0.2, ky - cell * 0.22, cell * 0.4, cell * 0.3, 3); g.fill();
    g.fillStyle = used ? "#5a4a50" : "#ffb0d8"; g.fillRect(kx - cell * 0.2, ky - cell * 0.25, cell * 0.4, cell * 0.06);
    g.fillStyle = "#f3ead8"; rr(kx - cell * 0.06, ky - cell * 0.12, cell * 0.12, cell * 0.14, 2); g.fill();
    if (!used) for (let i = 0; i < 2; i++) { g.strokeStyle = `rgba(243,234,216,${0.35 - i * 0.12})`; g.beginPath(); g.moveTo(kx - 2 + i * 4, ky - cell * 0.14); g.quadraticCurveTo(kx + 3 * Math.sin(time * 3 + i), ky - cell * 0.24, kx - 1 + i * 3, ky - cell * 0.32); g.stroke(); }
  }
  if (p) for (const u of p.pickups) if (!u.taken) drawPickup(u, lay, time);
  S.P.draw(g, "ground");
  // stray dogs: bodies, only seen where light falls (their eyes glow on top of the dark)
  if (p) for (const d of p.dogs) drawDog(d, lay, time);
  // footprints that fade
  if (p) for (const f of p.trail) {
    const a = Math.max(0, 1 - (time - f.t) / 6); if (a <= 0) continue;
    const [fx, fy] = cellXY([f.x, f.y], lay);
    g.fillStyle = `rgba(243,234,216,${0.12 * a})`; g.beginPath(); g.arc(fx, fy, cell * 0.06, 0, 7); g.fill();
  }
  // cars: body, tail lights
  for (const car of S.cars) {
    const [x, y] = FX.carXY(car, lay), ang = Math.atan2(car.dir[1], car.dir[0]);
    if (!onScreen(x, y, cell)) continue;
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = ["#2c3a6a", "#5a2a3a", "#2f4a44"][car.hue]; rr(-cell * 0.16, -cell * 0.08, cell * 0.32, cell * 0.16, 3); g.fill();
    g.fillStyle = "rgba(160,190,255,.25)"; g.fillRect(cell * 0.02, -cell * 0.06, cell * 0.07, cell * 0.12);
    g.fillStyle = "#ff3b3b"; g.fillRect(-cell * 0.16, -cell * 0.07, 2, 3); g.fillRect(-cell * 0.16, cell * 0.07 - 3, 2, 3);
    g.restore();
  }
  // lamp decorations (posts and bulbs are in the cached city)
  if (SEASON !== "none") c.lamps.forEach(([x, y], i) => {
    const [cx, cy] = cellXY([x, y], lay, 0.3, 0.3), on = lampOn(i);
    if (!onScreen(cx, cy, cell)) return;
    if (SEASON === "advent" || SEASON === "nye") for (let k = 0; k < 5; k++) {  // string lights swinging from the lamp
      const a = -0.2 + k * 0.32, lx = cx + Math.cos(a) * cell * 0.3, ly = cy + Math.sin(a) * cell * 0.12 + cell * 0.05 + Math.sin(time * 2 + k) * 0.6;
      const hue = ["255,80,80", "90,220,140", "255,210,90", "120,170,255", "255,120,220"][(k + i) % 5], tw = 0.55 + 0.45 * Math.sin(time * 3 + k * 1.7 + i);
      g.fillStyle = `rgba(${hue},${0.9 * on * tw})`; g.beginPath(); g.arc(lx, ly, Math.max(1.4, cell * 0.035), 0, 7); g.fill();
    }
    if (SEASON === "spooky" && i % 2 === 0) {
      g.fillStyle = "#e07a1f"; g.beginPath(); g.ellipse(cx + cell * 0.12, cy + cell * 0.2, cell * 0.08, cell * 0.065, 0, 0, 7); g.fill();
      g.fillStyle = `rgba(255,220,120,${0.6 + Math.sin(time * 8 + i) * 0.3})`; g.fillRect(cx + cell * 0.09, cy + cell * 0.19, cell * 0.02, cell * 0.02); g.fillRect(cx + cell * 0.13, cy + cell * 0.19, cell * 0.02, cell * 0.02);
    }
  });
  // station: canopy, departure sign, platform and a waiting train
  const [sx, sy] = cellXY(c.station, lay, 0, 0);
  g.fillStyle = "#273056"; rr(sx + 2, sy + 2, cell - 4, cell - 4, 6); g.fill();
  g.strokeStyle = "rgba(95,211,198,.5)"; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = PAL.teal; rr(sx + cell * 0.16, sy + cell * 0.16, cell * 0.68, cell * 0.26, 3); g.fill();
  text("23:59", sx + cell / 2, sy + cell * 0.3, { size: Math.max(8, cell * 0.17), font: "Bricolage", weight: 800, color: PAL.ink, align: "center", base: "middle" });
  g.fillStyle = "#c9d2e6"; rr(sx + cell * 0.1, sy + cell * 0.56, cell * 0.8, cell * 0.24, 4); g.fill();
  for (let i = 0; i < 4; i++) { g.fillStyle = hash(i + Math.floor(time * 1.5)) > 0.15 ? PAL.amberSoft : "#8a7a5c"; g.fillRect(sx + cell * (0.15 + i * 0.18), sy + cell * 0.6, cell * 0.11, cell * 0.1); }
  if (c.shift) {  // 2.0: seven mailboxes, three letters
    c.boxes.forEach((b, i) => drawBox(b, lay, time, !!(p && p.carry && p.carry.box === i)));
    if (p) for (const l of p.letters) drawLetter(l, lay, time);
    return;
  }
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

function drawLetter(l, lay, time) {
  const cell = lay.cell, [lx, ly0] = cellXY(l.q, lay), ly = ly0 + Math.sin(time * 3 + l.q[0]) * 2;
  const k = (time * 0.9 + l.band * 0.3) % 1;
  g.strokeStyle = `rgba(${BAND_RGB[l.band]},${0.55 * (1 - k)})`; g.lineWidth = 2; g.beginPath(); g.arc(lx, ly0, cell * (0.18 + k * 0.3), 0, 7); g.stroke();
  g.save(); g.translate(lx, ly); g.rotate(-0.15 + Math.sin(time * 1.7 + l.band) * 0.06);
  g.fillStyle = PAL.cream; g.fillRect(-cell * 0.17, -cell * 0.11, cell * 0.34, cell * 0.22);
  g.strokeStyle = "#b9a98a"; g.lineWidth = 1; g.beginPath(); g.moveTo(-cell * 0.17, -cell * 0.11); g.lineTo(0, cell * 0.02); g.lineTo(cell * 0.17, -cell * 0.11); g.stroke();
  g.fillStyle = `rgb(${BAND_RGB[l.band]})`; g.fillRect(cell * 0.07, -cell * 0.09, cell * 0.07, cell * 0.07);
  g.restore();
}
function drawBox(b, lay, time, target) {
  const cell = lay.cell, [mx, my] = cellXY(b, lay);
  g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(mx, my + cell * 0.16, cell * 0.14, cell * 0.05, 0, 0, 7); g.fill();
  g.fillStyle = target ? "#ff4a3d" : "#9a3a33"; rr(mx - cell * 0.12, my - cell * 0.2, cell * 0.24, cell * 0.34, cell * 0.1); g.fill();
  g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(mx - cell * 0.09, my - cell * 0.17, cell * 0.04, cell * 0.24);
  g.fillStyle = "#2a0d0b"; g.fillRect(mx - cell * 0.08, my - cell * 0.1, cell * 0.16, cell * 0.035);
  if (target) for (let i = 0; i < 2; i++) {  // the beacon: rings that call you
    const k = (time * 0.9 + i * 0.5) % 1; g.strokeStyle = `rgba(255,90,79,${0.7 * (1 - k)})`; g.lineWidth = 2.5; g.beginPath(); g.arc(mx, my, cell * (0.22 + k * 0.7), 0, 7); g.stroke();
  }
}
function drawPickup(u, lay, time) {
  const [x0, y0] = cellXY(u.q, lay), cell = lay.cell, y = y0 + Math.sin(time * 3 + u.q[0]) * 1.5, s = cell * 0.13;
  if (u.kind === "token") {  // a brass transit token, turning
    const w = Math.abs(Math.cos(time * 2.4 + u.q[1])) * s;
    g.fillStyle = "#b8862e"; g.beginPath(); g.ellipse(x0, y, Math.max(1, w), s, 0, 0, 7); g.fill();
    g.fillStyle = "#f2c86a"; g.beginPath(); g.ellipse(x0, y, Math.max(0.6, w * 0.7), s * 0.7, 0, 0, 7); g.fill();
  } else if (u.kind === "battery") {
    g.fillStyle = "#3d7bd6"; rr(x0 - s * 0.55, y - s, s * 1.1, s * 2, 2); g.fill(); g.fillStyle = "#e8eef8"; g.fillRect(x0 - s * 0.25, y - s * 1.25, s * 0.5, s * 0.3);
    g.fillStyle = "#ffd25a"; g.beginPath(); g.moveTo(x0 + s * 0.15, y - s * 0.6); g.lineTo(x0 - s * 0.3, y + s * 0.1); g.lineTo(x0, y + s * 0.1); g.lineTo(x0 - s * 0.15, y + s * 0.6); g.lineTo(x0 + s * 0.3, y - s * 0.1); g.lineTo(x0, y - s * 0.1); g.fill();
  } else if (u.kind === "biscuit") {
    g.fillStyle = "#c98a4b"; g.beginPath(); for (const [dx, dy] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) g.arc(x0 + dx * s, y + dy * s, s * 0.42, 0, 7); g.fill(); g.fillRect(x0 - s * 0.7, y - s * 0.32, s * 1.4, s * 0.64);
  } else {  // watch
    g.fillStyle = "#d9dde8"; g.beginPath(); g.arc(x0, y, s, 0, 7); g.fill(); g.strokeStyle = "#5b6488"; g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x0, y - s * 0.7); g.moveTo(x0, y); g.lineTo(x0 + s * 0.5, y + s * 0.15); g.stroke();
  }
}
function pickupTwinkles(p, lay, time) {  // the lure: a faint twinkle shows through the dark
  g.globalCompositeOperation = "lighter";
  for (const u of p.pickups) {
    if (u.taken) continue;
    const [x, y] = cellXY(u.q, lay), k = Math.max(0, Math.sin(time * 2.2 + u.q[0] * 1.3 + u.q[1]));
    const rgb = u.kind === "token" ? "255,205,110" : u.kind === "battery" ? "160,200,255" : "255,235,190", r = lay.cell * (0.16 + 0.14 * k);
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${0.55 * k + 0.15})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  g.globalCompositeOperation = "source-over";
}
function drawPops(lay) {
  for (const q of S.pops) {
    const x = lay.ox + (q.x + 0.5) * lay.cell, y = lay.oy + (q.y + 0.5) * lay.cell - lay.cell * 0.5 - q.t * lay.cell * 0.7;
    g.globalAlpha = clamp((1.4 - q.t) * 2); text(q.text, x, y, { size: Math.max(13, lay.cell * 0.32) * (1 + Math.max(0, 0.15 - q.t) * 2), font: "Bricolage", weight: 800, color: q.color, align: "center", base: "middle" }); g.globalAlpha = 1;
  }
}
function speedStreaks(p, lay, time) {
  if (!p.breath || !p.breath.running || !p.to) return;
  const [x, y] = playerXY(p, lay), cell = lay.cell, [dx, dy] = p.dir;
  g.strokeStyle = p.breath.wind > 0 ? "rgba(255,150,210,.4)" : "rgba(230,235,255,.28)"; g.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    const o = (hash(i * 7 + Math.floor(time * 20)) - 0.5) * cell * 0.4, len = cell * (0.3 + hash(i + Math.floor(time * 30)) * 0.4);
    const sx = x - dx * cell * 0.3 + dy * o, sy = y - dy * cell * 0.3 + dx * o;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - dx * len, sy - dy * len); g.stroke();
  }
}

function drawDog(d, lay, time) {
  const [fx, fy] = C.dogXY(d), cell = lay.cell, x = lay.ox + (fx + 0.5) * cell, y = lay.oy + (fy + 0.5) * cell, s = cell * 0.17;
  const dir = d.to ? [d.to[0] - d.from[0], d.to[1] - d.from[1]] : [1, 0], run = d.mode === "chase" ? 1.6 : 1, ph = time * 14 * run;
  g.save(); g.translate(x, y); if (dir[0] < 0) g.scale(-1, 1);
  g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(0, s * 0.9, s * 1.2, s * 0.3, 0, 0, 7); g.fill();
  g.strokeStyle = "#3b3040"; g.lineWidth = Math.max(1.5, s * 0.22); g.lineCap = "round";
  for (const [lx, o] of [[-0.6, 0], [0.6, Math.PI]]) { g.beginPath(); g.moveTo(lx * s, s * 0.2); g.lineTo(lx * s + Math.sin(ph + o) * s * 0.35, s * 0.85); g.stroke(); }
  g.fillStyle = "#5a4a52"; g.beginPath(); g.ellipse(0, 0, s * 1.05, s * 0.5, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(s * 1.0, -s * 0.35, s * 0.45, s * 0.38, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(s * 0.85, -s * 0.7); g.lineTo(s * 1.0, -s * 1.05); g.lineTo(s * 1.15, -s * 0.68); g.fill();  // ear
  g.strokeStyle = "#5a4a52"; g.lineWidth = Math.max(1.5, s * 0.2); g.beginPath(); g.moveTo(-s, -s * 0.1); g.quadraticCurveTo(-s * 1.4, -s * (0.6 + Math.sin(ph) * 0.2), -s * 1.6, -s * 0.5); g.stroke();
  g.restore();
}
function dogEyes(d, lay, time) {
  const [fx, fy] = C.dogXY(d), cell = lay.cell, x = lay.ox + (fx + 0.5) * cell, y = lay.oy + (fy + 0.5) * cell, s = cell * 0.17;
  const dir = d.to ? Math.sign(d.to[0] - d.from[0]) || 1 : 1, blink = Math.sin(time * 1.3 + d.r % 7) > 0.97;
  if (blink) return;
  const rgb = d.mode === "chase" ? "255,70,50" : d.mode === "scared" ? "150,150,170" : "255,200,90", er = s * (d.mode === "chase" ? 0.9 : 0.7);
  g.globalCompositeOperation = "lighter";
  for (const k of [0.85, 1.25]) {
    const ex = x + dir * s * k, ey = y - s * 0.42, gr = g.createRadialGradient(ex, ey, 0, ex, ey, er);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.35, `rgba(${rgb},.55)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(ex, ey, er, 0, 7); g.fill();
  }
  g.globalCompositeOperation = "source-over";
  const since = S.t - (d.alert ?? -9);  // a chase starts: a red "!" pops over the dog
  if (since < 1.1) { const pop = 1 + Math.max(0, 0.25 - since) * 2; text("!", x, y - s * (2.1 + Math.min(1, since * 6) * 0.4), { size: Math.max(14, s * 2.2) * pop, font: "Bricolage", weight: 800, color: "#ff5a4f", align: "center", base: "middle" }); }
}

function playerXY(p, lay) {
  const { cell, ox, oy } = lay, a = p.to ? p.from : p.pos, b = p.to || p.pos, k = p.to ? p.k : 0;
  return [ox + (a[0] + (b[0] - a[0]) * k) * cell + cell / 2, oy + (a[1] + (b[1] - a[1]) * k) * cell + cell / 2];
}

function drawPlayer(p, lay, time) {
  const [x, y] = playerXY(p, lay), cell = lay.cell, s = cell * 0.2, moving = !!p.to && p.stun <= 0;
  if (p.fall && p.fall.kind !== "winded") {  // knocked down: on the ground, stars circling
    g.save(); g.translate(x, y + s * 0.4); g.rotate(Math.PI / 2 * Math.min(1, p.fall.t * 8) * (p.dir[0] < 0 ? -1 : 1));
    g.fillStyle = "#c4553c"; rr(-s * 0.72, -s * 0.42, s * 1.44, s * 1.4, s * 0.5); g.fill(); g.fillStyle = "#e8c9a0"; g.beginPath(); g.arc(0, -s * 0.8, s * 0.46, 0, 7); g.fill();
    g.restore();
    for (let i = 0; i < 3; i++) { const a = time * 6 + i * 2.1; text("✦", x + Math.cos(a) * s * 1.1, y - s * 1.1 + Math.sin(a) * s * 0.35, { size: Math.max(8, s * 0.7), color: PAL.amberSoft, align: "center", base: "middle" }); }
    return;
  }
  const ph = p.walk * 22, bob = moving ? Math.abs(Math.sin(ph)) * s * 0.18 : Math.sin(time * 2) * s * 0.04, sway = moving ? Math.sin(ph) * 0.12 : 0;
  g.fillStyle = "rgba(0,0,0,.4)"; g.beginPath(); g.ellipse(x, y + s * 1.15, s * 0.9, s * 0.32, 0, 0, 7); g.fill();
  // legs
  g.strokeStyle = "#20243a"; g.lineWidth = Math.max(2, s * 0.28); g.lineCap = "round";
  const stride = moving ? Math.sin(ph) * s * 0.45 : 0;
  g.beginPath(); g.moveTo(x - s * 0.25, y + s * 0.6); g.lineTo(x - s * 0.25 + stride * p.dir[0], y + s * 1.05 + stride * p.dir[1] * 0.5);
  g.moveTo(x + s * 0.25, y + s * 0.6); g.lineTo(x + s * 0.25 - stride * p.dir[0], y + s * 1.05 - stride * p.dir[1] * 0.5); g.stroke();
  const lean = p.fall ? 0.5 : p.breath && p.breath.running ? 0.22 * (p.dir[0] || 0.4) : 0;
  g.save(); g.translate(x, y - bob); g.rotate(sway * 0.4 + lean);
  const coat = g.createLinearGradient(-s, 0, s, 0); coat.addColorStop(0, "#a8432f"); coat.addColorStop(1, "#d8644a");
  g.fillStyle = coat; rr(-s * 0.72, -s * 0.42, s * 1.44, s * 1.4, s * 0.5); g.fill();
  g.fillStyle = "#e9b949"; g.fillRect(-s * 0.72, -s * 0.18, s * 1.44, s * 0.18);                                          // scarf
  g.fillStyle = "#e8c9a0"; g.beginPath(); g.arc(0, -s * 0.8, s * 0.46, 0, 7); g.fill();                                    // head
  g.fillStyle = "#2b2f45"; g.beginPath(); g.arc(0, -s * 0.92, s * 0.5, Math.PI, 0); g.fill(); g.fillRect(-s * 0.62, -s * 0.95, s * 1.24, s * 0.12);  // hat
  if (p.carry) { g.fillStyle = PAL.cream; g.fillRect(s * 0.45, -s * 0.05, s * 0.72, s * 0.5); g.fillStyle = `rgb(${BAND_RGB[p.carry.band]})`; g.fillRect(s * 0.9, 0, s * 0.14, s * 0.14); }
  g.restore();
}

// line of sight for lights: a light only falls on its own street cell and the straight street runs open from it,
// never through a building (owner playtest 2026-12-05). Cached per city and layout.
function sight(c, lay, q, r) {
  const key = `${q}|${r}|${lay.cell}`, cache = c.sight || (c.sight = new Map());
  const local = cache.get(key) || buildSight(c, lay.cell, q, r, key, cache);
  if (!lay.ox && !lay.oy) return local;
  const P = new Path2D(); P.addPath(local, new DOMMatrix([1, 0, 0, 1, lay.ox, lay.oy])); return P;
}
function buildSight(c, cell, q, r, key, cache) {
  const ox = 0, oy = 0, sw = cell * 0.5, pad = (cell - sw) / 2, e = 1.5, P = new Path2D();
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
  const holeIn = (ctx) => (x, y, r, a = 1) => {
    if (a <= 0.01) return;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.6, `rgba(0,0,0,${a * 0.6})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  };
  // the static darkness: lamps, kiosk, neon and station cut their holes once per city (cached)
  const darkBase = cached(c, "dark", lay, `${cell}|${base}|${c.lit.size}`, (L, ctx) => {
    const hole = holeIn(ctx);
    ctx.fillStyle = `rgba(3,5,14,${base})`; ctx.fillRect(-SPAD, -SPAD, 1e5, 1e5);
    ctx.globalCompositeOperation = "destination-out";
    c.lamps.forEach(([x, y], i) => { const [lx, ly] = cellXY([x, y], L, 0.3, 0.3); clipped(ctx, sight(c, L, [x, y], S.fx && c.shift ? S.fx.lampReach : C.LAMP_REACH), () => hole(lx, ly, cell * 2.6, 0.8 * lampOn(i))); });
    if (c.kiosk) { const [kx, ky] = cellXY(c.kiosk, L); clipped(ctx, sight(c, L, c.kiosk, 0), () => hole(kx, ky, cell * 0.8, 0.85)); }
    for (const n of S.neon) { const [nx, ny] = [L.ox + n.x * cell - cell * 0.25, L.oy + n.y * cell - cell * 0.25]; clipped(ctx, neonSight(c, L, n), () => hole(nx, ny, cell * 0.8, 0.5 * lampOn(n.seed))); }
    const [sx, sy] = cellXY(c.station, L);
    clipped(ctx, sight(c, L, c.station, 2), () => hole(sx, sy, cell * 1.8, 0.95));
    hole(sx, sy, cell * 0.6, 0.9);  // the station building itself stays visible as the beacon
    ctx.globalCompositeOperation = "source-over";
  }, dark.width / W);
  dg.globalCompositeOperation = "source-over";
  dg.clearRect(0, 0, W, H);
  dg.save(); dg.beginPath(); dg.rect(0, HUD, W, H - HUD); dg.clip();
  const bx = lay.ox - SPAD, by = lay.oy - SPAD, bw = darkBase.width, bh = darkBase.height;
  blit(dg, darkBase, bx, by);
  dg.fillStyle = `rgba(3,5,14,${base})`;  // past the cached layer: plain night
  if (by > 0) dg.fillRect(0, 0, W, by);
  if (by + bh < H) dg.fillRect(0, by + bh, W, H - by - bh);
  if (bx > 0) dg.fillRect(0, by, bx, bh);
  if (bx + bw < W) dg.fillRect(bx + bw, by, W - bx - bw, bh);
  dg.restore();
  dg.globalCompositeOperation = "destination-out";
  const hole = holeIn(dg);
  for (const car of S.cars) {  // headlight cones, only down the car's own street
    const [x, y] = FX.carXY(car, lay);
    if (!onScreen(x, y, cell * 2)) continue;
    clipped(dg, carSight(c, lay, car), () => hole(x + car.dir[0] * cell * 0.45, y + car.dir[1] * cell * 0.45, cell * 0.55, 0.7));
  }
  if (c.shift) {
    if (p) for (const l of p.letters) { const [lx, ly] = cellXY(l.q, lay); hole(lx, ly, cell * 0.6, 0.7 + Math.sin(time * 3) * 0.1); }
    c.boxes.forEach((b, i) => { const [bx, by] = cellXY(b, lay), t = p && p.carry && p.carry.box === i; hole(bx, by, cell * (t ? 1.1 : 0.5), t ? 0.95 : 0.45); });
  } else {
    const [mx, my] = cellXY(c.mailbox, lay); hole(mx, my, cell * 0.6, 0.5);
    if (!p || p.letter === "lost") { const [lx, ly] = cellXY(c.letter, lay); hole(lx, ly, cell * 0.55, 0.5 + Math.sin(time * 3) * 0.15); }
  }
  if (p) { const [x, y] = playerXY(p, lay); hole(x, y, cell * lantern(p, night) * (0.97 + Math.sin(time * 9) * 0.02), 1); }
  // vignette and film grain ride in the darkness layer: one full-screen pass less (spec: Performance)
  dg.globalCompositeOperation = "source-over"; FX.postLayer(dg, time); S.postDone = true;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(dark, 0, 0, cv.width, cv.height); g.restore();
  // additive glows: lamps, headlights, neon, player
  g.globalCompositeOperation = "lighter";
  const glow = (x, y, r, rgb, a) => { if (a <= 0.01) return; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (c.kiosk) { const [kx, ky] = cellXY(c.kiosk, lay); glow(kx, ky - cell * 0.22, cell * 0.6, p && p.kioskT > 0 ? "120,90,110" : "255,120,200", 0.35 + Math.sin(time * 5) * 0.05); }
  if (c.shift && p) {
    for (const l of p.letters) { const [lx, ly] = cellXY(l.q, lay); glow(lx, ly, cell * 0.7, BAND_RGB[l.band], 0.22 + Math.sin(time * 3 + l.band) * 0.06); }
    if (p.carry) { const [bx, by] = cellXY(c.boxes[p.carry.box], lay); glow(bx, by, cell * 1.6, "255,80,70", 0.25 + Math.sin(time * 4) * 0.08); }
  }
  for (const car of S.cars) {
    const [x, y] = FX.carXY(car, lay), ang = Math.atan2(car.dir[1], car.dir[0]);
    if (x < -cell * 2 || x > W + cell * 2 || y < -cell * 2 || y > H + cell * 2) continue;
    g.save(); g.clip(carSight(c, lay, car)); g.translate(x, y); g.rotate(ang);
    const gr = g.createLinearGradient(cell * 0.16, 0, cell * 1.1, 0); gr.addColorStop(0, "rgba(255,245,210,.32)"); gr.addColorStop(1, "rgba(255,245,210,0)");
    g.fillStyle = gr; g.beginPath(); g.moveTo(cell * 0.15, -cell * 0.06); g.lineTo(cell * 1.1, -cell * 0.24); g.lineTo(cell * 1.1, cell * 0.24); g.lineTo(cell * 0.15, cell * 0.06); g.fill();
    g.restore();
  }
  if (p) { const [x, y] = playerXY(p, lay); glow(x, y, cell * lantern(p, night) * 0.8, p.battery > 0 ? "220,235,255" : "255,200,130", 0.16); }
  g.globalCompositeOperation = "source-over";
  if (p) {
    for (const d of p.dogs) dogEyes(d, lay, time);
    // a puddle sheen where light falls on it: lamplight, or your lantern
    const [px, py] = playerCell(p), R = lantern(p, night);
    for (const k of c.puddles) {
      const q = k.split(",").map(Number), near = Math.hypot(q[0] - px, q[1] - py) <= R;
      if (!near && !c.lit.has(k)) continue;
      const [x, y] = cellXY(q, lay); g.globalCompositeOperation = "lighter";
      g.strokeStyle = `rgba(170,200,255,${0.35 + Math.sin(time * 3 + q[0]) * 0.1})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, cell * 0.18, cell * 0.09, 0, 0, 7); g.stroke();
      g.globalCompositeOperation = "source-over";
    }
    breathRing(p, lay, time);
    if (c.shift) fastRing(p, lay, time);
    pickupTwinkles(p, lay, time);
    if (c.shift) jobLabels(p, lay, time);
    speedStreaks(p, lay, time);
    drawPops(lay);
  }
  FX.drawNeon(g, S.neon.filter((n) => onScreen(lay.ox + n.x * cell, lay.oy + n.y * cell, cell * 2)), lay, time, lampOn(7), (n) => neonSight(c, lay, n));
  FX.drawMoths(g, c, lay, time, lampOn(3));
  S.P.draw(g, "top");
  if (SEASON === "advent" || SEASON === "nye") {  // snow: heavy on rain nights, light otherwise
    const n = wx === "rain" ? 220 : 70;
    g.fillStyle = "rgba(235,240,255,.75)";
    for (let i = 0; i < n; i++) {
      const z = 0.5 + hash(i) * 0.9, x = (hash(i * 3) * W + Math.sin(time * 0.8 + i) * 18 + time * 12 * z) % W, y = HUD + ((hash(i * 7) * (H - HUD) + time * 46 * z) % (H - HUD));
      g.globalAlpha = 0.35 + z * 0.4; g.beginPath(); g.arc(x, y, z * 1.6, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  } else if (wx === "rain") {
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

function jobLabels(p, lay, time) {
  if (p.carry) return;  // carrying: only the target matters
  for (const l of p.letters) {
    const [x, y] = cellXY(l.q, lay), secs = C.reward(l.d, p.level);
    if (x < 0 || x > W || y < HUD || y > H) continue;
    g.font = "800 13px Bricolage, sans-serif"; const tw = g.measureText(`+${secs.toFixed(0)}s`).width + 12;
    rr(x - tw / 2, y - lay.cell * 0.62 - 9, tw, 18, 9); g.fillStyle = "rgba(8,10,20,.82)"; g.fill();
    g.strokeStyle = `rgba(${BAND_RGB[l.band]},.8)`; g.lineWidth = 1.2; g.stroke();
    text(`+${secs.toFixed(0)}s`, x, y - lay.cell * 0.62 + 1, { size: 13, font: "Bricolage", weight: 800, color: `rgb(${BAND_RGB[l.band]})`, align: "center", base: "middle" });
  }
}
function edgeArrows(p, lay, time) {
  const c = S.city, marks = p.carry ? [[c.boxes[p.carry.box], "255,90,79", true]] : p.letters.map((l) => [l.q, BAND_RGB[l.band], false]);
  const cx = W / 2, cy = HUD + (H - HUD) / 2, m = 26;
  for (const [q, rgb, big] of marks) {
    const [x, y] = cellXY(q, lay);
    if (x > m && x < W - m && y > HUD + m && y < H - m) continue;
    const dx = x - cx, dy = y - cy, sx = (W / 2 - m) / Math.abs(dx || 1e-6), sy = ((H - HUD) / 2 - m) / Math.abs(dy || 1e-6), k = Math.min(sx, sy);
    const ax = cx + dx * k, ay = cy + dy * k, ang = Math.atan2(dy, dx), r = big ? 14 + Math.sin(time * 6) * 2 : 10;
    g.save(); g.translate(ax, ay); g.rotate(ang);
    g.shadowColor = `rgba(${rgb},.8)`; g.shadowBlur = 12;
    g.fillStyle = `rgba(${rgb},.95)`; g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, -r * 0.75); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.7, r * 0.75); g.fill();
    g.restore();
  }
}
function fastRing(p, lay, time) {  // the FAST window counts down around the courier
  if (!p.carry) return;
  const left = C.par(p.carry.d) - p.carryT, [x, y] = playerXY(p, lay), r = lay.cell * 0.48;
  if (left <= 0) return;
  const f = clamp(left / C.par(p.carry.d));
  g.lineWidth = 2; g.strokeStyle = `rgba(95,211,198,${0.5 + 0.4 * (f < 0.3 ? Math.abs(Math.sin(time * 14)) : 1)})`;
  g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); g.stroke();
}
function breathRing(p, lay, time) {
  const b = p.breath; if (!b) return;
  const [x, y] = playerXY(p, lay), r = lay.cell * 0.36, show = b.running || b.v < 0.999 || b.wind > 0;
  if (!show) return;
  g.lineWidth = 3; g.lineCap = "round";
  g.strokeStyle = "rgba(10,12,22,.55)"; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
  const col = b.wind > 0 ? `rgba(255,140,210,.95)` : b.spent || b.winded ? `rgba(255,90,79,${0.6 + Math.sin(time * 18) * 0.3})` : b.v < 0.3 ? "rgba(255,182,72,.9)" : "rgba(95,211,198,.9)";
  g.strokeStyle = col; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (b.wind > 0 ? 1 : b.v)); g.stroke();
}

function runButton() {
  if (!S.touchUI) return;
  const on = S.touchRun != null, { x, y, r } = RUNBTN;
  g.fillStyle = on ? "rgba(95,211,198,.35)" : "rgba(11,13,22,.55)"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.strokeStyle = on ? PAL.teal : "rgba(243,234,216,.4)"; g.lineWidth = 2; g.stroke();
  text("RUN", x, y + 1, { size: 18, font: "Bricolage", weight: 800, color: on ? PAL.teal : PAL.cream, align: "center", base: "middle" });
}

function hud(p) {
  const hg = g.createLinearGradient(0, 0, 0, HUD); hg.addColorStop(0, "#0e1222"); hg.addColorStop(1, "#090c18");
  g.fillStyle = hg; g.fillRect(0, 0, W, HUD);
  const left = p.time, urgent = left <= 6, frac = clamp(left / C.SHIFT.rail);
  g.fillStyle = "#1c2238"; g.fillRect(0, HUD - 3, W, 3);
  const rail = g.createLinearGradient(0, 0, W, 0); rail.addColorStop(0, PAL.red); rail.addColorStop(0.3, PAL.amber); rail.addColorStop(1, PAL.teal);
  g.fillStyle = rail; g.fillRect(0, HUD - 3, W * frac, 3);
  // score and level
  text(fmt(p.shown), 20, 34, { size: 26, font: "Bricolage", weight: 800, color: PAL.cream });
  text(`LEVEL ${p.level}  ·  ${p.delivered} delivered`, 20, 49, { size: 11, weight: 700, color: "#5b6488" });
  // the clock: 23:59 minus the time left; flashes teal when time is bought
  const blink = urgent && Math.floor(S.t * 4) % 2, bought = p.gainT < 0.5;
  if (bought) { g.save(); g.shadowColor = "rgba(95,211,198,.9)"; g.shadowBlur = 22 * (1 - p.gainT * 2); }
  flaps("clock", C.clock(C.DEPARTURE - Math.ceil(left)), W / 2 - 112, 8, 26, 38, 9, { color: bought ? PAL.teal : blink ? "#ff8a80" : urgent ? PAL.red : PAL.amber, scramble: false });
  if (bought) g.restore();
  text("23:59 LEAVES IN", W / 2 + 46, 22, { size: 10, weight: 700, color: "#5b6488" });
  text(`${Math.ceil(left)}s`, W / 2 + 46, 45, { size: 22, font: "Bricolage", weight: 800, color: bought ? PAL.teal : urgent ? (blink ? "#ff8a80" : PAL.red) : PAL.cream });
  // combo
  const cx = W / 2 + 175, pulse = p.combo > 1 ? 1 + Math.max(0, 0.25 - p.gainT) * 1.6 : 1;
  g.save(); g.translate(cx, 32); g.scale(pulse, pulse);
  text(`×${p.combo}`, 0, 6, { size: 26, font: "Bricolage", weight: 800, color: p.combo > 1 ? PAL.amber : "#4a5378", align: "center" });
  g.restore();
  text("COMBO", cx, 49, { size: 10, weight: 700, color: "#5b6488", align: "center" });
  // the job: FAST timer while carrying
  const jx = W - 20;
  if (p.carry) {
    const fl = C.par(p.carry.d) - p.carryT;
    text(fl > 0 ? `FAST ${fl.toFixed(1)}s` : "deliver it", jx, 33, { size: 17, font: "Bricolage", weight: 800, color: fl > 0 ? PAL.teal : PAL.dim, align: "right" });
    text(`letter: ${BAND_NAME[p.carry.band]} · follow the red arrow`, jx, 49, { size: 11, weight: 700, color: "#5b6488", align: "right" });
  } else {
    text("pick up a letter", jx, 33, { size: 17, font: "Bricolage", weight: 800, color: PAL.amberSoft, align: "right" });
    text("red ones are far and pay most", jx, 49, { size: 11, weight: 700, color: "#5b6488", align: "right" });
  }
  // biscuits, battery under the HUD, top left of the city
  let ix = 22;
  if (p.biscuits > 0) { drawPickup({ q: [0, 0], kind: "biscuit" }, { ox: ix - 20, oy: HUD - 8, cell: 40 }, 0); if (p.biscuits > 1) text(`×${p.biscuits}`, ix + 10, HUD + 18, { size: 13, weight: 700, color: PAL.cream }); ix += 34; }
  if (p.battery > 0) { g.fillStyle = "#3d7bd6"; rr(ix, HUD + 6, 9, 16, 2); g.fill(); g.fillStyle = "#ffd25a"; const f = p.battery / C.BATTERY.seconds; g.fillRect(ix + 2, HUD + 20 - 12 * f, 5, 12 * f); }
}

// time bought flies from the mailbox to the clock
function gains(p) {
  for (const q of p.gain) {
    const k = clamp(q.t / 0.9), e = k * k * (3 - 2 * k), x = q.x + (W / 2 - 60 - q.x) * e, y = q.y + (28 - q.y) * e - Math.sin(k * Math.PI) * 40;
    g.globalAlpha = Math.min(1, (1.1 - q.t) * 4);
    text(q.text, x, y, { size: 22 + (1 - k) * 8, font: "Bricolage", weight: 800, color: PAL.teal, align: "center", base: "middle" });
    g.globalAlpha = 1;
  }
}

// level banner: a split-flap row and the new rule
function banner() {
  const b = S.banner; if (!b) return;
  const a = Math.min(1, b.t * 4, (3.4 - b.t) * 2), y = HUD + 40, str = `LEVEL ${b.lv}`, cw = 30, w = str.length * (cw + 4) - 4;
  g.globalAlpha = Math.max(0, a);
  g.fillStyle = "rgba(5,7,15,.7)"; rr(W / 2 - 280, y - 12, 560, 104, 12); g.fill();
  flaps("banner", str, W / 2 - w / 2, y, cw, 46, b.t * 1.6, { seed: b.lv, color: PAL.amber });
  text(b.text, W / 2, y + 74, { size: 16, weight: 700, color: PAL.cream, align: "center" });
  g.globalAlpha = 1;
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
  text("Letters that arrived years late. Every delivery holds the last train.", W / 2, by + bh + 36, { size: 18, color: "#c9cde0", align: "center" });
  if (COVER) return;  // store cover: board and tagline only
  const items = menuItems();
  S.menu = Math.min(S.menu, items.length - 1);
  const gap = items.length > 4 ? 37 : 52, bh2 = items.length > 4 ? 32 : 42, y0 = items.length > 4 ? 346 : 350;
  items.forEach((it, i) => button(it.label, W / 2 - 170, y0 + i * gap, 340, bh2, () => choose(it.id), { hot: i === S.menu, menu: i }));
  text(`Arrows / WASD or swipe  ·  Enter to choose${S.kit.best ? `  ·  best ${fmt(S.kit.best)}` : ""}`, W / 2, H - 20, { size: 13, color: "#6a7397", align: "center" });
  text("tinkerloom", W - 18, H - 20, { size: 13, weight: 700, color: "#6a7397", align: "right" });
}

function help() {
  g.fillStyle = "rgba(4,6,12,.86)"; g.fillRect(0, 0, W, H);
  g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 30; rr(170, 30, 620, 540, 16); g.fillStyle = PAL.cream; g.fill(); g.restore();
  text("How to play", 210, 80, { size: 30, font: "Bricolage", weight: 800, color: PAL.ink });
  const lines = [
    "The last train leaves at 23:59, and the clock is nearly out. Every letter you deliver holds the train a few seconds longer.",
    "Walk with the arrow keys or WASD. Hold Shift to run: it costs breath, and lamplight gives it back fast. On a phone: swipe, and hold RUN.",
    "Three letters lie in the streets: green ones are near, red ones far and worth more. Pick one up and follow the red arrow to its mailbox.",
    "Beat the FAST timer for more time and a combo. Combos multiply your points; getting knocked down loses them.",
    "Every three letters the city gets meaner: dogs in the dark, puddles, cars, rain, fog. Dogs never step into lamplight.",
    "Brass tokens buy kit that stays with you. Letters from M. unlock as you deliver. A new daily city every day.",
    "P pauses, M mutes, R retries on the end screen. Headphones recommended.",
  ];
  let y = 118;
  for (const l of lines) { for (const w of wrap(l, 540, 17)) { text(w, 210, y, { size: 17, color: PAL.ink }); y += 25; } y += 4; }
  S.buttons.push({ x: 0, y: 0, w: W, h: H, go: () => { S.help = false; } });
  text("Enter or click to close", W / 2, 552, { size: 14, weight: 700, color: "#7a6f5a", align: "center" });
}

function card() {
  const c = S.city;
  drawCity(c, S.lay, S.t, S.play); lights(c, S.lay, S.t, S.play);
  g.fillStyle = "rgba(5,7,15,.6)"; g.fillRect(0, 0, W, H);
  const rise = (1 - clamp(S.t * 3)) * 30;
  g.save(); g.translate(0, rise); g.globalAlpha = clamp(S.t * 3);
  g.save(); g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 30; rr(200, 120, 560, 340, 16); g.fillStyle = "#0b0d16"; g.fill(); g.restore();
  g.strokeStyle = "#262c44"; g.lineWidth = 2; rr(200, 120, 560, 340, 16); g.stroke();
  text(S.mode === "daily" ? `DAILY RUN · ${C.DAYS[C.dailyNight(today()) - 1].toUpperCase()} · THE SAME CITY ALL DAY` : "TONIGHT'S SHIFT", W / 2, 158, { size: 13, weight: 700, color: "#6a7397", align: "center" });
  const t1 = "NIGHT POST";
  flaps("cardt", t1, W / 2 - (t1.length * 38 - 4) / 2, 174, 34, 52, S.t * 1.4, { seed: 11 });
  const lines = [["Deliver letters before the 23:59 leaves.", PAL.cream], ["Every letter holds the train a few seconds longer.", PAL.cream],
    ["Green: near, a little time. Red: far, a lot.", PAL.amberSoft], ["Run them home inside the FAST timer for a combo.", PAL.teal]];
  lines.forEach(([l, col], i) => text(l, W / 2, 268 + i * 26, { size: 17, color: col, align: "center", weight: i > 1 ? 700 : 400 }));
  g.restore();
  button("Go", W / 2 - 80, 392, 160, 42, confirm, { hot: true });
}

function endCard() {
  const c = S.city, e = S.end;
  drawCity(c, S.lay, S.t, S.play); lights(c, S.lay, S.t, S.play);
  g.fillStyle = "rgba(5,7,15,.74)"; g.fillRect(0, 0, W, H);
  const top = e.story ? 40 : 86, pop = 1 + (1 - clamp(S.t * 4)) * 0.2;
  const mm = Math.floor(e.el / 60), ss = String(Math.floor(e.el % 60)).padStart(2, "0");
  text(e.daily ? `Daily run · ${e.streak > 1 ? `${e.streak}-day streak` : "a new city tomorrow"}` : "The 23:59 has left.", W / 2, top, { size: 15, weight: 700, color: e.daily ? PAL.teal : PAL.dim, align: "center" });
  // score count-up
  const k = clamp((S.t - 0.2) / 1.2), shown = Math.round(e.score * (1 - (1 - k) ** 3));
  g.save(); g.translate(W / 2, top + 58); g.scale(pop, pop);
  if (e.newBest && k >= 1) { g.shadowColor = "rgba(255,182,72,.7)"; g.shadowBlur = 26; }
  text(fmt(shown), 0, 0, { size: 64, font: "Bricolage", weight: 800, color: PAL.amber, align: "center", base: "middle" });
  g.restore();
  if (k >= 1 && !e.sang) { e.sang = true; if (e.newBest) sfx.best(); }
  text(e.newBest ? "New best!" : `best ${fmt(Math.max(e.best, e.score))}`, W / 2, top + 104, { size: e.newBest ? 20 : 15, weight: 800, color: e.newBest ? PAL.teal : "#6a7397", align: "center" });
  // stats
  const stats = [[`${e.delivered}`, "letters"], [`×${e.bestCombo}`, "best combo"], [`${e.closeCalls}`, "close calls"], [`${mm}:${ss}`, "the train waited"]];
  stats.forEach(([v, lab], i) => {
    const x = W / 2 - 270 + i * 180, a = clamp((S.t - 0.6 - i * 0.12) * 4);
    g.globalAlpha = a;
    text(v, x, top + 150, { size: 26, font: "Bricolage", weight: 800, color: PAL.cream, align: "center" });
    text(lab, x, top + 170, { size: 12, weight: 700, color: "#6a7397", align: "center" });
    g.globalAlpha = 1;
  });
  // stars by score
  C.STAR_SCORES.forEach((n, i) => {
    const on = e.stars[i], x = W / 2 - 150 + i * 150, stamp = clamp((S.t - 1.3 - i * 0.25) * 5), sc = 1 + (1 - stamp) * 1.2;
    if (stamp <= 0) return;
    g.save(); g.translate(x, top + 206); g.scale(sc, sc); g.globalAlpha = stamp;
    text("★", -40, 2, { size: 24, color: on ? PAL.amber : "#3a4060", base: "middle" });
    text(fmt(n), -12, 2, { size: 13, weight: 700, color: on ? PAL.cream : "#5b6488", base: "middle" });
    g.restore();
    if (on && stamp === 1 && !e[`s${i}`]) { e[`s${i}`] = true; sfx.click(); }
  });
  let y = top + 236;
  if (e.story) {  // a letter from M., unlocked by your deliveries
    const lines = wrap(C.LETTERS[e.story - 1], 480, 17, "Atkinson", true), ch = 70 + lines.length * 24, reveal = clamp((S.t - 1.8) * 2);
    g.save(); g.globalAlpha = reveal; g.translate(W / 2, y + ch / 2); g.rotate((1 - reveal) * -0.05 - 0.008); g.translate(-W / 2, -(y + ch / 2));
    g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 22; g.shadowOffsetY = 8; rr(210, y, 540, ch, 6); g.fillStyle = PAL.cream; g.fill(); g.restore();
    text(`Letter ${e.story} of 7 from M., posted years ago`, 240, y + 28, { size: 13, weight: 700, color: "#8a7a5c" });
    g.fillStyle = "#d9cdb4"; g.fillRect(686, y + 12, 42, 30); g.fillStyle = PAL.red; g.fillRect(691, y + 17, 32, 20);
    let ly = y + 56; for (const l of lines) { text(l, 240, ly, { size: 17, color: PAL.ink, italic: true }); ly += 24; }
    g.restore();
    y += ch + 14;
  } else {
    text(e.next ? `Next letter from M. in ${e.next} deliveries.` : "All seven letters from M. are home.", W / 2, y + 12, { size: 15, color: PAL.dim, align: "center", italic: true });
    y += 40;
  }
  const by = Math.min(Math.max(y + 18, H - 110), H - 58), shownT = Math.min(e.tokens, Math.floor(clamp((S.t - 1.6) * 1.5) * e.tokens));
  text(`+${shownT} token${e.tokens === 1 ? "" : "s"}  ·  ${S.kit.tokens - e.tokens + shownT} in your kit`, W / 2, by - 14, { size: 14, weight: 700, color: PAL.amberSoft, align: "center" });
  button("Title", W / 2 - 300, by, 130, 42, toTitle);
  button("Retry  (Enter)", W / 2 - 150, by, 300, 42, retryShift, { hot: true });
  button("Kit", W / 2 + 170, by, 130, 42, () => openKit("end"));
}

// ---------- kit (tech tree, 1.3) ----------
const BRANCHES = [["lungs", "Lungs", PAL.teal], ["light", "Light", PAL.amber], ["street", "Street", "#ff8ac8"]];
const kitId = ([col, row]) => C.KIT[BRANCHES[col][0]][row].id;
function kitScreen() {
  if (S.kitBack === "title") { const c = titleCity ||= titleScene(); drawCity(c, S.lay, S.t, null); lights(c, S.lay, S.t, null); }
  else { drawCity(S.city, S.lay, S.t, S.play); lights(S.city, S.lay, S.t, S.play); }
  g.fillStyle = "rgba(5,7,15,.82)"; g.fillRect(0, 0, W, H);
  text("Your kit", 70, 70, { size: 34, font: "Bricolage", weight: 800, color: PAL.cream });
  text("Tokens from every shift buy gear that stays with you.", 70, 98, { size: 15, color: PAL.dim });
  g.fillStyle = "#b8862e"; g.beginPath(); g.arc(W - 150, 62, 12, 0, 7); g.fill(); g.fillStyle = "#f2c86a"; g.beginPath(); g.arc(W - 150, 62, 8, 0, 7); g.fill();
  text(`${S.kit.tokens}`, W - 130, 72, { size: 30, font: "Bricolage", weight: 800, color: PAL.amberSoft });
  text(`best ${fmt(S.kit.best || 0)}  ·  ${C.storyUnlocked(S.kit.delivered || 0)} / 7 letters from M.`, W - 70, 96, { size: 13, weight: 700, color: "#6a7397", align: "right" });
  BRANCHES.forEach(([key, label, col], ci) => {
    const x = 70 + ci * 280;
    text(label.toUpperCase(), x, 140, { size: 14, weight: 800, color: col });
    C.KIT[key].forEach((t, ri) => {
      const y = 156 + ri * 120, owned = S.kit.owned.includes(t.id), can = C.canBuy(S.kit, t.id), sel = S.kitSel[0] === ci && S.kitSel[1] === ri;
      const prevOwned = ri === 0 || S.kit.owned.includes(C.KIT[key][ri - 1].id);
      if (ri > 0) { g.strokeStyle = prevOwned ? col : "#2a3050"; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 120, y - 20); g.lineTo(x + 120, y); g.stroke(); }
      const just = S.bought && S.bought.id === t.id ? clamp(1 - (S.t - S.bought.t) * 2) : 0;
      g.save(); if (sel) { g.shadowColor = col; g.shadowBlur = 18; }
      rr(x, y, 240, 100, 12); g.fillStyle = owned ? "#16243a" : "#0f1220"; g.fill(); g.restore();
      g.strokeStyle = owned ? col : sel ? PAL.cream : can ? "#4a5378" : "#232842"; g.lineWidth = sel ? 2.5 : 1.5; rr(x, y, 240, 100, 12); g.stroke();
      if (just) { g.fillStyle = `rgba(255,255,255,${0.25 * just})`; rr(x, y, 240, 100, 12); g.fill(); }
      text(t.name, x + 16, y + 30, { size: 18, font: "Bricolage", weight: 800, color: owned || prevOwned ? PAL.cream : "#5b6488" });
      let ly = y + 52; for (const w of wrap(t.text, 208, 13)) { text(w, x + 16, ly, { size: 13, color: owned || prevOwned ? PAL.dim : "#4a5070" }); ly += 17; }
      text(owned ? "✓ owned" : `${t.cost} tokens`, x + 224, y + 30, { size: 13, weight: 800, color: owned ? col : can ? PAL.amberSoft : "#5b6488", align: "right" });
      S.buttons.push({ x, y, w: 240, h: 100, go: () => { S.kitSel = [ci, ri]; confirm(); } });
    });
  });
  text("Arrows to choose · Enter to buy · Esc to go back", W / 2, H - 52, { size: 13, color: "#6a7397", align: "center" });
  button("Back", W / 2 - 70, H - 44, 140, 34, () => setScreen(S.kitBack));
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
    const sh = S.shake * 9; g.save(); if (sh) g.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    drawCity(S.city, S.lay, S.t, p); drawPlayer(p, S.lay, S.t); lights(S.city, S.lay, S.t, p); g.restore();
    edgeArrows(p, S.lay, S.t); hud(p); gains(p); banner(); runButton();
    if (p.time <= 6 && !p.over) { g.fillStyle = `rgba(255,60,50,${(0.06 + 0.05 * Math.sin(S.t * 8)) * (1 - p.time / 6)})`; g.fillRect(0, HUD, W, H - HUD); }  // the last seconds pulse red
    if (p.over) {
      g.fillStyle = `rgba(5,7,15,${Math.min(0.6, p.overT)})`; g.fillRect(0, HUD, W, H - HUD);
      g.save(); g.translate(W / 2, H / 2); const s = 1 + (1 - clamp(p.overT * 3)) * 0.3; g.scale(s, s);
      text("23:59. The train is gone.", 0, 0, { size: 36, font: "Bricolage", weight: 800, color: PAL.red, align: "center" });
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
  else if (S.screen === "kit") kitScreen();
  if (S.help) help();
  if (!S.postDone) FX.post(g, W, H, S.t);
  S.postDone = false;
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
window.LL = { S, C, settled, startShift, retryShift, finishShift, levelUp, toTitle, togglePause, toggleSound, showHelp,
  screen: () => (S.screen === "play" && S.paused ? "paused" : S.screen), running: () => S.screen === "play" && !S.paused && !S.play.over };
})();
