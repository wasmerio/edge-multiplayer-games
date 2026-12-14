// Frozen Pond: pick a direction, slide until something stops you, reach the jetty in few slides.
const DX = [0, 0, 1, 0, -1];
const DY = [0, -1, 0, 1, 0];
const LEAD = 20;
const GAP = 14;
const PAUSE = 25;
const SPACING = 6;
const PRACTICE_LIMIT = 240;
// By level: pond size, rocks, holes, fewest and most slides of the best way.
const LEVELS = [[4, 3, 0, 2, 2], [5, 5, 0, 3, 3], [6, 8, 0, 4, 5], [6, 7, 3, 4, 6]];
const PONDS = [1, 3, 3, 3];

// Where one slide from a cell ends: "." ice, "#" rock, "o" hole (back to the start), "J" jetty (stops you).
export function slide(pond, at, dir) {
  const w = pond.w;
  let x = at % w;
  let y = Math.floor(at / w);
  for (;;) {
    const nx = x + DX[dir];
    const ny = y + DY[dir];
    if (nx < 0 || ny < 0 || nx >= w || ny >= w || pond.grid[ny * w + nx] === "#") break;
    x = nx;
    y = ny;
    const cell = pond.grid[y * w + x];
    if (cell === "J") break;
    if (cell === "o") return { at: pond.start, fell: true };
  }
  return { at: y * w + x, fell: false };
}

// The shortest list of directions from the start to the jetty, or null.
function solve(pond) {
  const from = new Map([[pond.start, null]]);
  const queue = [pond.start];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    for (let dir = 1; dir <= 4; dir++) {
      const next = slide(pond, at, dir).at;
      if (from.has(next)) continue;
      from.set(next, { at, dir });
      queue.push(next);
    }
  }
  if (!from.has(pond.jetty)) return null;
  const path = [];
  for (let at = pond.jetty; from.get(at); at = from.get(at).at) path.unshift(from.get(at).dir);
  return path;
}

function makePond(rng, [w, rocks, holes, low, high]) {
  let best = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    const cells = rng.shuffle(Array.from({ length: w * w }, (_, i) => i));
    const border = cells.filter((i) => i % w === 0 || i % w === w - 1 || i < w || i >= w * (w - 1));
    const jetty = border[0];
    const rest = cells.filter((i) => i !== jetty);
    const grid = Array(w * w).fill(".");
    grid[jetty] = "J";
    const start = rest[0];
    rest.slice(1, 1 + rocks).forEach((i) => { grid[i] = "#"; });
    rest.slice(1 + rocks, 1 + rocks + holes).forEach((i) => { grid[i] = "o"; });
    const pond = { w, grid: grid.join(""), start, jetty };
    const sol = solve(pond);
    if (!sol) continue;
    pond.sol = sol;
    pond.par = sol.length;
    if (sol.length >= low && sol.length <= high) return pond;
    best ??= pond;
  }
  return best;
}

const cleared = (spec, m) => m.pond >= spec.ponds.length;

export default {
  id: "frozen-pond",
  category: "brain",
  verb: "Slide to the jetty",
  cast: 1,
  sensors: [],
  length: "medium",
  timeout: "score",
  signals: ["dir", "seq"],
  player: ["at", "slides", "pond", "mode"],
  shared: [],

  setup(rng, { level }) {
    const ponds = [];
    for (let k = 0; k < PONDS[level]; k++) ponds.push(makePond(rng, LEVELS[level]));
    const cmds = [];
    let t = LEAD;
    for (const pond of ponds) {
      for (const dir of pond.sol) { cmds.push({ t, dir }); t += GAP; }
      t += PAUSE;
    }
    return { level, ponds, cmds, limit: level === 0 ? PRACTICE_LIMIT : 0 };
  },

  start(spec, cast) {
    return {
      members: Array.from({ length: cast }, () => ({ pond: 0, at: spec.ponds[0].start, slides: 0, results: [], mode: 0, until: 0, pending: -1, seen: 0, last: -99 })),
      good: [], bad: [], tick: 0,
    };
  },

  step(state, spec, input, tick) {
    state.good = [];
    state.bad = [];
    state.tick = tick;
    state.members.forEach((m, j) => {
      const inp = input[j] ?? {};
      if (m.mode === 1 && tick >= m.until) { m.pond += 1; m.mode = 0; m.slides = 0; m.pending = -1; if (!cleared(spec, m)) m.at = spec.ponds[m.pond].start; }
      const fresh = (inp.seq ?? 0) !== m.seen;
      m.seen = inp.seq ?? 0;
      if (cleared(spec, m) || m.mode === 1) return;
      const pond = spec.ponds[m.pond];
      if (inp.tap) { m.at = pond.start; m.slides = 0; m.pending = -1; }
      if (fresh && tick - m.last >= SPACING) { m.pending = tick; m.last = tick; }
      if (m.pending < 0 || tick <= m.pending) return;
      m.pending = -1;
      const dir = inp.dir ?? 0;
      if (dir < 1 || dir > 4) return;
      const end = slide(pond, m.at, dir);
      m.at = end.at;
      m.slides += 1;
      if (end.fell) { state.bad.push(j); return; }
      if (m.at !== pond.jetty) return;
      m.results.push(Math.max(0.6, 1 - 0.1 * Math.max(0, m.slides - pond.par - 1)));
      m.mode = 1;
      m.until = tick + PAUSE;
      state.good.push(j);
    });
  },

  publish(state, out) {
    state.members.forEach((m, j) => {
      out.player[j].at = m.at;
      out.player[j].slides = Math.min(255, m.slides);
      out.player[j].pond = m.pond;
      out.player[j].mode = m.mode;
    });
    for (const j of state.good) out.good(j);
    for (const j of state.bad) out.bad(j);
  },

  score(state, spec) {
    const each = state.members.map((m) => m.results.reduce((sum, value) => sum + value, 0) / spec.ponds.length);
    return each.reduce((sum, value) => sum + value, 0) / Math.max(1, each.length);
  },

  done: (state, spec) => (spec.limit > 0 && state.tick >= spec.limit) || state.members.every((m) => cleared(spec, m)),

  perfect(spec, tick) {
    let i = -1;
    while (i + 1 < spec.cmds.length && spec.cmds[i + 1].t <= tick) i += 1;
    return i < 0 ? { act: 0, dir: 0, seq: 0 } : { act: 0, dir: spec.cmds[i].dir, seq: 1 + (i % 250) };
  },
};
