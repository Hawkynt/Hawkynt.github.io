// Late Line core: cities, clock, nights, letters. Pure; shared by the page and the node tests.
// Spec: docs/specs/games.md, "Late Line".
(function (root) {
  "use strict";
const CELL_SECONDS = 0.16;
const SECONDS_PER_MINUTE = 1;
const DEPARTURE = 23 * 60 + 59;
const MAX_BANK = 5;
const LATE_START = 5;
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
  for (let attempt = 0; ; attempt++) {
    const rnd = mulberry32(seed * 1009 + night * 7919 + attempt * 104729);
    const c = { night, w, h, start: [0, 0], station: [w - 1, h - 1], open: carve(w, h, rnd) };
    braid(c, rnd);
    const main = route(c, c.start, c.station), L = main.length - 1;
    c.minutes = Math.ceil(20 + minutesFor(L) * (7 - 0.4 * night));  // for a human exploring in the dark
    const onRoute = new Set(main.map(String));
    const cells = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!onRoute.has(`${x},${y}`)) cells.push([x, y]);
    const ok = (l, m) => {
      const via = [...route(c, c.start, l), ...route(c, l, m)];
      if (via.some((q) => q[0] === c.station[0] && q[1] === c.station[1])) return false;
      const need = minutesFor(steps(c, [c.start, l, m, c.station]));
      return need <= (0.3 + 0.02 * night) * c.minutes && need >= minutesFor(L) + 3;
    };
    const firstHalf = cells.filter(([x, y]) => x + y < (w + h) / 2), secondHalf = cells.filter(([x, y]) => x + y >= (w + h) / 2);
    let pick = null;
    for (let tries = 0; tries < 200 && !pick && firstHalf.length && secondHalf.length; tries++) {
      const l = firstHalf[Math.floor(rnd() * firstHalf.length)], m = secondHalf[Math.floor(rnd() * secondHalf.length)];
      if (ok(l, m)) pick = [l, m];
    }
    if (!pick) continue;
    [c.letter, c.mailbox] = pick;
    c.lamps = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x + y) % 2 === 0 && rnd() < 0.16) c.lamps.push([x, y]);
    c.windows = Array.from({ length: (w + 1) * (h + 1) }, () => Math.floor(rnd() * 1e9));
    return c;
  }
}

const weather = (night) => (night >= 6 ? "fog" : night >= 4 ? "rain" : "clear");
const lightRadius = (night) => ({ clear: 4.2, rain: 3.5, fog: 2.9 })[weather(night)];

const clock = (m) => {
  const v = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};

const newRun = (seed = Math.floor(Math.random() * 1e6)) => ({ seed, night: 1, banked: 0, late: 0, caught: [], delivered: [] });

const leaveMinute = (s, c) => DEPARTURE - c.minutes - s.banked + s.late;

function endNight(s, { caught, spare, delivered }) {
  return {
    ...s, night: s.night + 1,
    banked: caught ? Math.min(MAX_BANK, Math.max(0, Math.floor(spare))) : 0,
    late: caught ? 0 : LATE_START,
    caught: [...s.caught, !!caught], delivered: [...s.delivered, !!delivered],
  };
}

function ending(s) {
  const d = s.delivered.filter(Boolean).length, t = s.caught.filter(Boolean).length;
  const kind = d === 7 ? "all" : d ? "some" : "none";
  const text = {
    all: "Seven letters, all home at last. On Sunday's 23:59 a stranger moves her bag off the window seat and says: you look like someone who reads other people's post.",
    some: `You delivered ${["", "one", "two", "three", "four", "five", "six"][d]} of seven letters. The rest are still out there, a little later every night. Maybe that is how letters keep going.`,
    none: "You never stopped for the letters. The trains did not wait either. Next week, maybe, the city will feel smaller.",
  }[kind];
  return { kind, delivered: d, caught: t, text };
}

  const LL = root.LateLine || (root.LateLine = {});
  LL.core = {
    CELL_SECONDS,
    SECONDS_PER_MINUTE,
    DEPARTURE,
    MAX_BANK,
    LATE_START,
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
    newRun,
    leaveMinute,
    endNight,
    ending,
  };
})(typeof window !== "undefined" ? window : globalThis);
