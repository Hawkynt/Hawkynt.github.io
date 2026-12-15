// Late Line core: cities, clock, nights, letters. Pure; shared by the page and the node tests.
// Spec: docs/specs/games.md, "Late Line".
(function (root) {
  "use strict";
const CELL_SECONDS = 0.16;
const SECONDS_PER_MINUTE = 1;
const DEPARTURE = 23 * 60 + 59;
// 1.2 "Run" (spec: Late Line, Why 1.2): breath, lamplight, dogs, puddles, kiosk
const RUN = 1.8, DRAIN = 0.3, REFILL_LIT = 1.0, REFILL_DARK = 0.15, WINDED = 0.6, RECOVER = 0.25;
const LAMP_REACH = 2, DOG_SPEED = 1.15, DOG_WANDER = 0.6, DOG_SIGHT = 5, DOG_SCARED = 3;
const KNOCK = { dog: 1.0, puddle: 0.8, car: 1.2 }, WIND_SECONDS = 5;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// letters posted years ago to your flat, delivered tonight by you; read out once posted
const LETTERS = [
  "Dear whoever lives at number 9 now. I used to. I left a key under the third stair. It opens nothing any more, but it was mine.",
  "The baker on Lantern Street gives away yesterday's bread at closing time. Tell him the girl from number 9 says hello.",
  "I missed the last train every night that winter. I told myself the walk was good for thinking. It was.",
  "When it rains the tram lines sing. Nobody believes me. Stand on the bridge and listen.",
  "I am leaving the city on Sunday, on the 23:59. I wrote to everyone I owe a goodbye. Most letters came back.",
  "If this reaches you, the post is slower than I am. Do not feel sorry for being late. Everything good I found, I found late.",
  "Sunday. Last carriage, window seat. If you ever read this and the city still feels too big, take the late train. Someone will move their bag for you.",
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const edge = ([ax, ay], [bx, by]) => (ax < bx || (ax === bx && ay < by) ? `${ax},${ay}|${bx},${by}` : `${bx},${by}|${ax},${ay}`);
const around = ([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
const inside = (c, [x, y]) => x >= 0 && y >= 0 && x < c.w && y < c.h;

function canMove(c, a, b) {
  return inside(c, b) && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1 && c.open.has(edge(a, b));
}

function exits(c, p) {
  return around(p).filter((n) => canMove(c, p, n));
}

// shortest route a → b (inclusive), [] when unreachable
function route(c, a, b) {
  const goal = String(b), prev = new Map([[String(a), null]]), q = [a];
  for (let i = 0; i < q.length; i++) {
    const p = q[i];
    if (String(p) === goal) {
      const path = [];
      for (let k = p; k; k = prev.get(String(k))) path.push(k);
      return path.reverse();
    }
    for (const n of exits(c, p)) if (!prev.has(String(n))) { prev.set(String(n), p); q.push(n); }
  }
  return [];
}

function carve(w, h, rnd) {
  const open = new Set(), seen = new Set(["0,0"]), stack = [[0, 0]];
  while (stack.length) {
    const p = stack.at(-1);
    const opts = around(p).filter(([x, y]) => x >= 0 && y >= 0 && x < w && y < h && !seen.has(`${x},${y}`));
    if (!opts.length) { stack.pop(); continue; }
    const n = opts[Math.floor(rnd() * opts.length)];
    open.add(edge(p, n)); seen.add(String(n)); stack.push(n);
  }
  return open;
}

// open part of the dead ends and a few walls along the main route, so the city has several ways through
function braid(c, rnd) {
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const p = [x, y];
    if (exits(c, p).length === 1 && rnd() < 0.55) {
      const walls = around(p).filter((n) => inside(c, n) && !canMove(c, p, n));
      if (walls.length) c.open.add(edge(p, walls[Math.floor(rnd() * walls.length)]));
    }
  }
  for (let guard = 0; guard < 200; guard++) {  // every street of the main route must have a way around it
    const r = route(c, c.start, c.station);
    let fix = null;
    for (let i = 0; i < r.length - 1 && !fix; i++) {
      const e = edge(r[i], r[i + 1]);
      c.open.delete(e);
      if (!route(c, c.start, c.station).length) {  // a bridge: join the two sides somewhere else, near it
        const side = reach(c, c.start), near = ([x, y]) => Math.abs(x - r[i][0]) + Math.abs(y - r[i][1]);
        const walls = [];
        for (const k of side) {
          const p = k.split(",").map(Number);
          for (const n of around(p)) if (inside(c, n) && !side.has(String(n)) && edge(p, n) !== e) walls.push([p, n]);
        }
        walls.sort((u, v) => near(u[0]) - near(v[0]));
        fix = walls[Math.floor(rnd() * Math.min(4, walls.length))];
      }
      c.open.add(e);
    }
    if (!fix) return;
    c.open.add(edge(...fix));
  }
}

function reach(c, a) {
  const seen = new Set([String(a)]), q = [a];
  for (let i = 0; i < q.length; i++) for (const n of exits(c, q[i])) if (!seen.has(String(n))) { seen.add(String(n)); q.push(n); }
  return seen;
}

const steps = (c, path) => path.reduce((s, p, i) => (i ? s + route(c, path[i - 1], p).length - 1 : 0), 0);
const minutesFor = (cells) => (cells * CELL_SECONDS) / SECONDS_PER_MINUTE;

function city(night, seed) {
  const w = 12 + 2 * night, h = 8 + night;
  for (let attempt = 0; attempt < 400; attempt++) {
    const rnd = mulberry32(seed * 1009 + night * 7919 + attempt * 104729);
    const c = { night, w, h, start: [0, 0], station: [w - 1, h - 1], open: carve(w, h, rnd) };
    braid(c, rnd);
    const main = route(c, c.start, c.station), L = main.length - 1;
    c.minutes = Math.ceil(6 + minutesFor(L) * (3.2 - 0.18 * night));  // later nights need running (spec)
    const onRoute = new Set(main.map(String));
    const cells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!onRoute.has(`${x},${y}`)) cells.push([x, y]);
    const ok = (l, m) => {
      const via = [...route(c, c.start, l), ...route(c, l, m)];
      if (via.some((q) => q[0] === c.station[0] && q[1] === c.station[1])) return false;
      const need = minutesFor(steps(c, [c.start, l, m, c.station]));
      return need <= 0.85 * c.minutes && need <= (1.7 - 0.05 * night) * minutesFor(L) && need >= minutesFor(L) + 2;
    };
    const firstHalf = cells.filter(([x, y]) => x + y < (w + h) / 2), secondHalf = cells.filter(([x, y]) => x + y >= (w + h) / 2);
    let pick = null;
    for (let tries = 0; tries < 200 && !pick && firstHalf.length && secondHalf.length; tries++) {
      const l = firstHalf[Math.floor(rnd() * firstHalf.length)], m = secondHalf[Math.floor(rnd() * secondHalf.length)];
      if (ok(l, m)) pick = [l, m];
    }
    if (!pick && attempt < 399) continue;
    if (!pick) pick = [firstHalf[0] || main[1], secondHalf.at(-1) || main.at(-2)];  // last resort, never hang
    [c.letter, c.mailbox] = pick;
    c.lamps = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x || y) && rnd() < 0.13 - 0.008 * night) c.lamps.push([x, y]);
    c.windows = Array.from({ length: (w + 1) * (h + 1) }, () => Math.floor(rnd() * 1e9));
    const free = (q) => ![c.start, c.station, c.letter, c.mailbox].some((k) => k[0] === q[0] && k[1] === q[1]);
    c.kiosk = null;
    if (night >= 3) {  // on the shortest route's far half or near it: worth the visit
      const opts = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (free([x, y]) && x + y > (w + h) / 3) opts.push([x, y]);
      c.kiosk = opts[Math.floor(rnd() * opts.length)];
    }
    c.lit = litCells(c);
    c.puddles = new Set();
    if (night >= 3) {
      const share = weather(night) === "rain" ? 0.09 : 0.05;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (free([x, y]) && rnd() < share) c.puddles.add(`${x},${y}`);
    }
    c.dogs = [];
    const dist = steps0(c, c.start);
    const den = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (free([x, y]) && !c.lit.has(`${x},${y}`) && dist.get(`${x},${y}`) >= 8) den.push([x, y]);
    for (let i = 0; i < Math.min(4, night - 1) && den.length; i++) c.dogs.push(den.splice(Math.floor(rnd() * den.length), 1)[0]);
    // 1.3: tokens and one power-up on dark cells off the shortest route (spec: Tokens, Power-ups)
    const taken = new Set([String(c.kiosk)]);
    const spots = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = `${x},${y}`; if (free([x, y]) && !onRoute.has(k) && !c.lit.has(k) && !taken.has(k)) spots.push([x, y]); }
    const take = () => (spots.length ? spots.splice(Math.floor(rnd() * spots.length), 1)[0] : null);
    c.pickups = [];
    for (let i = 0; i < 3 + Math.floor(night / 2); i++) { const q = take(); if (q) c.pickups.push({ q, kind: "token" }); }
    if (night >= 2) { const q = take(); if (q) c.pickups.push({ q, kind: POWERS[Math.floor(rnd() * POWERS.length)] }); }
    return c;
  }
}

// street distance from a to every cell
function steps0(c, a, pass = () => true) {
  const d = new Map([[String(a), 0]]), q = [a];
  for (let i = 0; i < q.length; i++) for (const n of exits(c, q[i])) if (!d.has(String(n)) && pass(n)) { d.set(String(n), d.get(String(q[i])) + 1); q.push(n); }
  return d;
}

// a light's cell and the straight open street runs from it (the same rule the page draws)
function lightCells(c, q, r) {
  const out = [q];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let a = q;
    for (let k = 0; k < r; k++) { const b = [a[0] + dx, a[1] + dy]; if (!canMove(c, a, b)) break; out.push(b); a = b; }
  }
  return out;
}
function litCells(c, reach = LAMP_REACH) {
  const lit = new Set();
  for (const l of c.lamps) for (const q of lightCells(c, l, reach)) lit.add(String(q));
  for (const q of lightCells(c, c.station, 2)) lit.add(String(q));
  if (c.kiosk) lit.add(String(c.kiosk));
  return lit;
}

// breath after dt seconds (spec: Breath). b = { v, winded, wind }; returns a new object
function breathe(b, { running, lit, dt, fx = NO_FX }) {
  let { v, winded, wind } = b;
  wind = Math.max(0, wind - dt);
  if (winded > 0) winded = Math.max(0, winded - dt);
  const canRun = running && winded === 0 && (wind > 0 || v > 0) && !b.spent;
  let spent = b.spent;
  if (canRun) { if (!wind) v = Math.max(0, v - DRAIN * fx.drain * dt); if (v === 0 && !wind) { winded = WINDED; spent = true; } }
  else v = Math.min(1, v + (lit ? REFILL_LIT : REFILL_DARK * fx.darkRefill) * dt);
  if (spent && v >= RECOVER) spent = false;
  return { v, winded, wind, spent, running: canRun && winded === 0 };
}
const newBreath = () => ({ v: 1, winded: 0, wind: 0, spent: false, running: false });

// dogs (spec: Dogs). A dog moves cell to cell like the walker: { pos, from, to, k, mode, t, r }
const newDog = (q, i) => ({ pos: q, from: q, to: null, k: 0, mode: "wander", t: 0, r: (i + 1) * 2654435761 >>> 0, last: null });
function dogRand(d) { d.r = (Math.imul(d.r ^ (d.r >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return d.r / 4294967296; }
// the cell a dog would step to next, chasing the walker at `you` (a cell), or null to wander
function dogChase(c, d, you, youLit) {
  if (youLit || d.mode === "scared") return null;
  const dark = (q) => !c.lit.has(String(q));
  const path = routeThrough(c, d.pos, you, dark);
  return path.length && path.length - 1 <= DOG_SIGHT ? path[1] || null : null;
}
function routeThrough(c, a, b, pass) {
  const goal = String(b), prev = new Map([[String(a), null]]), q = [a];
  for (let i = 0; i < q.length; i++) {
    const p = q[i];
    if (String(p) === goal) { const path = []; for (let k = p; k; k = prev.get(String(k))) path.push(k); return path.reverse(); }
    for (const n of exits(c, p)) if (!prev.has(String(n)) && (pass(n) || String(n) === goal)) { prev.set(String(n), p); q.push(n); }
  }
  return [];
}
function dogStep(c, d, you, youLit, dt) {
  if (d.mode === "scared") { d.t -= dt; if (d.t <= 0) d.mode = "wander"; }
  const chasing = d.mode !== "scared" && !!dogChase(c, d, you, youLit);
  if (d.mode !== "scared") d.mode = chasing ? "chase" : "wander";
  if (d.to) {
    d.k += (dt / CELL_SECONDS) * (d.mode === "chase" ? DOG_SPEED : DOG_WANDER);
    if (d.k < 1) return d;
    d.last = d.pos; d.pos = d.to; d.to = null; d.k = 0;
  }
  let next = d.mode === "chase" ? dogChase(c, d, you, youLit) : null;
  if (next && c.lit.has(String(next))) next = null;  // never into lamplight, not even onto a lit walker
  if (!next) {
    const opts = exits(c, d.pos).filter((q) => !c.lit.has(String(q)));
    const fwd = opts.filter((q) => !d.last || String(q) !== String(d.last));
    const pick = fwd.length ? fwd : opts;
    if (pick.length) next = pick[Math.floor(dogRand(d) * pick.length)];
  }
  if (next) { d.from = d.pos; d.to = next; }
  return d;
}
const dogXY = (d) => (d.to ? [d.from[0] + (d.to[0] - d.from[0]) * d.k, d.from[1] + (d.to[1] - d.from[1]) * d.k] : d.pos);
const scare = (d) => { d.mode = "scared"; d.t = DOG_SCARED; return d; };

// ---------- 1.3: tokens, stars, kit, daily run, seasons (spec: Late Line 1.3) ----------
const POWERS = ["battery", "biscuit", "watch"];
const BATTERY = { seconds: 8, extra: 1.2 };
const KIT = {
  lungs: [{ id: "lungs1", name: "Deep breath", text: "running drains 25 % less", cost: 4 },
          { id: "lungs2", name: "Night owl", text: "breath refills twice as fast in the dark", cost: 8 },
          { id: "lungs3", name: "Sprinter", text: "run 10 % faster", cost: 14 }],
  light: [{ id: "light1", name: "Brighter bulb", text: "your lantern reaches further", cost: 4 },
          { id: "light2", name: "Reflective coat", text: "cars knock you down half as long", cost: 8 },
          { id: "light3", name: "Lamplighter", text: "lamps light 3 cells, not 2", cost: 14 }],
  street: [{ id: "street1", name: "Good shoes", text: "half the puddles never make you slide", cost: 4 },
           { id: "street2", name: "Biscuit tin", text: "start every shift with a dog biscuit", cost: 8 },
           { id: "street3", name: "Timetable", text: "start every shift with 6 more seconds", cost: 14 }],
};
const NO_FX = { drain: 1, darkRefill: 1, run: 1, lantern: 0, carKnock: 1, lampReach: LAMP_REACH, slip: 1, biscuits: 0, early: 0 };
function kitEffects(owned = []) {
  const has = (id) => owned.includes(id);
  return { drain: has("lungs1") ? 0.75 : 1, darkRefill: has("lungs2") ? 2 : 1, run: has("lungs3") ? 1.1 : 1,
    lantern: has("light1") ? 0.5 : 0, carKnock: has("light2") ? 0.5 : 1, lampReach: has("light3") ? 3 : LAMP_REACH,
    slip: has("street1") ? 0.5 : 1, biscuits: has("street2") ? 1 : 0, early: has("street3") ? 6 : 0 };
}
const newKit = () => ({ tokens: 0, owned: [], stars: {}, daily: { played: [], best: {} } });
function canBuy(k, id) {
  for (const tiers of Object.values(KIT)) {
    const i = tiers.findIndex((t) => t.id === id);
    if (i < 0) continue;
    return !k.owned.includes(id) && (i === 0 || k.owned.includes(tiers[i - 1].id)) && k.tokens >= tiers[i].cost;
  }
  return false;
}
function buy(k, id) {
  if (!canBuy(k, id)) return k;
  const cost = Object.values(KIT).flat().find((t) => t.id === id).cost;
  return { ...k, tokens: k.tokens - cost, owned: [...k.owned, id] };
}
const ymd = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const dailySeed = (d) => ymd(d);
const dailyNight = (d) => ((d.getDay() + 6) % 7) + 1;  // Monday = 1 … Sunday = 7
const dayNumber = (n) => { const y = Math.floor(n / 10000), m = Math.floor(n / 100) % 100, d = n % 100; return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
// days in a row with a daily run up to today; one missed day is forgiven, two break it
function streak(played, today) {
  const days = [...new Set(played.map(dayNumber))].sort((a, b) => b - a), t = dayNumber(today);
  if (!days.length || t - days[0] > 2) return 0;
  let n = 1;
  for (let i = 1; i < days.length; i++) { if (days[i - 1] - days[i] > 2) break; n++; }
  return n;
}
function season(d) {
  const m = d.getMonth() + 1, day = d.getDate();
  if (m === 12 && day === 31) return "nye";
  if (m === 12) return "advent";
  if (m === 10 && day >= 15) return "spooky";
  return "none";
}

// ---------- 2.0 "Night post": the endless shift (spec: Late Line 2.0) ----------
const STOPS = { t0: 5, step: 0.5, min: 1 };  // tuned by the stop balance stand-in (2026-12-07): 20/2/8 let a courier ride 7 min
const SHIFT = { w: 26, h: 16, perStop: 3, start: 45, rail: 60, boxes: 14, tokens: 6, maxCombo: 8, powerEvery: 18, kioskAgain: 25, watch: 4, closeCall: 1 };
const BANDS = [[6, 12], [13, 20], [21, 34]];
const STORY = [3, 10, 20, 35, 55, 80, 110];
const TUNE = { bonus0: 5, bonusStep: 0.35, f0: 1.15, fStep: 0.05, fMin: 0.35, fast0: 1.5, fastStep: 0.15, fastMin: 0.3 };  // 3.0: PERFECT pays mostly in points
const fastBonus = (level) => Math.max(TUNE.fastMin, TUNE.fast0 - TUNE.fastStep * (level - 1));
const levelFor = (delivered) => 1 + Math.floor(delivered / 3);
const ruleNight = (level) => Math.min(7, level);
function reward(d, level) {
  const l = level - 1, bonus = Math.max(0, TUNE.bonus0 - TUNE.bonusStep * l), f = Math.max(TUNE.fMin, TUNE.f0 - TUNE.fStep * l);
  return Math.round((bonus + d * CELL_SECONDS * f) * 10) / 10;
}
const par = (d) => d * CELL_SECONDS * 0.9;  // between running (0.56) and walking (1.0) pace
const points = (d, combo) => (50 + 10 * d) * combo;
const storyUnlocked = (total) => STORY.filter((n) => total >= n).length;
const nextStory = (total) => { const n = STORY.find((k) => total < k); return n === undefined ? null : n - total; };
const STAR_SCORES = [3000, 8000, 20000];
const shiftStars = (score) => STAR_SCORES.map((n) => score >= n);
const shiftTokens = (score, picked) => (picked || 0) + Math.floor(score / 1500);  // 3.0: scores run higher than 2.0

function shiftCity(seed) {
  const { w, h } = SHIFT, rnd = mulberry32(seed * 2654435761 + 97);
  const c = { night: 1, w, h, start: [0, 0], station: [w - 1, h - 1], open: carve(w, h, rnd), shift: true };
  braid(c, rnd);
  for (let i = 0; i < w * h * 0.12; i++) {  // a city, not a maze: open extra walls so there are loops everywhere
    const q = [Math.floor(rnd() * w), Math.floor(rnd() * h)], ns = around(q).filter((n) => inside(c, n) && !canMove(c, q, n));
    if (ns.length) c.open.add(edge(q, ns[Math.floor(rnd() * ns.length)]));
  }
  c.station = [Math.floor(w / 2), Math.floor(h / 2)]; c.start = c.station;
  const fromStation = steps0(c, c.station);
  c.boxes = [];
  const all = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) all.push([x, y]);
  for (let tries = 0; tries < 4000 && c.boxes.length < SHIFT.boxes; tries++) {
    const q = all[Math.floor(rnd() * all.length)];
    if (fromStation.get(String(q)) < 4) continue;
    if (c.boxes.every((b) => steps0(c, b).get(String(q)) >= 4)) c.boxes.push(q);
  }
  c.boxDist = c.boxes.map((b) => steps0(c, b));
  c.lamps = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rnd() < 0.11) c.lamps.push([x, y]);
  c.windows = Array.from({ length: (w + 1) * (h + 1) }, () => Math.floor(rnd() * 1e9));
  const busy = (q) => [c.station, ...c.boxes].some((k) => k[0] === q[0] && k[1] === q[1]);
  const kopts = all.filter((q) => !busy(q) && fromStation.get(String(q)) >= 6);
  c.kiosk = kopts[Math.floor(rnd() * kopts.length)];
  c.lit = litCells(c);
  c.puddlePool = all.filter((q) => !busy(q) && String(q) !== String(c.kiosk) && rnd() < 0.06).map(String);
  c.puddles = new Set();
  c.dogs = []; c.pickups = [];
  c.letter = c.station; c.mailbox = c.boxes[0];  // unused by the shift; keeps old drawing code safe
  return c;
}

// 3.1 "First shift": the training round (spec: Late Line 3.1)
function tutorialCity() {
  for (let seed = 1; ; seed++) {
    const w = 11, h = 7, rnd = mulberry32(seed * 7919 + 13);
    const c = { night: 1, w, h, open: carve(w, h, rnd), shift: true, tutorial: true };
    braid(c, rnd);
    for (let i = 0; i < w * h * 0.12; i++) {
      const q = [Math.floor(rnd() * w), Math.floor(rnd() * h)], ns = around(q).filter((n) => inside(c, n) && !canMove(c, q, n));
      if (ns.length) c.open.add(edge(q, ns[Math.floor(rnd() * ns.length)]));
    }
    c.station = [5, 3]; c.start = c.station;
    const d = steps0(c, c.station), all = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) all.push([x, y]);
    const opts = all.filter((q) => d.get(String(q)) >= 3 && d.get(String(q)) <= 8);
    c.boxes = [];
    for (let tries = 0; tries < 400 && c.boxes.length < 3 && opts.length; tries++) {
      const q = opts[Math.floor(rnd() * opts.length)];
      if (c.boxes.every((b) => steps0(c, b).get(String(q)) >= 3)) c.boxes.push(q);
    }
    if (c.boxes.length < 3) continue;
    c.boxDist = c.boxes.map((b) => steps0(c, b));
    c.lamps = all.filter(() => rnd() < 0.14);
    c.windows = Array.from({ length: (w + 1) * (h + 1) }, () => Math.floor(rnd() * 1e9));
    c.kiosk = null; c.lit = litCells(c);
    c.puddlePool = []; c.puddles = new Set(); c.dogs = []; c.pickups = [];
    c.letter = c.station; c.mailbox = c.boxes[0];
    return c;
  }
}
const TUTORIAL = {
  steer: "Arrow keys (or swipe): turn at the next corner.",
  throw: "Follow the compass to the flag. When the ring glows, press SPACE (tap) to throw.",
  perfect: "Throw closer to the box for a PERFECT: more time and points.",
  car: "Headlights and a horn: a car is coming. Stay out of its street until it passes.",
  lastcall: "All delivered: run back to the station before the 23:59 leaves!",
  done: "That's the job. The real shift starts now.",
};
const TUTORIAL_STEPS = [["steer", "turn", 2], ["throw", "deliver", 1], ["perfect", "deliver", 2], ["car", "carPassed", 1], ["lastcall", "caught", 1], ["done", null, 0]];
function tutorialStep(t, event) {  // pure: the next training state; only the current step's own event counts
  if (!t) return { step: "steer", n: 0 };
  const i = TUTORIAL_STEPS.findIndex(([k]) => k === t.step), [, ev, need] = TUTORIAL_STEPS[i];
  if (!ev || event !== ev) return t;
  return t.n + 1 >= need ? { step: TUTORIAL_STEPS[i + 1][0], n: 0 } : { step: t.step, n: t.n + 1 };
}
function objective({ flags, lastCall, training }) {
  if (training) return TUTORIAL[training.step];
  if (lastCall) return "LAST CALL: back to the station!";
  if (flags >= 3) return "Deliver 3 letters, then catch the train";
  return `${flags} letter${flags === 1 ? "" : "s"} left, then catch the train`;
}

// a new letter of a band: a street cell ≥ 5 from the walker, not on a box/station/other letter, with a mailbox in range
function spawnLetter(c, rnd, band, taken, you) {
  const [lo, hi] = BANDS[band], fromYou = steps0(c, you);
  for (let tries = 0; tries < 600; tries++) {
    const q = [Math.floor(rnd() * c.w), Math.floor(rnd() * c.h)], k = String(q);
    if ((fromYou.get(k) ?? 0) < 5 || taken.has(k) || k === String(c.station) || c.boxes.some((b) => String(b) === k)) continue;
    const ok = c.boxes.map((b, i) => [i, c.boxDist[i].get(k)]).filter(([, d]) => d >= lo && d <= hi);
    if (!ok.length) continue;
    const [box, d] = ok[Math.floor(rnd() * ok.length)];
    return { q, box, d, band };
  }
  const q = [Math.floor(rnd() * c.w), Math.floor(rnd() * c.h)], box = Math.floor(rnd() * c.boxes.length);  // never hang
  return { q, box, d: c.boxDist[box].get(String(q)), band };
}
// a free dark street cell for a token or power-up
function spawnSpot(c, rnd, taken, you, minFromYou = 4) {
  const fromYou = steps0(c, you);
  for (let tries = 0; tries < 400; tries++) {
    const q = [Math.floor(rnd() * c.w), Math.floor(rnd() * c.h)], k = String(q);
    if (c.lit.has(k) || taken.has(k) || (fromYou.get(k) ?? 0) < minFromYou || k === String(c.station) || c.boxes.some((b) => String(b) === k)) continue;
    return q;
  }
  return null;
}

const weather = (night) => (night >= 6 ? "fog" : night >= 4 ? "rain" : "clear");
const lightRadius = (night) => ({ clear: 2.2, rain: 1.9, fog: 1.6 })[weather(night)];
const traffic = (night) => night >= 4;

const clock = (m) => {
  const v = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};

// ---------- 3.0 Run & throw (spec: Late Line 3.0) ----------
const RUN3 = { speed: 3.4, levelStep: 0.03, levelMax: 0.18, sprint: 1.5, reach: 1.6, perfect: 0.6, cooldown: 0.35, flight: 0.28, buffer: 0.45,
  comboT: 2.5, chainPer: 6, maxMult: 8, coin: 0.2, coinPts: 10, coinTake: 0.45, magnet: 1.1, trails: 4,
  dogSight: 4, windup: 0.7, lungeSpeed: 7, lungeMax: 4, rest: 1.5, dogWalk: 1.6, slide: 0.5 };
const speedFor = (level) => RUN3.speed * (1 + Math.min(RUN3.levelMax, RUN3.levelStep * (level - 1)));
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
// where the auto-running courier goes from a cell: the buffered turn, else straight on, else round a bend, else stop
function nextDir(c, pos, dir, want) {
  const open = (d) => d && canMove(c, pos, [pos[0] + d[0], pos[1] + d[1]]);
  if (open(want)) return want;
  if (open(dir)) return dir;
  const back = dir ? [-dir[0], -dir[1]] : null;
  const ways = exits(c, pos).map(([x, y]) => [x - pos[0], y - pos[1]]).filter((d) => !same(d, back));
  return ways.length === 1 ? ways[0] : null;
}
// a throw from where you are (float cell coords) at the nearest flagged box in reach, on your street or its corner
function throwAt(c, flags, pos) {
  const at = [Math.round(pos[0]), Math.round(pos[1])];
  if (at[0] < 0 || at[1] < 0 || at[0] >= c.w || at[1] >= c.h) return { quality: "miss", i: -1, dist: Infinity };
  const steps = steps0(c, at);
  let best = null;
  flags.forEach((f, i) => {
    const b = c.boxes[f.box], dist = Math.hypot(b[0] - pos[0], b[1] - pos[1]), st = steps.get(String(b));
    if (dist > RUN3.reach || st == null || st > 2 || st > Math.ceil(dist) + 1) return;
    if (!best || dist < best.dist) best = { i, dist };
  });
  if (!best) return { quality: "miss", i: -1, dist: Infinity };
  return { ...best, quality: best.dist <= RUN3.perfect ? "perfect" : "good" };
}
// a mailbox raises its flag: not one already flagged, ≥ 5 streets from you, its distance in the band if it can be
function raiseFlag(c, rnd, band, active, you) {
  const from = steps0(c, you), taken = new Set(active.map((f) => f.box));
  const [lo, hi] = BANDS[band], mid = (lo + hi) / 2;
  const cand = c.boxes.map((b, i) => ({ box: i, d: from.get(String(b)) ?? 0, band })).filter((f) => !taken.has(f.box) && f.d >= 5);
  if (!cand.length) { const i = c.boxes.findIndex((_, k) => !taken.has(k)); return { box: i, d: Math.max(5, from.get(String(c.boxes[i])) ?? 5), band }; }
  const inBand = cand.filter((f) => f.d >= lo && f.d <= hi);
  if (inBand.length) return inBand[Math.floor(rnd() * inBand.length)];
  return cand.sort((a, b) => Math.abs(a.d - mid) - Math.abs(b.d - mid))[0];
}
// a coin trail: 5–9 coins at half-cell spacing along a straight open street, away from you
function coinTrail(c, rnd, you) {
  for (let tries = 0; tries < 400; tries++) {
    const q = [Math.floor(rnd() * c.w), Math.floor(rnd() * c.h)], d = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rnd() * 4)];
    if (Math.abs(q[0] - you[0]) + Math.abs(q[1] - you[1]) < 3) continue;
    let run = 1; while (run < 5 && canMove(c, [q[0] + d[0] * (run - 1), q[1] + d[1] * (run - 1)], [q[0] + d[0] * run, q[1] + d[1] * run])) run++;
    const n = Math.min(9, 2 * (run - 1) + 1);
    if (n < 5) continue;
    const want = 5 + Math.floor(rnd() * (n - 4));
    return Array.from({ length: want }, (_, i) => [q[0] + d[0] * i * 0.5, q[1] + d[1] * i * 0.5]);
  }
  return [[c.station[0], c.station[1]]].concat([1, 2, 3, 4].map((i) => [c.station[0], c.station[1]])).slice(0, 5);
}
// the combo chain: coins, deliveries and close calls keep it alive for 2.5 s; a miss or a knock-down ends it
const newCombo = () => ({ chain: 0, t: 0 });
const comboAdd = (k, ev) => (ev === "miss" || ev === "knock" ? { chain: 0, t: 0 } : { chain: k.chain + 1, t: RUN3.comboT });
const comboTick = (k, dt) => { const t = k.t - dt; return t <= 0 ? { chain: 0, t: 0 } : { chain: k.chain, t }; };
const multiplier = (k) => Math.min(RUN3.maxMult, 1 + Math.floor(k.chain / RUN3.chainPer));
// 3.0 stops (spec: Late Line 3.0, Stops): 3 letters a stop, then back to the station before the train leaves
const stopTime = (stop) => Math.max(STOPS.min, STOPS.t0 - STOPS.step * (stop - 1));
const catchBonus = (left, stop) => 100 * stop + Math.round(Math.min(left, 30) * 10);  // capped: left × stop ran a playtest score to 163k
function nextStation(c, rnd, from) {
  const d = steps0(c, from), avoid = new Set([...c.boxes.map(String), String(c.kiosk), ...(c.puddlePool || []), String(from)]);
  const opts = [];
  for (const [k, v] of d) if (v >= 7 && v <= 13 && !avoid.has(k)) opts.push(k.split(",").map(Number));
  return opts.length ? opts[Math.floor(rnd() * opts.length)] : from;
}
const STOP_NAMES = ["Central", "Elm Row", "Lantern Lane", "Old Mill", "Harbour Gate", "Clocktower", "Wren Street", "Ferry Steps",
  "Copper Hill", "St. Agnes", "Night Market", "Foundry", "Larkspur", "Canal Bridge", "Observatory", "Owl's Crossing"];
// 3.0 compass: the live flag with the shortest street route from `at`, the first step on it and its length in cells
function compass(c, at, flags) {
  let best = null;
  for (const f of flags) {
    if (f.thrown) continue;
    const r = route(c, at, c.boxes[f.box]);
    if (!r.length) continue;
    const steps = r.length - 1;
    if (!best || steps < best.steps) best = { box: f.box, band: f.band, steps, dir: steps ? [r[1][0] - r[0][0], r[1][1] - r[0][1]] : [0, 0] };
  }
  return best;
}
// 3.0 dogs: wander the dark; seeing you down a straight dark street they wind up (0.7 s), lunge, then rest
function newDog3(q, seed = 1) { return { x: q[0], y: q[1], pos: [q[0], q[1]], from: null, to: null, k: 0, last: null, mode: "wander", dir: [1, 0], t: 0, run: 0, seed, r: (seed * 2654435761) >>> 0 }; }
function dogSees(c, d, you, youLit) {
  if (youLit) return null;
  const a = d.pos, b = [Math.round(you[0]), Math.round(you[1])];
  if (a[0] !== b[0] && a[1] !== b[1]) return null;
  const n = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
  if (n === 0 || n > RUN3.dogSight) return null;
  const dir = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
  for (let i = 0; i < n; i++) {
    const p = [a[0] + dir[0] * i, a[1] + dir[1] * i], q = [p[0] + dir[0], p[1] + dir[1]];
    if (!canMove(c, p, q) || c.lit.has(String(q))) return null;
  }
  return dir;
}
function dogStep3(c, d, you, youLit, dt) {
  if (d.mode === "scared") { d.t -= dt; if (d.t <= 0) d.mode = "wander"; }
  if (d.mode === "rest") { d.t -= dt; if (d.t <= 0) d.mode = "wander"; return d; }
  if (d.mode === "windup") { d.t -= dt; if (d.t <= 1e-9) { d.mode = "lunge"; d.run = 0; } return d; }
  if (d.mode === "lunge") {
    let step = Math.min(RUN3.lungeSpeed * dt, RUN3.lungeMax - d.run);
    const cur = [Math.round(d.x), Math.round(d.y)];
    let nx = d.x + d.dir[0] * step, ny = d.y + d.dir[1] * step;
    const nc = [Math.round(nx), Math.round(ny)];
    if (!same(nc, cur) && (!canMove(c, cur, nc) || c.lit.has(String(nc)))) { nx = cur[0]; ny = cur[1]; step = RUN3.lungeMax; }
    d.run += step; d.x = nx; d.y = ny;
    if (d.run >= RUN3.lungeMax - 1e-9) { d.mode = "rest"; d.t = RUN3.rest; d.pos = [Math.round(d.x), Math.round(d.y)]; d.x = d.pos[0]; d.y = d.pos[1]; d.to = null; d.k = 0; }
    return d;
  }
  // wander: from cell to cell, never into lamplight; at a cell, look down the street
  if (d.to) {
    d.k += dt * RUN3.dogWalk;
    if (d.k < 1) { d.x = d.from[0] + (d.to[0] - d.from[0]) * d.k; d.y = d.from[1] + (d.to[1] - d.from[1]) * d.k; return d; }
    d.last = d.pos; d.pos = d.to; d.to = null; d.k = 0; d.x = d.pos[0]; d.y = d.pos[1];
  }
  if (d.mode !== "scared") {
    const seen = dogSees(c, d, you, youLit);
    if (seen) { d.mode = "windup"; d.dir = seen; d.t = RUN3.windup; return d; }
  }
  const opts = exits(c, d.pos).filter((q) => !c.lit.has(String(q)));
  const fwd = opts.filter((q) => !d.last || String(q) !== String(d.last));
  const pick = fwd.length ? fwd : opts;
  if (pick.length) { d.from = d.pos; d.to = pick[Math.floor(dogRand(d) * pick.length)]; d.dir = [d.to[0] - d.pos[0], d.to[1] - d.pos[1]]; }
  return d;
}

  const LL = root.LateLine || (root.LateLine = {});
  LL.core = {
    CELL_SECONDS,
    SECONDS_PER_MINUTE,
    DEPARTURE,
    DAYS,
    LETTERS,
    mulberry32,
    edge,
    canMove,
    exits,
    route,
    city,
    weather,
    lightRadius,
    clock,
    RUN, DRAIN, REFILL_LIT, REFILL_DARK, WINDED, RECOVER, LAMP_REACH, DOG_SPEED, DOG_SIGHT, DOG_SCARED, KNOCK, WIND_SECONDS,
    POWERS, BATTERY, KIT, NO_FX, kitEffects, newKit, canBuy, buy, dailySeed, dailyNight, streak, season, ymd,
    SHIFT, BANDS, STORY, TUNE, STAR_SCORES, levelFor, ruleNight, reward, fastBonus, par, points, storyUnlocked, nextStory, shiftStars, shiftTokens, shiftCity, spawnLetter, spawnSpot,
    lightCells, litCells, breathe, newBreath, newDog, dogStep, dogXY, dogChase, scare, traffic, steps0,
    RUN3, STOPS, stopTime, catchBonus, nextStation, STOP_NAMES, compass, speedFor, nextDir, throwAt, raiseFlag, coinTrail, newCombo, comboAdd, comboTick, multiplier, newDog3, dogStep3, dogSees,
    tutorialCity, TUTORIAL, tutorialStep, objective,
  };
})(typeof window !== "undefined" ? window : globalThis);
